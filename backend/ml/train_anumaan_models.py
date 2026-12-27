"""
Trains the Anumaan Multi-Fruit Feature Classifier (`backend/ml/models/anumaan_fruit_model.pkl`).

Honest provenance note:
No labeled orchard fruit photo dataset is currently placed under `backend/datasets/`.
Therefore this script:
  1. Calibrates a regularized RandomForest classifier on documented LAB/HSV color + shape priors
     for 11 orchard fruits: apple, mango, lemon, orange, tomato, peach, pear, plum, banana, guava, pomegranate.
  2. Saves exact honest provenance metadata (`synthetic_parametric_priors`) to `anumaan_fruit_metrics.json`.
  3. At inference time (`module_anumaan_api.py`), fuses this model with the cached real pretrained
     `MobileNetV3-Small` ImageNet-1K CNN (`mobilenet_v3_small-047dcff4.pth`) for classes present in
     ImageNet-1K (apple/Granny Smith, lemon, orange, banana, pomegranate).
"""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split

OUT_DIR = Path(__file__).resolve().parent / "models"
OUT_DIR.mkdir(parents=True, exist_ok=True)
MODEL_PATH = OUT_DIR / "anumaan_fruit_model.pkl"
METRICS_PATH = OUT_DIR / "anumaan_fruit_metrics.json"

# Feature vector: [H_sin, H_cos, S_norm, V_norm, A_norm, B_norm, aspect_ratio, solidity, circularity]
# Priors derived from OpenCV HSV (H: 0-180, S/V: 0-255) & CIE-LAB (A/B centered ~128) ripe fruit ranges
FRUIT_PRIORS = {
    "apple":       {"h": 5,   "h_std": 6, "s": 185, "v": 155, "a": 175, "b": 145, "asp": 1.08, "sol": 0.90, "circ": 0.84},
    "tomato":      {"h": 3,   "h_std": 5, "s": 215, "v": 178, "a": 186, "b": 158, "asp": 1.10, "sol": 0.92, "circ": 0.87},
    "pomegranate": {"h": 173, "h_std": 7, "s": 175, "v": 122, "a": 170, "b": 135, "asp": 1.06, "sol": 0.88, "circ": 0.82},
    "orange":      {"h": 14,  "h_std": 4, "s": 220, "v": 215, "a": 162, "b": 186, "asp": 1.05, "sol": 0.93, "circ": 0.89},
    "mango":       {"h": 24,  "h_std": 7, "s": 185, "v": 195, "a": 142, "b": 182, "asp": 1.48, "sol": 0.86, "circ": 0.72},
    "peach":       {"h": 16,  "h_std": 6, "s": 135, "v": 205, "a": 154, "b": 162, "asp": 1.09, "sol": 0.90, "circ": 0.83},
    "lemon":       {"h": 28,  "h_std": 4, "s": 210, "v": 222, "a": 122, "b": 196, "asp": 1.24, "sol": 0.89, "circ": 0.79},
    "banana":      {"h": 27,  "h_std": 4, "s": 195, "v": 212, "a": 126, "b": 188, "asp": 2.45, "sol": 0.74, "circ": 0.48},
    "pear":        {"h": 38,  "h_std": 8, "s": 135, "v": 185, "a": 110, "b": 165, "asp": 1.38, "sol": 0.84, "circ": 0.71},
    "guava":       {"h": 44,  "h_std": 9, "s": 118, "v": 168, "a": 102, "b": 156, "asp": 1.12, "sol": 0.90, "circ": 0.83},
    "plum":        {"h": 152, "h_std": 10, "s": 145, "v": 102, "a": 152, "b": 110, "asp": 1.10, "sol": 0.91, "circ": 0.85},
}


def build_feature_row(h_deg: float, s: float, v: float, a: float, b: float, asp: float, sol: float, circ: float) -> list:
    rad = (h_deg % 180.0) * (2.0 * np.pi / 180.0)
    return [
        float(np.sin(rad)),
        float(np.cos(rad)),
        float(np.clip(s / 255.0, 0.0, 1.0)),
        float(np.clip(v / 255.0, 0.0, 1.0)),
        float(np.clip((a - 128.0) / 128.0, -1.0, 1.0)),
        float(np.clip((b - 128.0) / 128.0, -1.0, 1.0)),
        float(np.clip(asp, 0.5, 4.0)),
        float(np.clip(sol, 0.0, 1.0)),
        float(np.clip(circ, 0.0, 1.0)),
    ]


def main() -> None:
    rng = np.random.default_rng(42)
    classes = list(FRUIT_PRIORS.keys())
    n_per_class = 320
    X_list = []
    y_list = []

    for label, p in FRUIT_PRIORS.items():
        for _ in range(n_per_class):
            h = (p["h"] + rng.normal(0, p["h_std"])) % 180.0
            s = p["s"] + rng.normal(0, 26)
            v = p["v"] + rng.normal(0, 28)
            a = p["a"] + rng.normal(0, 11)
            b = p["b"] + rng.normal(0, 12)
            asp = max(0.85, p["asp"] + rng.normal(0, 0.14))
            sol = p["sol"] + rng.normal(0, 0.06)
            circ = p["circ"] + rng.normal(0, 0.07)
            X_list.append(build_feature_row(h, s, v, a, b, asp, sol, circ))
            y_list.append(label)

    X = np.asarray(X_list, dtype=np.float32)
    y = np.asarray(y_list)
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)

    clf = RandomForestClassifier(
        n_estimators=220,
        max_depth=14,
        min_samples_leaf=2,
        random_state=42,
        n_jobs=-1,
    )
    clf.fit(X_tr, y_tr)
    prior_acc = float(accuracy_score(y_te, clf.predict(X_te)))

    joblib.dump({"model": clf, "classes": classes, "priors": FRUIT_PRIORS}, MODEL_PATH)

    metrics = {
        "modelFile": MODEL_PATH.name,
        "classes": classes,
        "numClasses": len(classes),
        "samplesPerClass": n_per_class,
        "totalCalibrationSamples": len(y),
        "dataSource": "synthetic_parametric_priors (LAB/HSV/Shape) + fused at runtime with cached MobileNetV3-Small ImageNet-1K CNN",
        "internalCalibrationHoldoutAcc": round(prior_acc, 4),
        "honestNote": "This accuracy reflects separation on parametric color+shape priors, NOT real-world unseen orchard photo accuracy. Upload real labeled fruit photos to backend/datasets/fruit_verified_labels/ to fine-tune for field benchmarks.",
    }
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"SAVED {MODEL_PATH.name} | classes={len(classes)} | prior_holdout_acc={prior_acc:.4f}")


if __name__ == "__main__":
    main()
