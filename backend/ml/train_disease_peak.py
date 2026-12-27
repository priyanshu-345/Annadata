"""
Peak-Level Crop Disease CNN Trainer (2-Stage Transfer Learning)
Supports BOTH:
  - PlantVillage (38 classes, ~54k clean images -> typically 92–97%+ val acc on GPU)
  - PlantDoc (28 classes, real outdoor field images -> typically 60–75%+ val acc on GPU)
  - Combined local farm leaf folder (ImageFolder layout: <data_dir>/<class_name>/*.jpg)

Features:
  - Architecture: efficientnet_b0 (recommended peak balance) OR mobilenet_v3_small
  - Stage 1: Head warmup (backbone frozen) for fast stable alignment
  - Stage 2: Full backbone fine-tuning with differential LR + CosineAnnealingLR
  - Class-weighted CrossEntropyLoss + Label Smoothing (0.08)
  - Strong real-field augmentations (RandomResizedCrop, Flip, Rotation, ColorJitter)
  - Auto-saves best checkpoint to backend/ml/models/crop_disease_model.pt + metrics.json + classes.json
    (serve_api.py automatically detects efficientnet_b0 or mobilenet_v3_small on restart!)

Usage (GPU or Colab strongly recommended — CPU takes hours on 54k images):
    python backend/ml/train_disease_peak.py --data_dir path/to/train --arch efficientnet_b0 --epochs 20 --img_size 224
"""

import argparse
import json
import time
from collections import Counter
from pathlib import Path

import torch
import torch.nn as nn
from sklearn.metrics import f1_score
from torch.utils.data import DataLoader, Subset, random_split
from torchvision import datasets, models, transforms

MODELS_DIR = Path(__file__).parent / "models"


def build_model(arch: str, num_classes: int):
    if arch == "efficientnet_b0":
        m = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.DEFAULT)
        in_f = m.classifier[1].in_features
        m.classifier = nn.Sequential(nn.Dropout(p=0.3), nn.Linear(in_f, num_classes))
        head_params = list(m.classifier.parameters())
    else:
        m = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.DEFAULT)
        in_f = m.classifier[3].in_features
        m.classifier[3] = nn.Linear(in_f, num_classes)
        head_params = list(m.classifier.parameters())
    return m, head_params


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data_dir", required=True, help="ImageFolder directory with one subfolder per class")
    ap.add_argument("--val_dir", default="", help="Optional separate validation folder")
    ap.add_argument("--arch", default="efficientnet_b0", choices=["efficientnet_b0", "mobilenet_v3_small"])
    ap.add_argument("--img_size", type=int, default=224)
    ap.add_argument("--batch_size", type=int, default=32)
    ap.add_argument("--warmup_epochs", type=int, default=3)
    ap.add_argument("--epochs", type=int, default=20)
    ap.add_argument("--lr", type=float, default=3e-4)
    args = ap.parse_args()

    data_path = Path(args.data_dir)
    if not data_path.is_dir():
        raise SystemExit(f"Dataset folder not found: {data_path}")

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Device: {device} | Arch: {args.arch} | ImgSize: {args.img_size}", flush=True)

    train_tf = transforms.Compose([
        transforms.RandomResizedCrop(args.img_size, scale=(0.72, 1.0)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomVerticalFlip(p=0.15),
        transforms.RandomRotation(18),
        transforms.ColorJitter(brightness=0.25, contrast=0.25, saturation=0.2, hue=0.04),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    val_tf = transforms.Compose([
        transforms.Resize((args.img_size + 24, args.img_size + 24)),
        transforms.CenterCrop(args.img_size),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])

    if args.val_dir and Path(args.val_dir).is_dir():
        train_ds = datasets.ImageFolder(args.data_dir, transform=train_tf)
        val_ds = datasets.ImageFolder(args.val_dir, transform=val_tf)
        classes = train_ds.classes
        targets = train_ds.targets
    else:
        base_train = datasets.ImageFolder(args.data_dir, transform=train_tf)
        base_val = datasets.ImageFolder(args.data_dir, transform=val_tf)
        classes = base_train.classes
        n_total = len(base_train)
        n_val = max(len(classes), int(0.2 * n_total))
        idx_train, idx_val = random_split(range(n_total), [n_total - n_val, n_val], generator=torch.Generator().manual_seed(42))
        train_ds = Subset(base_train, idx_train.indices)
        val_ds = Subset(base_val, idx_val.indices)
        targets = [base_train.targets[i] for i in idx_train.indices]

    print(f"Loaded {len(classes)} classes | train={len(train_ds)} | val={len(val_ds)}", flush=True)
    if len(train_ds) < len(classes) * 5:
        print("[WARN] Very few images per class! Download full PlantVillage or PlantDoc dataset before peak training.", flush=True)

    counts = Counter(targets)
    weights = torch.tensor([len(targets) / max(1, len(classes) * counts.get(i, 1)) for i in range(len(classes))], dtype=torch.float32, device=device)
    criterion = nn.CrossEntropyLoss(weight=weights, label_smoothing=0.08)

    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, num_workers=0)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False, num_workers=0)

    model, head_params = build_model(args.arch, len(classes))
    model = model.to(device)

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    best_acc = 0.0
    best_f1 = 0.0
    t0 = time.time()

    # Stage 1: freeze backbone for warmup
    for p in model.parameters():
        p.requires_grad = False
    for p in head_params:
        p.requires_grad = True
    opt = torch.optim.AdamW(head_params, lr=args.lr * 4, weight_decay=1e-4)

    for epoch in range(1, args.epochs + 1):
        if epoch == args.warmup_epochs + 1:
            print("--> Stage 2: Unfreezing full backbone with differential LR + CosineAnnealingLR", flush=True)
            for p in model.parameters():
                p.requires_grad = True
            head_ids = {id(p) for p in head_params}
            body_params = [p for p in model.parameters() if id(p) not in head_ids]
            opt = torch.optim.AdamW([
                {"params": body_params, "lr": args.lr * 0.25},
                {"params": head_params, "lr": args.lr},
            ], weight_decay=1e-4)
            sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=max(1, args.epochs - args.warmup_epochs))
        elif epoch > args.warmup_epochs + 1:
            pass
        else:
            sched = None

        model.train()
        loss_sum = 0.0
        for x, y in train_loader:
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            loss = criterion(model(x), y)
            loss.backward()
            opt.step()
            loss_sum += float(loss.item())

        if sched is not None:
            sched.step()

        model.eval()
        y_true, y_pred = [], []
        with torch.no_grad():
            for x, y in val_loader:
                logits = model(x.to(device))
                preds = logits.argmax(dim=1).cpu().tolist()
                y_pred.extend(preds)
                y_true.extend(y.tolist())

        acc = sum(1 for a, b in zip(y_true, y_pred) if a == b) / max(1, len(y_true))
        mf1 = f1_score(y_true, y_pred, average="macro")
        print(f"Epoch {epoch:02d}/{args.epochs} | loss={loss_sum/max(1,len(train_loader)):.4f} | val_acc={acc:.4f} | macro_f1={mf1:.4f}", flush=True)

        if acc > best_acc:
            best_acc, best_f1 = acc, mf1
            torch.save({"arch": args.arch, "classes": classes, "state_dict": model.state_dict()}, MODELS_DIR / "crop_disease_model.pt")
            (MODELS_DIR / "classes.json").write_text(json.dumps(classes, indent=2), encoding="utf-8")
            (MODELS_DIR / "metrics.json").write_text(json.dumps({
                "model_name": f"Crop Disease Peak CNN ({args.arch}, 2-stage)",
                "arch": args.arch,
                "img_size": args.img_size,
                "num_classes": len(classes),
                "epochs": args.epochs,
                "best_val_accuracy": round(best_acc, 4),
                "best_macro_f1": round(best_f1, 4),
                "elapsed_sec": round(time.time() - t0, 1),
                "data_dir": str(data_path),
            }, indent=2), encoding="utf-8")
            print(f"  -> SAVED NEW BEST! val_acc={best_acc:.4f}", flush=True)


if __name__ == "__main__":
    main()
