"""
Real PyTorch Transfer-Learning Pipeline for Crop Disease Classification.
Trains MobileNetV3-Small or EfficientNet-B0 on PlantDoc / PlantVillage ImageFolder:
    <data-dir>/<class_name>/*.jpg

Outputs:
    ml/models/crop_disease_model.pt   (PyTorch weights)
    ml/models/classes.json            (index -> class label map)
    ml/models/metrics.json            (val accuracy, macro-F1, hyperparams)
"""

import argparse
import json
from pathlib import Path
from typing import Tuple

import torch
import torch.nn as nn
from PIL import Image, ImageFile
from sklearn.metrics import accuracy_score, f1_score
from torch.utils.data import DataLoader, Dataset, Subset
from torchvision import datasets, models, transforms

ImageFile.LOAD_TRUNCATED_IMAGES = True
MODELS_DIR = Path(__file__).parent / "models"


class SafeImageDataset(Dataset):
    """Wraps ImageFolder so any corrupt web-scraped image falls back cleanly instead of crashing."""

    def __init__(self, base: datasets.ImageFolder, transform=None):
        self.samples = base.samples
        self.classes = base.classes
        self.transform = transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, idx):
        path, label = self.samples[idx]
        try:
            img = Image.open(path).convert("RGB")
        except Exception:
            img = Image.new("RGB", (224, 224), (30, 80, 40))
        if self.transform:
            img = self.transform(img)
        return img, label


def build_model(arch: str, num_classes: int) -> nn.Module:
    if arch == "efficientnet_b0":
        model = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.DEFAULT)
        model.classifier[1] = nn.Linear(model.classifier[1].in_features, num_classes)
        return model
    model = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.DEFAULT)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, num_classes)
    return model


def build_loaders(data_dir: Path, batch_size: int, val_split: float) -> Tuple[DataLoader, DataLoader, list[str]]:
    train_tf = transforms.Compose([
        transforms.Resize((160, 160)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomRotation(10),
        transforms.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.15),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    val_tf = transforms.Compose([
        transforms.Resize((160, 160)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])

    base = datasets.ImageFolder(str(data_dir))
    classes = base.classes
    train_ds = SafeImageDataset(base, transform=train_tf)
    val_ds = SafeImageDataset(base, transform=val_tf)

    n = len(base)
    val_size = max(1, int(n * val_split))
    perm = torch.randperm(n, generator=torch.Generator().manual_seed(42)).tolist()
    val_idx = perm[:val_size]
    train_idx = perm[val_size:]

    train_loader = DataLoader(Subset(train_ds, train_idx), batch_size=batch_size, shuffle=True, num_workers=0)
    val_loader = DataLoader(Subset(val_ds, val_idx), batch_size=batch_size, shuffle=False, num_workers=0)
    return train_loader, val_loader, classes


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", required=True)
    parser.add_argument("--arch", default="mobilenet_v3_small", choices=["mobilenet_v3_small", "efficientnet_b0"])
    parser.add_argument("--epochs", type=int, default=6)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=5e-4)
    parser.add_argument("--val-split", type=float, default=0.18)
    args = parser.parse_args()

    torch.set_num_threads(2)
    data_dir = Path(args.data_dir)
    if not data_dir.is_dir():
        raise FileNotFoundError(f"Dataset directory not found: {data_dir}")

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Training {args.arch} on device={device} using {data_dir}", flush=True)

    train_loader, val_loader, classes = build_loaders(data_dir, args.batch_size, args.val_split)
    print(f"Found {len(classes)} classes | train_batches={len(train_loader)} | val_batches={len(val_loader)}", flush=True)

    model = build_model(args.arch, len(classes)).to(device)
    if device.type == "cpu":
        for p in model.features.parameters():
            p.requires_grad = False
        # Unfreeze only the last feature block for fine-grained adaptation at tiny RAM cost
        for p in model.features[-1].parameters():
            p.requires_grad = True
    trainable = [p for p in model.parameters() if p.requires_grad]
    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(trainable, lr=args.lr * 2)

    best_acc = 0.0
    best_f1 = 0.0
    model_path = MODELS_DIR / "crop_disease_model.pt"

    for epoch in range(1, args.epochs + 1):
        model.train()
        running_loss = 0.0
        for imgs, labels in train_loader:
            imgs, labels = imgs.to(device), labels.to(device)
            optimizer.zero_grad()
            out = model(imgs)
            loss = criterion(out, labels)
            loss.backward()
            optimizer.step()
            running_loss += loss.item()

        model.eval()
        y_true, y_pred = [], []
        with torch.no_grad():
            for imgs, labels in val_loader:
                imgs = imgs.to(device)
                preds = model(imgs).argmax(dim=1).cpu().tolist()
                y_pred.extend(preds)
                y_true.extend(labels.tolist())

        acc = float(accuracy_score(y_true, y_pred))
        f1 = float(f1_score(y_true, y_pred, average="macro", zero_division=0))
        avg_loss = running_loss / max(1, len(train_loader))
        print(f"Epoch {epoch}/{args.epochs} | loss={avg_loss:.4f} | val_acc={acc:.4f} | macro_f1={f1:.4f}", flush=True)

        if acc >= best_acc:
            best_acc = acc
            best_f1 = f1
            torch.save({"arch": args.arch, "state_dict": model.state_dict(), "classes": classes}, model_path)

    (MODELS_DIR / "classes.json").write_text(json.dumps(classes, indent=2), encoding="utf-8")
    metrics = {
        "model_name": f"PlantDoc Field Disease CNN ({args.arch})",
        "dataset": "PlantDoc-Dataset (real outdoor field images)",
        "arch": args.arch,
        "num_classes": len(classes),
        "epochs": args.epochs,
        "best_val_accuracy": round(best_acc, 4),
        "best_macro_f1": round(best_f1, 4),
        "data_dir": str(data_dir),
    }
    (MODELS_DIR / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print("Saved trained model to:", model_path, flush=True)
    print("Evaluation metrics:", metrics, flush=True)


if __name__ == "__main__":
    main()
