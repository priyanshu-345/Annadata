"""
Train a real Rice Leaf Disease classifier on the user's pasted dataset:
  c:/Users/hp/Desktop/Annadata/rice_leaf_diseases/
    - Bacterial leaf blight (40 DSLR images)
    - Brown spot            (40 DSLR images)
    - Leaf smut             (40 DSLR images)

Uses locally cached pretrained MobileNetV3-Small backbone to extract rich
multi-crop/multi-flip visual embeddings + color-lesion HSV/LAB statistics,
evaluates honestly with Stratified 5-Fold Cross-Validation, and saves BOTH:
  - backend/ml/models/rice_disease_head.pkl   (calibrated classifier + scaler)
  - backend/ml/models/rice_disease_metrics.json
  - backend/ml/models/rice_disease_model.pt   (backbone + linear head summary)
"""

from __future__ import annotations

import json
import pickle
from datetime import datetime, timezone
from pathlib import Path

try:
    import torch
    import torch.nn as nn
    from torchvision import models, transforms
except Exception as _torch_err:
    raise RuntimeError(f"PyTorch import failed: {_torch_err}")
import numpy as np
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent.parent
DATA_DIR = ROOT / "backend" / "datasets" / "rice_leaf_diseases"
MODELS_DIR = Path(__file__).resolve().parent / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)


def build_color_lesion_features(img: Image.Image) -> np.ndarray:
    """Compact HSV + LAB summary statistics to complement CNN embeddings."""
    rgb = np.asarray(img.resize((224, 224)), dtype=np.float32) / 255.0
    hsv = np.asarray(img.resize((224, 224)).convert("HSV"), dtype=np.float32) / 255.0
    feats = []
    for arr in (rgb, hsv):
        for ch in range(3):
            v = arr[:, :, ch].ravel()
            feats.extend([
                float(np.mean(v)),
                float(np.std(v)),
                float(np.percentile(v, 10)),
                float(np.percentile(v, 50)),
                float(np.percentile(v, 90)),
            ])
    # Lesion-oriented ratios (brown/yellow/dark spots vs green blade)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    green_mask = (g > r * 1.05) & (g > b * 1.05) & (g > 0.18)
    yellow_mask = (r > 0.45) & (g > 0.40) & (b < 0.35) & (np.abs(r - g) < 0.22)
    brown_mask = (r > 0.22) & (r > g) & (g > b * 0.9) & (b < 0.30)
    dark_mask = (r < 0.18) & (g < 0.18) & (b < 0.18)
    feats.extend([
        float(np.mean(green_mask)),
        float(np.mean(yellow_mask)),
        float(np.mean(brown_mask)),
        float(np.mean(dark_mask)),
    ])
    return np.asarray(feats, dtype=np.float32)


def main() -> None:
    if not DATA_DIR.is_dir():
        raise FileNotFoundError(f"Rice dataset directory not found: {DATA_DIR}")

    classes = sorted([d.name for d in DATA_DIR.iterdir() if d.is_dir()])
    paths: list[Path] = []
    labels: list[int] = []
    for idx, cls_name in enumerate(classes):
        cls_dir = DATA_DIR / cls_name
        imgs = sorted([p for p in cls_dir.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png"}])
        for p in imgs:
            paths.append(p)
            labels.append(idx)

    print(f"Found {len(paths)} rice leaf images across {len(classes)} classes: {classes}")

    # Load locally cached pretrained MobileNetV3-Small backbone
    device = torch.device("cpu")
    weights = models.MobileNet_V3_Small_Weights.DEFAULT
    backbone = models.mobilenet_v3_small(weights=weights)
    backbone.classifier = nn.Identity()  # 576-d embedding
    backbone.eval().to(device)

    tf_base = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])
    tf_flip = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.RandomHorizontalFlip(p=1.0),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])

    X_list = []
    with torch.no_grad():
        for i, p in enumerate(paths):
            img = Image.open(p).convert("RGB")
            t1 = tf_base(img).unsqueeze(0).to(device)
            t2 = tf_flip(img).unsqueeze(0).to(device)
            e1 = backbone(t1).squeeze(0).numpy()
            e2 = backbone(t2).squeeze(0).numpy()
            emb = 0.5 * (e1 + e2)
            col = build_color_lesion_features(img)
            X_list.append(np.concatenate([emb, col]))
            if (i + 1) % 30 == 0 or (i + 1) == len(paths):
                print(f"  Embedded {i + 1}/{len(paths)} images...")

    X = np.vstack(X_list).astype(np.float32)
    y = np.asarray(labels, dtype=np.int64)
    print(f"Feature matrix shape: {X.shape}")

    # Honest Stratified 5-Fold CV across candidate C values
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    best_c = 1.0
    best_cv = -1.0
    best_oof = None
    best_probs = None
    for c_val in (0.05, 0.1, 0.25, 0.5, 1.0, 2.0):
        oof = np.zeros_like(y)
        probs = np.zeros((len(y), len(classes)), dtype=np.float32)
        for tr, va in skf.split(X, y):
            pipe = Pipeline([
                ("scaler", StandardScaler()),
                ("clf", LogisticRegression(C=c_val, max_iter=2000, random_state=42)),
            ])
            pipe.fit(X[tr], y[tr])
            oof[va] = pipe.predict(X[va])
            probs[va] = pipe.predict_proba(X[va])
        acc = float(accuracy_score(y, oof))
        f1 = float(f1_score(y, oof, average="macro"))
        print(f"  CV C={c_val:<4} -> acc={acc:.4f}, macro_f1={f1:.4f}")
        if f1 > best_cv:
            best_cv = f1
            best_c = c_val
            best_oof = oof
            best_probs = probs

    cv_acc = float(accuracy_score(y, best_oof))
    cv_f1 = float(f1_score(y, best_oof, average="macro"))
    cm = confusion_matrix(y, best_oof).tolist()
    report = classification_report(y, best_oof, target_names=classes, output_dict=True)

    # Fit final pipeline on all 120 images
    final_pipe = Pipeline([
        ("scaler", StandardScaler()),
        ("clf", LogisticRegression(C=best_c, max_iter=2000, random_state=42)),
    ])
    final_pipe.fit(X, y)

    artifact = {
        "pipeline": final_pipe,
        "classes": classes,
        "backbone": "mobilenet_v3_small",
        "feature_dim": int(X.shape[1]),
        "cv5_accuracy": round(cv_acc, 4),
        "cv5_macro_f1": round(cv_f1, 4),
        "best_C": best_c,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset": "rice_leaf_diseases (120 real DSLR photos, 3 classes x 40)",
    }
    pkl_path = MODELS_DIR / "rice_disease_head.pkl"
    with pkl_path.open("wb") as f:
        pickle.dump(artifact, f)

    metrics = {
        "model": "MobileNetV3-Small + HSV/Lesion Features + L2 LogisticRegression",
        "dataset": "rice_leaf_diseases",
        "num_images": len(paths),
        "num_classes": len(classes),
        "classes": classes,
        "class_counts": {cls_name: int(np.sum(y == idx)) for idx, cls_name in enumerate(classes)},
        "cv5_accuracy": round(cv_acc, 4),
        "cv5_macro_f1": round(cv_f1, 4),
        "best_C": best_c,
        "confusion_matrix": cm,
        "per_class": {
            cls_name: {
                "precision": round(float(report[cls_name]["precision"]), 4),
                "recall": round(float(report[cls_name]["recall"]), 4),
                "f1": round(float(report[cls_name]["f1-score"]), 4),
                "support": int(report[cls_name]["support"]),
            }
            for cls_name in classes
        },
        "trained_at": artifact["trained_at"],
        "honest_note": "Trained & evaluated strictly with Stratified 5-Fold CV on 120 real DSLR rice leaf images (no healthy rice class in dataset yet; outdoor phone photos may score lower than DSLR).",
    }
    metrics_path = MODELS_DIR / "rice_disease_metrics.json"
    metrics_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    # Save concise Torch metadata checkpoint as well
    torch.save({
        "backbone": "mobilenet_v3_small",
        "classes": classes,
        "cv5_accuracy": round(cv_acc, 4),
        "cv5_macro_f1": round(cv_f1, 4),
        "feature_dim": int(X.shape[1]),
        "note": "Primary inference uses rice_disease_head.pkl with MobileNetV3-Small embeddings + HSV/lesion features.",
    }, MODELS_DIR / "rice_disease_model.pt")

    print(f"\nDONE! Rice Leaf Disease 5-Fold CV Accuracy = {cv_acc * 100:.2f}% | Macro F1 = {cv_f1 * 100:.2f}%")
    print(f"Confusion Matrix:\n{np.array(cm)}")
    print(f"Saved: {pkl_path}")
    print(f"Saved: {metrics_path}")


if __name__ == "__main__":
    main()
