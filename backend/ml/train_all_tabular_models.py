"""
Train ALL real tabular ML models for Annadata · AGRI-NEXUS AI
using the public datasets downloaded from AGRI_NEXUS_AI_Dataset_Catalog.xlsx.

Models trained & evaluated:
1. Crop Recommendation (RandomForestClassifier)      -> ml/models/crop_recommender.pkl
2. Fertilizer Recommendation (Pipeline + RF)         -> ml/models/fertilizer_model.pkl
3. India Crop Yield Prediction (HistGradientBoost)   -> ml/models/yield_model.pkl

Usage:
    python ml/train_all_tabular_models.py
"""

import csv
import json
import pickle
from pathlib import Path

import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestClassifier
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error, r2_score
from sklearn.model_selection import cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder

DATA_DIR = Path(__file__).parent / "data" / "tabular"
MODELS_DIR = Path(__file__).parent / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)


def train_crop_recommender() -> dict:
    path = DATA_DIR / "Crop_recommendation.csv"
    if not path.is_file():
        return {"status": "skipped", "reason": f"Missing {path}"}

    rows = []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for r in reader:
            try:
                rows.append((
                    [
                        float(r["N"]),
                        float(r["P"]),
                        float(r["K"]),
                        float(r["temperature"]),
                        float(r["humidity"]),
                        float(r["ph"]),
                        float(r["rainfall"]),
                    ],
                    r["label"].strip(),
                ))
            except Exception:
                continue

    X = np.array([x[0] for x in rows], dtype=np.float32)
    y = np.array([x[1] for x in rows])
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    clf = RandomForestClassifier(n_estimators=220, random_state=42, n_jobs=1)
    clf.fit(X_train, y_train)
    preds = clf.predict(X_test)
    acc = float(accuracy_score(y_test, preds))
    f1 = float(f1_score(y_test, preds, average="macro"))
    cv = cross_val_score(clf, X, y, cv=5, scoring="accuracy")

    artifact = {
        "model": clf,
        "features": ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"],
        "classes": clf.classes_.tolist(),
    }
    with (MODELS_DIR / "crop_recommender.pkl").open("wb") as f:
        pickle.dump(artifact, f)

    metrics = {
        "model_name": "Crop Recommendation (RandomForestClassifier)",
        "dataset": "Crop_recommendation.csv",
        "rows_used": len(rows),
        "num_classes": len(clf.classes_),
        "test_accuracy": round(acc, 4),
        "macro_f1": round(f1, 4),
        "cv5_accuracy_mean": round(float(cv.mean()), 4),
        "cv5_accuracy_std": round(float(cv.std()), 4),
    }
    (MODELS_DIR / "crop_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print("[1/3] Crop Recommendation:", metrics)
    return metrics


def train_fertilizer_recommender() -> dict:
    path = DATA_DIR / "fertilizer.csv"
    if not path.is_file():
        return {"status": "skipped", "reason": f"Missing {path}"}

    X_cat, X_num, y = [], [], []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        raw_reader = csv.DictReader(f)
        for raw_row in raw_reader:
            r = {k.strip(): (v.strip() if isinstance(v, str) else v) for k, v in raw_row.items() if k}
            if not r.get("Fertilizer Name"):
                continue
            try:
                temp = float(r.get("Temparature") or r.get("Temperature"))
                hum = float(r.get("Humidity"))
                moist = float(r.get("Moisture"))
                n_val = float(r.get("Nitrogen"))
                k_val = float(r.get("Potassium"))
                p_val = float(r.get("Phosphorous") or r.get("Phosphorus"))
                soil = r.get("Soil Type", "Loamy")
                crop = r.get("Crop Type", "Wheat")
                X_num.append([temp, hum, moist, n_val, k_val, p_val])
                X_cat.append([soil, crop])
                y.append(r["Fertilizer Name"])
            except Exception:
                continue

    X_combined = np.hstack([np.array(X_num, dtype=object), np.array(X_cat, dtype=object)])
    y_arr = np.array(y)

    pre = ColumnTransformer([
        ("num", "passthrough", [0, 1, 2, 3, 4, 5]),
        ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), [6, 7]),
    ])
    pipe = Pipeline([
        ("pre", pre),
        ("clf", RandomForestClassifier(n_estimators=200, random_state=42)),
    ])

    X_train, X_test, y_train, y_test = train_test_split(X_combined, y_arr, test_size=0.2, random_state=42)
    pipe.fit(X_train, y_train)
    preds = pipe.predict(X_test)
    acc = float(accuracy_score(y_test, preds))
    f1 = float(f1_score(y_test, preds, average="macro", zero_division=0))

    soil_types = sorted({c[0] for c in X_cat})
    crop_types = sorted({c[1] for c in X_cat})

    artifact = {
        "pipeline": pipe,
        "soil_types": soil_types,
        "crop_types": crop_types,
        "classes": pipe.named_steps["clf"].classes_.tolist(),
    }
    with (MODELS_DIR / "fertilizer_model.pkl").open("wb") as f:
        pickle.dump(artifact, f)

    metrics = {
        "model_name": "Fertilizer Prediction (RandomForest Pipeline)",
        "dataset": "fertilizer.csv",
        "rows_used": len(y),
        "num_classes": len(artifact["classes"]),
        "test_accuracy": round(acc, 4),
        "macro_f1": round(f1, 4),
        "note": "Small prototype benchmark (~100 rows); combine with Soil Health Card lab rules for production.",
    }
    (MODELS_DIR / "fertilizer_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print("[2/3] Fertilizer Prediction:", metrics)
    return metrics


def train_yield_predictor() -> dict:
    path = DATA_DIR / "crop_production.csv"
    if not path.is_file():
        return {"status": "skipped", "reason": f"Missing {path}"}

    cats, nums, targets = [], [], []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for r in reader:
            try:
                area = float(r.get("Area") or 0)
                prod = float(r.get("Production") or 0)
                year = float(r.get("Crop_Year") or 0)
                if area <= 0.5 or prod <= 0 or year <= 0:
                    continue
                yld = prod / area  # tonnes per hectare
                if yld > 80:  # remove extreme data-entry errors (e.g., coconut counts vs tonnes)
                    continue
                state = (r.get("State_Name") or "").strip()
                district = (r.get("District_Name") or "").strip()
                season = (r.get("Season") or "").strip()
                crop = (r.get("Crop") or "").strip()
                if not state or not crop or not season:
                    continue
                cats.append([state, district, season, crop])
                nums.append([year, np.log1p(area)])
                targets.append(yld)
            except Exception:
                continue

    if len(targets) < 500:
        return {"status": "skipped", "reason": f"Insufficient valid rows ({len(targets)})"}

    # Subsample cleanly if huge (>60k) to keep training fast & responsive on laptop CPU
    rng = np.random.default_rng(42)
    idx = np.arange(len(targets))
    if len(idx) > 60000:
        idx = rng.choice(idx, size=60000, replace=False)

    cat_arr = np.array([cats[i] for i in idx], dtype=object)
    num_arr = np.array([nums[i] for i in idx], dtype=np.float32)
    y_arr = np.array([targets[i] for i in idx], dtype=np.float32)

    # Cap at 98th percentile to stabilize regression against rare outliers
    cap = float(np.percentile(y_arr, 98))
    y_arr = np.clip(y_arr, 0, cap)

    enc = OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1)
    cat_enc = enc.fit_transform(cat_arr).astype(np.float32)
    X_all = np.hstack([cat_enc, num_arr])

    X_train, X_test, y_train, y_test = train_test_split(X_all, y_arr, test_size=0.2, random_state=42)
    reg = HistGradientBoostingRegressor(
        categorical_features=[0, 2, 3],
        max_iter=220,
        max_depth=10,
        learning_rate=0.08,
        random_state=42,
    )
    reg.fit(X_train, y_train)
    preds = np.clip(reg.predict(X_test), 0, cap)
    mae = float(mean_absolute_error(y_test, preds))
    r2 = float(r2_score(y_test, preds))

    top_states = sorted({c[0] for c in cat_arr})
    top_seasons = sorted({c[2] for c in cat_arr})
    top_crops = sorted({c[3] for c in cat_arr})

    artifact = {
        "model": reg,
        "encoder": enc,
        "states": top_states,
        "seasons": top_seasons,
        "crops": top_crops,
        "cap_t_per_ha": round(cap, 2),
    }
    with (MODELS_DIR / "yield_model.pkl").open("wb") as f:
        pickle.dump(artifact, f)

    metrics = {
        "model_name": "India Crop Yield (HistGradientBoostingRegressor)",
        "dataset": "crop_production.csv",
        "rows_total_clean": len(targets),
        "rows_trained_on": len(idx),
        "num_states": len(top_states),
        "num_crops": len(top_crops),
        "test_mae_t_per_ha": round(mae, 3),
        "test_r2": round(r2, 4),
    }
    (MODELS_DIR / "yield_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print("[3/3] India Crop Yield:", metrics)
    return metrics


def main() -> None:
    print("Training ALL Annadata AGRI-NEXUS AI tabular models...")
    summary = {
        "crop_recommender": train_crop_recommender(),
        "fertilizer_recommender": train_fertilizer_recommender(),
        "yield_predictor": train_yield_predictor(),
    }
    (MODELS_DIR / "training_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("\nSaved summary to ml/models/training_summary.json")


if __name__ == "__main__":
    main()
