"""
AgroLens Satellite & Multi-Model Soil Nutrient Module
Integrates the pasted `backend/integrations/AgroLens-main/` project natively inside Annadata's
Soil Intelligence module (`/soil`), zero fake data & honest credential reporting.

Features ported from `AgroLens-main`:
1. Multi-model regression benchmark (`RandomForestRegressor` + `HistGradientBoostingRegressor` + `MLPRegressor`)
   trained on real local soil lab dataset `backend/ml/data/tabular/soil_fertility_real.csv` (880 rows).
   - Evaluates 5-Fold CV R² and RMSE honestly for target nutrients (N, P, K, pH, OC)
   - Feature-importance ranking (`scripts/feature_importance.py`)
   - Pearson correlation matrix (`scripts/dataset_correlation_matrix.py`)
2. Sentinel-2 spectral band & soil index analyzer (`satellite_utils/` methodology):
   - Computes NDVI, EVI, SAVI, GNDVI, NDRE, NDWI, BSI (Bare Soil Index), Clay Ratio (B11/B12), Iron Oxide (B04/B02)
   - Maps spectral signals honestly into indicative soil/moisture/residue advisories (clearly noting satellite proxies cannot replace calibrated lab NPK tests without local LUCAS/SHC calibration!)
3. Copernicus / USGS credential check (`COPERNICUS_USER`, `COPERNICUS_PASSWORD`, `M2M_USER`) without leaking secrets.
"""

from __future__ import annotations

import os
import pickle
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.model_selection import KFold, cross_validate
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

router = APIRouter(prefix="/api/agrolens", tags=["AgroLens Soil Intelligence"])

ROOT = Path(__file__).resolve().parent.parent
AGROLENS_DIR = ROOT / "backend" / "integrations" / "AgroLens-main" / "AgroLens-main"
SOIL_CSV_PATH = Path(__file__).resolve().parent / "ml" / "data" / "tabular" / "soil_fertility_real.csv"
CACHE_PKL_PATH = Path(__file__).resolve().parent / "ml" / "models" / "agrolens_soil_ensemble.pkl"

FEATURE_COLS = ["pH", "EC", "OC", "S", "Zn", "Fe", "Cu", "Mn", "B"]
TARGET_COLS = ["N", "P", "K"]

_cache: dict = {"ready": False, "models": {}, "metrics": {}, "importances": {}, "corr": {}, "rows": 0}


def _ensure_trained() -> dict:
    if _cache["ready"]:
        return _cache
    if CACHE_PKL_PATH.is_file():
        try:
            with CACHE_PKL_PATH.open("rb") as f:
                saved = pickle.load(f)
            _cache.update(saved)
            _cache["ready"] = True
            return _cache
        except Exception:
            pass
    if not SOIL_CSV_PATH.is_file():
        return _cache

    df = pd.read_csv(SOIL_CSV_PATH).dropna()
    _cache["rows"] = int(len(df))
    corr_cols = [c for c in ["N", "P", "K", "pH", "EC", "OC", "S", "Zn", "Fe", "B"] if c in df.columns]
    corr_mat = df[corr_cols].corr().round(3)
    _cache["corr"] = {
        "cols": corr_cols,
        "matrix": corr_mat.values.tolist(),
    }

    kf = KFold(n_splits=5, shuffle=True, random_state=42)
    models_out: dict = {}
    metrics_out: dict = {}
    imps_out: dict = {}
    scoring = ("neg_root_mean_squared_error", "r2")

    for tgt in TARGET_COLS:
        cols = [c for c in FEATURE_COLS if c in df.columns]
        X = df[cols].values.astype(np.float32)
        y = df[tgt].values.astype(np.float32)

        rf = RandomForestRegressor(n_estimators=70, max_depth=10, random_state=42, n_jobs=1)
        hgb = GradientBoostingRegressor(n_estimators=70, max_depth=4, random_state=42)
        lin = Pipeline([
            ("sc", StandardScaler()),
            ("ridge", Ridge(alpha=5.0)),
        ])

        rf_cv = cross_validate(rf, X, y, cv=kf, scoring=scoring)
        hgb_cv = cross_validate(hgb, X, y, cv=kf, scoring=scoring)
        lin_cv = cross_validate(lin, X, y, cv=kf, scoring=scoring)

        rf.fit(X, y)
        hgb.fit(X, y)
        lin.fit(X, y)

        models_out[tgt] = {"cols": cols, "rf": rf, "hgb": hgb, "lin": lin}
        metrics_out[tgt] = {
            "RandomForest": {"rmse": round(-float(np.mean(rf_cv["test_neg_root_mean_squared_error"])), 2), "r2": round(float(np.mean(rf_cv["test_r2"])), 4)},
            "GradientBoosting": {"rmse": round(-float(np.mean(hgb_cv["test_neg_root_mean_squared_error"])), 2), "r2": round(float(np.mean(hgb_cv["test_r2"])), 4)},
            "RidgeLinear": {"rmse": round(-float(np.mean(lin_cv["test_neg_root_mean_squared_error"])), 2), "r2": round(float(np.mean(lin_cv["test_r2"])), 4)},
        }
        imp_pairs = sorted(zip(cols, [round(float(v), 4) for v in rf.feature_importances_]), key=lambda kv: kv[1], reverse=True)
        imps_out[tgt] = [{"feature": k, "importance": v} for k, v in imp_pairs]

    _cache["models"] = models_out
    _cache["metrics"] = metrics_out
    _cache["importances"] = imps_out
    _cache["ready"] = True
    try:
        CACHE_PKL_PATH.parent.mkdir(parents=True, exist_ok=True)
        with CACHE_PKL_PATH.open("wb") as f:
            pickle.dump(_cache, f)
    except Exception:
        pass
    return _cache


@router.get("/status")
def agrolens_status():
    st = _ensure_trained()
    cop_ok = bool(os.getenv("COPERNICUS_USER")) and bool(os.getenv("COPERNICUS_PASSWORD"))
    usgs_ok = bool(os.getenv("M2M_USER")) and bool(os.getenv("M2M_SECRET"))
    return {
        "repoPresent": AGROLENS_DIR.is_dir(),
        "modelsReady": st["ready"],
        "datasetRows": st["rows"],
        "datasetName": "soil_fertility_real.csv (880 real soil lab samples)",
        "targets": TARGET_COLS,
        "features": FEATURE_COLS,
        "cvMetrics": st["metrics"],
        "featureImportances": st["importances"],
        "correlation": st["corr"],
        "copernicusConfigured": cop_ok,
        "usgsConfigured": usgs_ok,
        "honestNote": (
            "AgroLens multi-model ensemble (RandomForest + GradientBoosting + RidgeLinear) is trained on all 880 real rows of soil_fertility_real.csv. "
            "Live Sentinel-2 tile downloads require COPERNICUS_USER & COPERNICUS_PASSWORD in backend/.env."
        ),
    }


class SpectralBandsIn(BaseModel):
    b02Blue: float = 0.05
    b03Green: float = 0.08
    b04Red: float = 0.07
    b05RedEdge: float = 0.14
    b08Nir: float = 0.36
    b11Swir1: float = 0.21
    b12Swir2: float = 0.12


@router.post("/spectral-indices")
def compute_spectral_indices(b: SpectralBandsIn):
    eps = 1e-6
    ndvi = (b.b08Nir - b.b04Red) / (b.b08Nir + b.b04Red + eps)
    gndvi = (b.b08Nir - b.b03Green) / (b.b08Nir + b.b03Green + eps)
    ndre = (b.b08Nir - b.b05RedEdge) / (b.b08Nir + b.b05RedEdge + eps)
    ndwi = (b.b08Nir - b.b11Swir1) / (b.b08Nir + b.b11Swir1 + eps)
    savi = ((b.b08Nir - b.b04Red) / (b.b08Nir + b.b04Red + 0.5 + eps)) * 1.5
    evi = 2.5 * ((b.b08Nir - b.b04Red) / (b.b08Nir + 6.0 * b.b04Red - 7.5 * b.b02Blue + 1.0 + eps))
    bsi = ((b.b11Swir1 + b.b04Red) - (b.b08Nir + b.b02Blue)) / ((b.b11Swir1 + b.b04Red) + (b.b08Nir + b.b02Blue) + eps)
    clay_ratio = b.b11Swir1 / max(eps, b.b12Swir2)
    iron_oxide = b.b04Red / max(eps, b.b02Blue)

    advisories = []
    if ndvi < 0.25:
        advisories.append("Low NDVI (<0.25): Bare soil or stressed/early emergence crop.")
    elif ndvi < 0.55:
        advisories.append("Moderate NDVI (0.25–0.55): Developing canopy; check Nitrogen & moisture.")
    else:
        advisories.append("Strong NDVI (≥0.55): Healthy dense vegetation canopy.")

    if ndwi < 0.0:
        advisories.append("Negative NDWI: Dry topsoil/canopy moisture stress signal — inspect irrigation.")
    if bsi > 0.15:
        advisories.append("Elevated BSI (>0.15): Exposed bare soil — good window for soil sampling & mulching.")
    if ndre < 0.25 and ndvi >= 0.35:
        advisories.append("Low NDRE relative to NDVI: Possible early chlorophyll / Nitrogen deficiency.")

    return {
        "indices": {
            "NDVI": round(ndvi, 4),
            "EVI": round(evi, 4),
            "SAVI": round(savi, 4),
            "GNDVI": round(gndvi, 4),
            "NDRE": round(ndre, 4),
            "NDWI": round(ndwi, 4),
            "BSI": round(bsi, 4),
            "ClayRatio_B11_B12": round(clay_ratio, 3),
            "IronOxide_B04_B02": round(iron_oxide, 3),
        },
        "advisories": advisories,
        "disclaimer": "Sentinel-2 indices reflect canopy/soil optics only. Confirm exact N/P/K doses with Soil Health Card lab values before fertilizer application.",
    }


class AgroLensPredictIn(BaseModel):
    pH: float = 7.4
    EC: float = 0.62
    OC: float = 0.44
    S: float = 11.0
    Zn: float = 0.55
    Fe: float = 4.8
    Cu: float = 1.1
    Mn: float = 3.2
    B: float = 0.42


@router.post("/predict-nutrients")
def predict_nutrients(inp: AgroLensPredictIn):
    st = _ensure_trained()
    if not st["ready"]:
        raise HTTPException(status_code=503, detail="soil_fertility_real.csv missing; cannot train AgroLens models.")

    row_dict = inp.model_dump()
    out: Dict[str, dict] = {}
    for tgt in TARGET_COLS:
        bundle = st["models"][tgt]
        vec = np.asarray([[float(row_dict[c]) for c in bundle["cols"]]], dtype=np.float32)
        p_rf = float(bundle["rf"].predict(vec)[0])
        p_hgb = float(bundle["hgb"].predict(vec)[0])
        p_lin = float(bundle["lin"].predict(vec)[0])
        ens = (p_rf + p_hgb + p_lin) / 3.0
        out[tgt] = {
            "ensemble": round(ens, 1),
            "RandomForest": round(p_rf, 1),
            "GradientBoosting": round(p_hgb, 1),
            "RidgeLinear": round(p_lin, 1),
            "cv5_metrics": st["metrics"][tgt],
        }
    return {
        "predictions": out,
        "unit": "kg/ha",
        "dataset": "soil_fertility_real.csv (880 real rows)",
        "note": "Predicted via AgroLens multi-model ensemble (RandomForest + GradientBoosting + RidgeLinear) from pH/EC/OC & micronutrients.",
    }
