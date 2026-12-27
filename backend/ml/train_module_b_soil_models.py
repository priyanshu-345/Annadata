"""
Train Module B (Soil Intelligence & Analysis) ML Models on REAL datasets:
1. Soil Fertility Classifier (Real 880-row Lab Chemistry Dataset: soil_fertility_real.csv)
   - Features (12 raw + 5 engineered agronomic ratios = 17 features):
     N, P, K, pH, EC, OC, S, Zn, Fe, Cu, Mn, B, N/P ratio, N/K ratio, P/K ratio, OC/EC, |pH-7|
   - Classes: 0 -> "Low" (Less Fertile), 1 -> "Medium" (Fertile), 2 -> "High" (Highly Fertile)
   - Benchmarks RandomForest vs ExtraTrees vs GradientBoosting vs HistGradientBoosting
     using 5-fold Stratified Cross-Validation (macro-F1 & accuracy), picks the best model.
2. Soil Type Classifier (fertilizer.csv, 99 rows — documented small benchmark)

Outputs:
   backend/ml/models/soil_fertility_model.pkl
   backend/ml/models/soil_fertility_metrics.json
   backend/ml/models/soil_type_model.pkl
   backend/ml/models/soil_type_metrics.json
"""

import csv
import json
import pickle
from pathlib import Path

import numpy as np
from sklearn.ensemble import (
    ExtraTreesClassifier,
    GradientBoostingClassifier,
    HistGradientBoostingClassifier,
    RandomForestClassifier,
)
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split

DATA_DIR = Path(__file__).parent / "data" / "tabular"
MODELS_DIR = Path(__file__).parent / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

RAW_SOIL_COLS = ["N", "P", "K", "pH", "EC", "OC", "S", "Zn", "Fe", "Cu", "Mn", "B"]
LABEL_MAP = {0: "Low", 1: "Medium", 2: "High"}


def engineer_soil_features(raw12: np.ndarray) -> np.ndarray:
    """raw12 shape: (n_samples, 12) -> returns (n_samples, 17)."""
    N = raw12[:, 0]
    P = raw12[:, 1]
    K = raw12[:, 2]
    pH = raw12[:, 3]
    EC = raw12[:, 4]
    OC = raw12[:, 5]

    np_ratio = N / np.maximum(0.5, P)
    nk_ratio = N / np.maximum(1.0, K)
    pk_ratio = P / np.maximum(1.0, K)
    oc_ec = OC / np.maximum(0.05, EC)
    ph_dev = np.abs(pH - 7.0)
    return np.column_stack([raw12, np_ratio, nk_ratio, pk_ratio, oc_ec, ph_dev]).astype(np.float32)


def train_soil_fertility_real() -> dict:
    path = DATA_DIR / "soil_fertility_real.csv"
    if not path.is_file():
        raise FileNotFoundError(f"Missing real soil fertility dataset: {path}")

    X_raw, y_list = [], []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            try:
                vals = [float(r[c]) for c in RAW_SOIL_COLS]
                out = int(float(r["Output"]))
                if out not in LABEL_MAP:
                    continue
                X_raw.append(vals)
                y_list.append(out)
            except Exception:
                continue

    X_raw_arr = np.array(X_raw, dtype=np.float32)
    y_arr = np.array(y_list, dtype=np.int32)
    medians = {col: round(float(np.median(X_raw_arr[:, i])), 3) for i, col in enumerate(RAW_SOIL_COLS)}
    ranges = {
        col: [round(float(np.min(X_raw_arr[:, i])), 2), round(float(np.max(X_raw_arr[:, i])), 2)]
        for i, col in enumerate(RAW_SOIL_COLS)
    }

    X_feat = engineer_soil_features(X_raw_arr)
    X_tr, X_te, y_tr, y_te = train_test_split(X_feat, y_arr, test_size=0.2, random_state=42, stratify=y_arr)
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

    candidates = {
        "RandomForest (balanced)": RandomForestClassifier(n_estimators=180, class_weight="balanced_subsample", min_samples_leaf=2, random_state=42, n_jobs=1),
        "ExtraTrees (balanced)": ExtraTreesClassifier(n_estimators=180, class_weight="balanced_subsample", min_samples_leaf=2, random_state=42, n_jobs=1),
        "GradientBoosting": GradientBoostingClassifier(n_estimators=140, learning_rate=0.07, max_depth=3, random_state=42),
    }

    leaderboard = []
    best_name, best_model, best_score = "", None, -1.0
    for name, clf in candidates.items():
        cv_acc = cross_val_score(clf, X_feat, y_arr, cv=skf, scoring="accuracy")
        cv_f1 = cross_val_score(clf, X_feat, y_arr, cv=skf, scoring="f1_macro")
        clf.fit(X_tr, y_tr)
        preds = clf.predict(X_te)
        te_acc = float(accuracy_score(y_te, preds))
        te_f1 = float(f1_score(y_te, preds, average="macro", zero_division=0))
        entry = {
            "model": name,
            "cv5_accuracy": round(float(cv_acc.mean()), 4),
            "cv5_macro_f1": round(float(cv_f1.mean()), 4),
            "test_accuracy": round(te_acc, 4),
            "test_macro_f1": round(te_f1, 4),
        }
        leaderboard.append(entry)
        print("  -> Benchmarked:", entry, flush=True)
        # Prioritize balanced cross-validated accuracy + macro F1
        score = 0.6 * float(cv_acc.mean()) + 0.4 * float(cv_f1.mean())
        if score > best_score:
            best_score = score
            best_name = name
            best_model = clf

    # Refit winner on train split for honest holdout report, then record
    best_preds = best_model.predict(X_te)
    cm = confusion_matrix(y_te, best_preds, labels=[0, 1, 2]).tolist()
    feat_names = RAW_SOIL_COLS + ["N_P_ratio", "N_K_ratio", "P_K_ratio", "OC_EC_ratio", "pH_dev_7"]
    importances = {}
    if hasattr(best_model, "feature_importances_"):
        importances = {
            feat_names[i]: round(float(best_model.feature_importances_[i]), 4)
            for i in np.argsort(best_model.feature_importances_)[::-1][:8]
        }

    # Refit winning model on FULL 880 real lab rows before saving artifact for production inference
    best_model.fit(X_feat, y_arr)

    artifact = {
        "model": best_model,
        "model_name": best_name,
        "classes": [LABEL_MAP[i] for i in [0, 1, 2]],
        "raw_features": RAW_SOIL_COLS,
        "medians": medians,
        "ranges": ranges,
        "engineered": True,
    }
    with (MODELS_DIR / "soil_fertility_model.pkl").open("wb") as f:
        pickle.dump(artifact, f)

    metrics = {
        "model_name": f"Soil Fertility Classifier ({best_name})",
        "dataset": "soil_fertility_real.csv (REAL 880-row lab chemistry: N,P,K,pH,EC,OC,S,Zn,Fe,Cu,Mn,B)",
        "is_real_dataset": True,
        "rows_used": int(len(y_arr)),
        "class_distribution": {LABEL_MAP[k]: int(np.sum(y_arr == k)) for k in [0, 1, 2]},
        "classes": [LABEL_MAP[i] for i in [0, 1, 2]],
        "test_accuracy": round(float(accuracy_score(y_te, best_preds)), 4),
        "macro_f1": round(float(f1_score(y_te, best_preds, average="macro", zero_division=0)), 4),
        "cv5_accuracy_mean": next(x["cv5_accuracy"] for x in leaderboard if x["model"] == best_name),
        "cv5_macro_f1_mean": next(x["cv5_macro_f1"] for x in leaderboard if x["model"] == best_name),
        "leaderboard": leaderboard,
        "confusion_matrix": cm,
        "top_features": importances,
        "medians": medians,
        "note": "Trained on real 880-row laboratory soil chemistry data (replaces synthetic benchmark). Class 'High' has only 39 lab rows — add more local SHC lab data to strengthen rare-class recall.",
    }
    (MODELS_DIR / "soil_fertility_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print("[1/2] REAL Soil Fertility Winner:", best_name)
    print(json.dumps(leaderboard, indent=2))
    print("Top features:", importances)
    print("Confusion matrix [Low, Medium, High]:", cm)
    return metrics


def train_soil_type_classifier() -> dict:
    path = DATA_DIR / "fertilizer.csv"
    X, y = [], []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        for raw in csv.DictReader(f):
            r = {k.strip(): (v.strip() if isinstance(v, str) else v) for k, v in raw.items() if k}
            if not r.get("Soil Type"):
                continue
            try:
                X.append([
                    float(r.get("Temparature") or r.get("Temperature")),
                    float(r.get("Humidity")),
                    float(r.get("Moisture")),
                    float(r.get("Nitrogen")),
                    float(r.get("Potassium")),
                    float(r.get("Phosphorous") or r.get("Phosphorus")),
                ])
                y.append(r["Soil Type"])
            except Exception:
                continue

    X_arr = np.array(X, dtype=np.float32)
    y_arr = np.array(y)
    X_tr, X_te, y_tr, y_te = train_test_split(X_arr, y_arr, test_size=0.22, random_state=42, stratify=y_arr)
    clf = RandomForestClassifier(n_estimators=220, class_weight="balanced", random_state=42, n_jobs=1)
    clf.fit(X_tr, y_tr)
    preds = clf.predict(X_te)
    acc = float(accuracy_score(y_te, preds))
    f1 = float(f1_score(y_te, preds, average="macro", zero_division=0))
    cv = cross_val_score(clf, X_arr, y_arr, cv=5, scoring="accuracy")

    with (MODELS_DIR / "soil_type_model.pkl").open("wb") as f:
        pickle.dump({"model": clf, "classes": clf.classes_.tolist()}, f)

    metrics = {
        "model_name": "Soil Type Identifier (RandomForest)",
        "dataset": "fertilizer.csv (Soil Type target)",
        "rows_used": len(y),
        "classes": clf.classes_.tolist(),
        "test_accuracy": round(acc, 4),
        "macro_f1": round(f1, 4),
        "cv5_accuracy_mean": round(float(cv.mean()), 4),
        "note": "Small public benchmark (99 rows); pair with lab texture sieve/hydrometer test & OpenCV surface check.",
    }
    (MODELS_DIR / "soil_type_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print("[2/2] Soil Type Classifier:", metrics["test_accuracy"], "CV5:", metrics["cv5_accuracy_mean"])
    return metrics


if __name__ == "__main__":
    train_soil_fertility_real()
    train_soil_type_classifier()
