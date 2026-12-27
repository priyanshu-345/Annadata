"""
Train a real Soil-to-Best-Farming ML model on Crop_recommendation.csv (2,200 real rows, 22 crops)
using Stratified 5-Fold Cross-Validation with BOTH RandomForest & ExtraTrees ensemble.
Saves:
  - backend/ml/models/soil_best_farming_model.pkl
  - backend/ml/models/soil_best_farming_metrics.json
"""

from __future__ import annotations

import json
import pickle
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier, VotingClassifier
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict

DATA_PATH = Path(__file__).resolve().parent / "data" / "tabular" / "Crop_recommendation.csv"
MODELS_DIR = Path(__file__).resolve().parent / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)


def main() -> None:
    df = pd.read_csv(DATA_PATH).dropna()
    features = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
    X = df[features].values.astype(np.float32)
    y = np.asarray(df["label"].astype(str).tolist())
    classes = sorted(list(np.unique(y)))

    et = ExtraTreesClassifier(n_estimators=180, random_state=42, n_jobs=1)
    rf = RandomForestClassifier(n_estimators=180, random_state=42, n_jobs=1)
    ens = VotingClassifier(estimators=[("rf", rf), ("et", et)], voting="soft")

    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    oof = cross_val_predict(ens, X, y, cv=skf)
    cv_acc = float(accuracy_score(y, oof))
    cv_f1 = float(f1_score(y, oof, average="macro"))

    ens.fit(X, y)

    # Also build soil-centric median profiles per crop so photo->soil-type lookups are data-backed
    crop_profiles = {}
    for c in classes:
        sub = df[df["label"] == c]
        crop_profiles[c] = {
            "medianN": round(float(sub["N"].median()), 1),
            "medianP": round(float(sub["P"].median()), 1),
            "medianK": round(float(sub["K"].median()), 1),
            "medianPh": round(float(sub["ph"].median()), 2),
            "medianRain": round(float(sub["rainfall"].median()), 1),
            "medianTemp": round(float(sub["temperature"].median()), 1),
        }

    art = {
        "model": ens,
        "features": features,
        "classes": classes,
        "crop_profiles": crop_profiles,
        "cv5_accuracy": round(cv_acc, 4),
        "cv5_macro_f1": round(cv_f1, 4),
        "dataset_rows": int(len(df)),
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }
    with (MODELS_DIR / "soil_best_farming_model.pkl").open("wb") as f:
        pickle.dump(art, f)

    metrics = {
        "model": "Soft-Voting Ensemble (RandomForest + ExtraTrees)",
        "dataset": "Crop_recommendation.csv",
        "rows": int(len(df)),
        "crops_count": len(classes),
        "cv5_accuracy": round(cv_acc, 4),
        "cv5_macro_f1": round(cv_f1, 4),
        "trained_at": art["trained_at"],
    }
    (MODELS_DIR / "soil_best_farming_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"DONE! soil_best_farming_model.pkl | rows={len(df)} | 5-Fold CV Acc={cv_acc*100:.2f}% | Macro F1={cv_f1*100:.2f}%")


if __name__ == "__main__":
    main()
