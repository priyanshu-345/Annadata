"""
Unified FastAPI Inference Server for Annadata · AGRI-NEXUS AI.
Serves ALL trained real-dataset ML models to the React web app on http://localhost:4900/:

- GET  /health              -> live model registry + real accuracy/R2 metrics
- POST /predict/crop        -> Crop Recommendation (RandomForest, 2,200 rows)
- POST /predict/fertilizer  -> Fertilizer Recommendation (RF Pipeline)
- POST /predict/yield       -> India Crop Yield (HistGradientBoosting, tonnes/ha & q/acre)
- POST /predict             -> Leaf Disease Classification (PyTorch PlantVillage, when trained)

Run:
    uvicorn ml.serve_api:app --host 0.0.0.0 --port 8000 --reload
"""

import io
import json
import pickle
from pathlib import Path
from typing import List, Optional

try:
    import torch  # noqa: F401 - preload c10.dll before numpy/sklearn on Windows
except Exception:
    pass
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

MODELS_DIR = Path(__file__).parent / "models"

app = FastAPI(title="Annadata · AGRI-NEXUS AI Unified Backend", version="3.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount real SQLite Auth & Module A (Farmer Profile & Farm Management) API
import sys as _sys
_root = str(Path(__file__).resolve().parent.parent.parent)
if _root not in _sys.path:
    _sys.path.insert(0, _root)
from backend.module_a_api import router as module_a_router  # noqa: E402
from backend.module_b_api import router as module_b_router  # noqa: E402
from backend.module_c_api import router as module_c_router  # noqa: E402
from backend.module_d_api import router as module_d_router  # noqa: E402
from backend.module_e_api import router as module_e_router  # noqa: E402
from backend.module_fg_api import router_f as module_f_router, router_g as module_g_router  # noqa: E402
from backend.module_land_api import router as module_land_router  # noqa: E402
from backend.module_view3d_api import router as module_view3d_router  # noqa: E402
from backend.module_geopulse_api import router as module_geopulse_router  # noqa: E402
from backend.module_agrolens_api import router as module_agrolens_router  # noqa: E402
from backend.module_veridian_api import router as module_veridian_router  # noqa: E402
from backend.module_vendor_connect_api import router as module_vendor_connect_router  # noqa: E402
from backend.module_anumaan_api import router as module_anumaan_router  # noqa: E402
from backend.module_gemini_assistant import router as module_assistant_router  # noqa: E402
from backend.module_dairy_api import router as module_dairy_router  # noqa: E402
from backend.module_quality_grading_api import router as module_quality_grading_router  # noqa: E402
from backend.modules_rest_api import router as modules_rest_router  # noqa: E402
app.include_router(module_a_router)
app.include_router(module_b_router)
app.include_router(module_c_router)
app.include_router(module_d_router)
app.include_router(module_e_router)
app.include_router(module_f_router)
app.include_router(module_g_router)
app.include_router(module_land_router)
app.include_router(module_view3d_router)
app.include_router(module_geopulse_router)
app.include_router(module_agrolens_router)
app.include_router(module_veridian_router)
app.include_router(module_vendor_connect_router)
app.include_router(module_anumaan_router)
app.include_router(module_assistant_router)
app.include_router(module_dairy_router)
app.include_router(module_quality_grading_router)
app.include_router(modules_rest_router)

# Loaded model state
_crop_art: Optional[dict] = None
_fert_art: Optional[dict] = None
_yield_art: Optional[dict] = None
_mandi_art: Optional[dict] = None
_disease_risk_art: Optional[dict] = None
_smart_irr_art: Optional[dict] = None
_smart_yield_art: Optional[dict] = None
_fert_dc_art: Optional[dict] = None
_soil_type_dc_art: Optional[dict] = None
_disease_model = None
_disease_classes: List[str] = []
_disease_arch = "mobilenet_v3_small"


def load_json(name: str):
    p = MODELS_DIR / name
    return json.loads(p.read_text(encoding="utf-8")) if p.is_file() else None


def _load_pkl(name: str) -> Optional[dict]:
    p = MODELS_DIR / name
    if p.is_file():
        try:
            with p.open("rb") as f:
                return pickle.load(f)
        except Exception as exc:
            print(f"[WARN] Could not load {name}: {exc}")
    return None


def load_all_models() -> None:
    global _crop_art, _fert_art, _yield_art, _mandi_art, _disease_risk_art, _smart_irr_art, _smart_yield_art, _fert_dc_art, _soil_type_dc_art, _disease_model, _disease_classes, _disease_arch

    import os

    skip_large = os.getenv("SKIP_LARGE_MODELS") == "1"
    _crop_art = _load_pkl("crop_recommender.pkl")
    _fert_art = _load_pkl("fertilizer_model.pkl")
    _yield_art = _load_pkl("yield_model.pkl")
    _mandi_art = _load_pkl("mandi_price_model.pkl")
    _smart_irr_art = _load_pkl("smart_irrigation_model.pkl")

    if not skip_large:
        _disease_risk_art = _load_pkl("disease_risk_model.pkl")
        _smart_yield_art = _load_pkl("smart_sensor_yield_model.pkl")
        _fert_dc_art = _load_pkl("fertilizer_datacore_model.pkl")
        _soil_type_dc_art = _load_pkl("soil_type_datacore_model.pkl")

    disease_p = MODELS_DIR / "crop_disease_model.pt"
    if disease_p.is_file():
        try:
            import torch
            import torch.nn as nn
            from torchvision import models

            ckpt = torch.load(disease_p, map_location="cpu", weights_only=False)
            _disease_arch = ckpt.get("arch", "mobilenet_v3_small")
            _disease_classes = ckpt.get("classes", [])
            if _disease_arch == "efficientnet_b0":
                m = models.efficientnet_b0(weights=None)
                m.classifier[1] = nn.Linear(m.classifier[1].in_features, len(_disease_classes))
            else:
                m = models.mobilenet_v3_small(weights=None)
                m.classifier[3] = nn.Linear(m.classifier[3].in_features, len(_disease_classes))
            m.load_state_dict(ckpt["state_dict"])
            m.eval()
            _disease_model = m
        except Exception as exc:
            print(f"[WARN] Could not load PyTorch disease model: {exc}")


load_all_models()


class CropRequest(BaseModel):
    N: float
    P: float
    K: float
    temperature: float
    humidity: float
    ph: float
    rainfall: float


class FertilizerRequest(BaseModel):
    temperature: float
    humidity: float
    moisture: float
    soil_type: str
    crop_type: str
    nitrogen: float
    potassium: float
    phosphorous: float


class YieldRequest(BaseModel):
    state: str = "Uttar Pradesh"
    district: str = "LUCKNOW"
    season: str = "Rabi"
    crop: str = "Wheat"
    year: int = 2024
    area_ha: float = 1.0


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": _disease_model is not None,
        "classes_count": len(_disease_classes),
        "models": {
            "crop_recommender": {
                "loaded": _crop_art is not None,
                "metrics": load_json("crop_metrics.json"),
            },
            "fertilizer_recommender": {
                "loaded": _fert_art is not None,
                "metrics": load_json("fertilizer_metrics.json"),
            },
            "yield_predictor": {
                "loaded": _yield_art is not None,
                "metrics": load_json("yield_metrics.json"),
                "crops_sample": (_yield_art["crops"][:40] if _yield_art else []),
                "states": (_yield_art["states"] if _yield_art else []),
                "seasons": (_yield_art["seasons"] if _yield_art else []),
            },
            "disease_vision": {
                "loaded": _disease_model is not None,
                "arch": _disease_arch,
                "metrics": load_json("metrics.json"),
            },
            "mandi_price_ml": {
                "loaded": _mandi_art is not None,
                "metrics": load_json("mandi_price_metrics.json"),
            },
            "disease_risk_sensor": {
                "loaded": _disease_risk_art is not None,
                "metrics": load_json("disease_risk_metrics.json"),
            },
            "smart_irrigation_ml": {
                "loaded": _smart_irr_art is not None,
                "metrics": load_json("smart_irrigation_metrics.json"),
            },
            "smart_sensor_yield": {
                "loaded": _smart_yield_art is not None,
                "metrics": load_json("smart_sensor_yield_metrics.json"),
            },
            "fertilizer_datacore_8k": {
                "loaded": _fert_dc_art is not None,
                "metrics": load_json("fertilizer_datacore_metrics.json"),
            },
            "soil_type_datacore_8k": {
                "loaded": _soil_type_dc_art is not None,
                "metrics": load_json("soil_type_datacore_metrics.json"),
            },
        },
        "all_models_manifest": load_json("all_models_manifest.json"),
    }


_supa_health_cache = {"ts": 0.0, "data": None}


@app.get("/api/supabase/status")
def supabase_status():
    import time

    now = time.monotonic()
    if _supa_health_cache["data"] is not None and (now - _supa_health_cache["ts"]) < 30.0:
        return _supa_health_cache["data"]
    from backend.supabase_client import get_supabase_health

    res = get_supabase_health()
    _supa_health_cache["ts"] = now
    _supa_health_cache["data"] = res
    return res


class MandiPriceRequest(BaseModel):
    state: str = "Uttar Pradesh"
    district: str = "Agra"
    market: str = "Agra"
    commodity: str = "Potato"
    variety: str = "Other"


@app.get("/api/mandi/dataset-options")
def mandi_dataset_options():
    if _mandi_art is None:
        raise HTTPException(status_code=503, detail="mandi_price_model.pkl not trained yet.")
    return {
        "rows": _mandi_art["rows"],
        "arrivalDate": _mandi_art["arrival_date"],
        "states": _mandi_art["states"],
        "commodities": _mandi_art["commodities"],
        "marketsSample": _mandi_art["markets_sample"][:60],
        "metrics": load_json("mandi_price_metrics.json"),
    }


@app.post("/predict/mandi-price")
def predict_mandi_price(req: MandiPriceRequest):
    if _mandi_art is None:
        raise HTTPException(status_code=503, detail="mandi_price_model.pkl not trained yet.")
    import pandas as pd

    pipe = _mandi_art["pipeline"]
    df_in = pd.DataFrame([{
        "state": req.state.strip(),
        "district": req.district.strip(),
        "market": req.market.strip(),
        "commodity": req.commodity.strip(),
        "variety": req.variety.strip() or "Other",
    }])
    pred_log = float(pipe.predict(df_in)[0])
    pred_inr = round(float(np.expm1(np.clip(pred_log, 3.0, 12.0))))
    ref = _mandi_art["commodity_medians"].get(req.commodity.strip())
    return {
        "predictedModalPriceInr": pred_inr,
        "commodityReference": ref,
        "arrivalDate": _mandi_art["arrival_date"],
        "model": "Ridge(log-price) · 2,214 real Agmarknet rows",
        "metrics": load_json("mandi_price_metrics.json"),
        "note": f"Based on uploaded Agmarknet snapshot ({_mandi_art['arrival_date']}). Compare against current MSP and live local mandi rates before selling.",
    }


class SmartFarmSensorRequest(BaseModel):
    region: str = "North India"
    crop_type: str = "Wheat"
    soil_moisture_pct: float = 35.0
    soil_pH: float = 6.8
    temperature_C: float = 24.0
    rainfall_mm: float = 95.0
    humidity_pct: float = 68.0
    sunlight_hours: float = 7.2
    irrigation_type: str = "Drip"
    fertilizer_type: str = "Mixed"
    pesticide_usage_ml: float = 8.0
    total_days: int = 120
    NDVI_index: float = 0.68
    crop_disease_status: str = "Healthy"


@app.post("/predict/disease-risk")
def predict_disease_risk(req: SmartFarmSensorRequest):
    if _disease_risk_art is None:
        raise HTTPException(status_code=503, detail="disease_risk_model.pkl not trained yet.")
    import pandas as pd

    row = pd.DataFrame([{
        "soil_moisture_%": req.soil_moisture_pct,
        "soil_pH": req.soil_pH,
        "temperature_C": req.temperature_C,
        "rainfall_mm": req.rainfall_mm,
        "humidity_%": req.humidity_pct,
        "sunlight_hours": req.sunlight_hours,
        "pesticide_usage_ml": req.pesticide_usage_ml,
        "NDVI_index": req.NDVI_index,
        "region": req.region,
        "crop_type": req.crop_type,
        "irrigation_type": req.irrigation_type,
        "fertilizer_type": req.fertilizer_type,
    }])
    pipe = _disease_risk_art["pipeline"]
    probs = pipe.predict_proba(row)[0]
    classes = list(pipe.classes_)
    top_idx = int(np.argmax(probs))
    return {
        "predictedStatus": classes[top_idx],
        "probabilities": {c: round(float(p), 4) for c, p in zip(classes, probs)},
        "warning": "Experimental 500-row Smart Farming prototype (~26% test acc). Use Leaf Camera CNN (PlantDoc) + field inspection for real diagnosis.",
    }


@app.post("/predict/irrigation-type")
def predict_irrigation_type(req: SmartFarmSensorRequest):
    if _smart_irr_art is None:
        raise HTTPException(status_code=503, detail="smart_irrigation_model.pkl not trained yet.")
    import pandas as pd

    row = pd.DataFrame([{
        "soil_moisture_%": req.soil_moisture_pct,
        "soil_pH": req.soil_pH,
        "temperature_C": req.temperature_C,
        "rainfall_mm": req.rainfall_mm,
        "humidity_%": req.humidity_pct,
        "sunlight_hours": req.sunlight_hours,
        "region": req.region,
        "crop_type": req.crop_type,
    }])
    pipe = _smart_irr_art["pipeline"]
    probs = pipe.predict_proba(row)[0]
    classes = list(pipe.classes_)
    top_idx = int(np.argmax(probs))
    return {
        "recommendedIrrigation": classes[top_idx],
        "probabilities": {c: round(float(p), 4) for c, p in zip(classes, probs)},
        "warning": "Experimental 500-row Smart Farming prototype (~30% test acc vs 25% random). Combine with soil moisture & ET0 weather schedule.",
    }


@app.post("/predict/smart-yield")
def predict_smart_yield(req: SmartFarmSensorRequest):
    if _smart_yield_art is None:
        raise HTTPException(status_code=503, detail="smart_sensor_yield_model.pkl not trained yet.")
    import pandas as pd

    row = pd.DataFrame([{
        "soil_moisture_%": req.soil_moisture_pct,
        "soil_pH": req.soil_pH,
        "temperature_C": req.temperature_C,
        "rainfall_mm": req.rainfall_mm,
        "humidity_%": req.humidity_pct,
        "sunlight_hours": req.sunlight_hours,
        "pesticide_usage_ml": req.pesticide_usage_ml,
        "total_days": req.total_days,
        "NDVI_index": req.NDVI_index,
        "region": req.region,
        "crop_type": req.crop_type,
        "irrigation_type": req.irrigation_type,
        "fertilizer_type": req.fertilizer_type,
        "crop_disease_status": req.crop_disease_status,
    }])
    pred_kg_ha = float(_smart_yield_art["pipeline"].predict(row)[0])
    return {
        "predictedKgPerHa": round(pred_kg_ha, 1),
        "predictedQPerAcre": round(pred_kg_ha * 0.00404686, 2),
        "warning": "Experimental 500-row Smart Farming model had negative R² (-0.038). Use primary /predict/yield (236k India govt rows, R² 0.945) for real estimates.",
    }


@app.post("/predict/crop")
def predict_crop(req: CropRequest):
    if _crop_art is None:
        raise HTTPException(status_code=503, detail="crop_recommender.pkl not trained yet.")
    clf = _crop_art["model"]
    classes = _crop_art["classes"]
    X = np.array([[req.N, req.P, req.K, req.temperature, req.humidity, req.ph, req.rainfall]], dtype=np.float32)
    probs = clf.predict_proba(X)[0]
    top_idx = np.argsort(probs)[::-1][:5]
    return {
        "top_crop": classes[top_idx[0]],
        "predictions": [
            {"label": classes[i], "confidence": round(float(probs[i]), 4)}
            for i in top_idx
        ],
    }


@app.post("/predict/fertilizer")
def predict_fertilizer(req: FertilizerRequest):
    if _fert_art is None:
        raise HTTPException(status_code=503, detail="fertilizer_model.pkl not trained yet.")
    pipe = _fert_art["pipeline"]
    classes = _fert_art["classes"]
    X = np.array([[
        req.temperature,
        req.humidity,
        req.moisture,
        req.nitrogen,
        req.potassium,
        req.phosphorous,
        req.soil_type,
        req.crop_type,
    ]], dtype=object)
    probs = pipe.predict_proba(X)[0]
    top_idx = np.argsort(probs)[::-1][:3]
    return {
        "recommended": classes[top_idx[0]],
        "predictions": [
            {"label": classes[i], "confidence": round(float(probs[i]), 4)}
            for i in top_idx
        ],
    }


@app.post("/predict/yield")
def predict_yield(req: YieldRequest):
    if _yield_art is None:
        raise HTTPException(status_code=503, detail="yield_model.pkl not trained yet.")
    reg = _yield_art["model"]
    enc = _yield_art["encoder"]
    cap = _yield_art["cap_t_per_ha"]
    cat_arr = np.array([[req.state, req.district.upper(), req.season, req.crop]], dtype=object)
    cat_enc = enc.transform(cat_arr).astype(np.float32)
    num_arr = np.array([[float(req.year), float(np.log1p(max(0.1, req.area_ha)))]], dtype=np.float32)
    X = np.hstack([cat_enc, num_arr])
    pred_t_ha = float(np.clip(reg.predict(X)[0], 0.05, cap))
    total_tonnes = round(pred_t_ha * req.area_ha, 2)
    q_per_acre = round(pred_t_ha * 4.04686, 2)  # 1 t/ha = 4.047 q/acre
    return {
        "yield_t_per_ha": round(pred_t_ha, 3),
        "yield_q_per_acre": q_per_acre,
        "total_tonnes": total_tonnes,
        "total_quintals": round(total_tonnes * 10, 1),
    }


@app.post("/predict")
async def predict_disease(file: UploadFile = File(...), crop: str = Form("Unknown")):
    if _disease_model is None:
        raise HTTPException(
            status_code=503,
            detail="PyTorch PlantVillage model not trained yet (Kaggle token required to download images).",
        )
    import torch
    from PIL import Image
    from torchvision import transforms

    tf = transforms.Compose([
        transforms.Resize((160, 160)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    raw = await file.read()
    image = Image.open(io.BytesIO(raw)).convert("RGB")
    tensor = tf(image).unsqueeze(0)
    with torch.no_grad():
        probs = torch.softmax(_disease_model(tensor)[0], dim=0)
        topk = torch.topk(probs, k=min(3, len(_disease_classes)))
    return {
        "crop_hint": crop,
        "predictions": [
            {"label": _disease_classes[idx], "confidence": round(float(prob), 4)}
            for prob, idx in zip(topk.values.tolist(), topk.indices.tolist())
        ],
    }


def _decode_image_cv2(raw: bytes):
    import cv2

    arr = np.frombuffer(raw, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Could not decode image file.")
    # Resize max dimension to 720 for consistent contour thresholds & speed
    h, w = img.shape[:2]
    max_dim = 720
    if max(h, w) > max_dim:
        scale = max_dim / float(max(h, w))
        img = cv2.resize(img, (int(w * scale), int(h * scale)))
    return img


@app.get("/api/bori/status")
def bori_detector_status():
    """Honest status report for Bori (gunny sack) object detection & YOLOv8 training readiness."""
    yolo_path = MODELS_DIR / "bori_yolo.pt"
    dataset_yaml = Path(__file__).parent / "data" / "bori_yolo" / "data.yaml"
    train_script = Path(__file__).parent / "train_bori_yolo.py"
    weights_present = yolo_path.is_file()
    dataset_present = dataset_yaml.is_file()
    return {
        "activeEngine": "yolov8-custom-bori" if weights_present else "opencv-watershed-bbox",
        "yoloWeightsPresent": weights_present,
        "yoloWeightsPath": "backend/ml/models/bori_yolo.pt",
        "yoloDatasetPresent": dataset_present,
        "yoloDatasetYamlExpected": "backend/ml/data/bori_yolo/data.yaml",
        "trainingScript": "backend/ml/train_bori_yolo.py",
        "accuracyNote": (
            "Custom YOLOv8 bori model is loaded. Real-world accuracy depends on training photos, occlusion, and lighting — no vision model guarantees 100% accuracy."
            if weights_present
            else "No labeled bori dataset found on disk yet, so custom YOLOv8 (bori_yolo.pt) is NOT trained yet. Using real OpenCV HSV + Distance-Transform + NMS bounding-box detection as live fallback. Add 80-150 labeled warehouse photos to backend/ml/data/bori_yolo/ and run backend/ml/train_bori_yolo.py to train YOLOv8."
        ),
        "trainCommand": "python backend/ml/train_bori_yolo.py --data backend/ml/data/bori_yolo/data.yaml --epochs 40",
        "trainingScriptExists": train_script.is_file(),
    }


_bori_yolo_model = None
_bori_yolo_mtime = 0.0


def _get_bori_yolo():
    """Loads & caches custom YOLOv8 weights (backend/ml/models/bori_yolo.pt) safely."""
    global _bori_yolo_model, _bori_yolo_mtime
    yolo_path = MODELS_DIR / "bori_yolo.pt"
    if not yolo_path.is_file():
        return None
    mtime = yolo_path.stat().st_mtime
    if _bori_yolo_model is not None and mtime == _bori_yolo_mtime:
        return _bori_yolo_model
    import os
    import tempfile

    cfg_dir = os.path.join(tempfile.gettempdir(), "ultralytics_cfg")
    os.makedirs(cfg_dir, exist_ok=True)
    os.environ.setdefault("YOLO_CONFIG_DIR", cfg_dir)
    from ultralytics import YOLO  # type: ignore

    _bori_yolo_model = YOLO(str(yolo_path))
    _bori_yolo_mtime = mtime
    return _bori_yolo_model


def _verify_real_bori_photo(img, sack_mask) -> dict:
    """
    Strict Non-Bag Rejection Gate so selfies, walls, floors, leaves, sky & screens
    are NEVER falsely counted as bori / gunny sacks.
    """
    import cv2

    h, w = img.shape[:2]
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    ycrcb = cv2.cvtColor(img, cv2.COLOR_BGR2YCrCb)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    mean_luma = float(np.mean(gray))
    blur_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    edges = cv2.Canny(gray, 55, 140)
    edge_pct = float(np.mean(edges > 0) * 100.0)

    # Human face/skin guard (YCrCb + smooth texture — avoids falsely rejecting rough tan jute sacks!)
    skin = cv2.inRange(ycrcb, np.array([0, 133, 77]), np.array([255, 173, 127]))
    skin_pct = float(np.mean(skin > 0) * 100.0)
    skin_edge_pct = float(np.mean(edges[skin > 0] > 0) * 100.0) if np.any(skin > 0) else 0.0
    is_smooth_skin = (skin_pct > 24.0) and (skin_edge_pct < 4.5)

    # Green foliage / leaf guard
    green_pct = float(np.mean((hsv[:, :, 0] >= 35) & (hsv[:, :, 0] <= 88) & (hsv[:, :, 1] >= 48)) * 100.0)

    # Blue sky / screen guard
    blue_pct = float(np.mean((hsv[:, :, 0] >= 92) & (hsv[:, :, 0] <= 135) & (hsv[:, :, 1] >= 55)) * 100.0)

    # Sack color coverage
    sack_pct = float(np.mean(sack_mask > 0) * 100.0)

    reasons = []
    if mean_luma < 26 or mean_luma > 238:
        reasons.append(f"Extreme exposure ({mean_luma:.0f}/255)")
    if blur_var < 16.0:
        reasons.append(f"Too blurry / flat surface (sharpness {blur_var:.1f})")
    if is_smooth_skin:
        reasons.append(f"Smooth skin/person detected ({skin_pct:.0f}%) — point camera at sacks only")
    if green_pct > 24.0:
        reasons.append(f"Crop/foliage detected ({green_pct:.0f}%) — use Disease Camera for leaves")
    if blue_pct > 22.0:
        reasons.append(f"Sky/blue screen detected ({blue_pct:.0f}%)")
    if edge_pct < 1.6:
        reasons.append(f"Blank wall/flat surface (edge texture {edge_pct:.1f}%)")
    if sack_pct < 16.0:
        reasons.append(f"Low gunny/PP sack material coverage ({sack_pct:.0f}%)")

    passed = len(reasons) == 0
    trace = [
        {"step": "Exposure & Light", "ok": 26 <= mean_luma <= 238, "detail": f"{mean_luma:.0f}/255"},
        {"step": "Focus & Sharpness", "ok": blur_var >= 16.0, "detail": f"Laplacian {blur_var:.1f}"},
        {"step": "Non-Bag Guard", "ok": (not is_smooth_skin) and green_pct <= 24.0 and blue_pct <= 22.0, "detail": f"SmoothSkin {'YES' if is_smooth_skin else 'NO'} · Leaf {green_pct:.0f}% · Blue {blue_pct:.0f}%"},
        {"step": "Sack Texture Check", "ok": edge_pct >= 1.6 and sack_pct >= 16.0, "detail": f"Edges {edge_pct:.1f}% · Sack {sack_pct:.0f}%"},
    ]
    return {
        "passed": passed,
        "reason": "; ".join(reasons) if reasons else "Valid stacked/individual woven or jute sacks verified.",
        "skinPct": round(skin_pct, 1),
        "greenPct": round(green_pct, 1),
        "edgePct": round(edge_pct, 1),
        "sackPct": round(sack_pct, 1),
        "trace": trace,
    }


def _verify_real_soil_photo(img) -> dict:
    """
    Strict Soil-Only Verification Gate so faces, walls, leaves, sky, floors & random objects
    are REJECTED instead of returning fake soil types or crop advice.
    """
    import cv2

    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    ycrcb = cv2.cvtColor(img, cv2.COLOR_BGR2YCrCb)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    b_ch, g_ch, r_ch = cv2.split(img)

    mean_luma = float(np.mean(gray))
    blur_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    edges = cv2.Canny(gray, 55, 140)
    edge_pct = float(np.mean(edges > 0) * 100.0)

    skin = cv2.inRange(ycrcb, np.array([0, 133, 77]), np.array([255, 173, 127]))
    skin_pct = float(np.mean(skin > 0) * 100.0)
    skin_edge_pct = float(np.mean(edges[skin > 0] > 0) * 100.0) if np.any(skin > 0) else 0.0
    is_smooth_skin = (skin_pct > 22.0) and (skin_edge_pct < 4.5)
    green_pct = float(np.mean((hsv[:, :, 0] >= 35) & (hsv[:, :, 0] <= 88) & (hsv[:, :, 1] >= 42)) * 100.0)
    blue_pct = float(np.mean((hsv[:, :, 0] >= 92) & (hsv[:, :, 0] <= 135) & (hsv[:, :, 1] >= 45)) * 100.0)
    neon_pct = float(np.mean(hsv[:, :, 1] > 185) * 100.0)

    # Earth-tone pixel check (browns, tans, dark humus, reddish clay/laterite, dry grey-brown loam)
    earth_hue = ((hsv[:, :, 0] >= 4) & (hsv[:, :, 0] <= 34)) | (hsv[:, :, 0] >= 165)
    dark_humus = (hsv[:, :, 2] >= 22) & (hsv[:, :, 2] <= 98) & (hsv[:, :, 1] <= 95)
    natural_sat = hsv[:, :, 1] <= 170
    earth_mask = (earth_hue & natural_sat & (r_ch >= b_ch * 0.95)) | dark_humus
    earth_pct = float(np.mean(earth_mask) * 100.0)

    reasons = []
    if mean_luma < 24 or mean_luma > 230:
        reasons.append(f"Extreme lighting ({mean_luma:.0f}/255)")
    if blur_var < 20.0:
        reasons.append(f"Blurry or overly smooth non-soil surface (sharpness {blur_var:.1f})")
    if is_smooth_skin:
        reasons.append(f"Human skin/face detected ({skin_pct:.0f}%) — upload bare soil only")
    if green_pct > 20.0:
        reasons.append(f"Vegetation/leaves detected ({green_pct:.0f}%) — show bare soil patch")
    if blue_pct > 18.0 or neon_pct > 14.0:
        reasons.append(f"Artificial/sky colors detected (blue {blue_pct:.0f}%, vivid {neon_pct:.0f}%)")
    if edge_pct < 1.8:
        reasons.append(f"Blank wall/flat surface lacks granular soil texture ({edge_pct:.1f}%)")
    if earth_pct < 42.0:
        reasons.append(f"Low earth/soil color match ({earth_pct:.0f}% earthy pixels — need ≥42%)")

    passed = len(reasons) == 0
    trace = [
        {"step": "Light & Exposure", "ok": 24 <= mean_luma <= 230, "detail": f"{mean_luma:.0f}/255"},
        {"step": "Granular Texture", "ok": blur_var >= 20.0 and edge_pct >= 1.8, "detail": f"Sharp {blur_var:.1f} · Edges {edge_pct:.1f}%"},
        {"step": "Non-Soil Rejector", "ok": (not is_smooth_skin) and green_pct <= 20.0 and blue_pct <= 18.0 and neon_pct <= 14.0, "detail": f"Skin {'YES' if is_smooth_skin else 'NO'} · Green {green_pct:.0f}% · Blue {blue_pct:.0f}%"},
        {"step": "Earth-Tone Match", "ok": earth_pct >= 42.0, "detail": f"{earth_pct:.0f}% natural soil pixels"},
        {"step": "Soil → Crop ML Gate", "ok": passed, "detail": "Passed — running ML" if passed else "Blocked (Not soil)"},
    ]
    return {
        "passed": passed,
        "reason": "; ".join(reasons) if reasons else "Bare natural soil texture & earth tones verified.",
        "earthPct": round(earth_pct, 1),
        "edgePct": round(edge_pct, 1),
        "trace": trace,
    }


@app.post("/predict/bori")
async def predict_bori(file: UploadFile = File(...), crop: str = Form("Wheat")):
    """
    Object-detection style bori (gunny/jute sack) detector returning bounding boxes.
    1. If custom trained YOLO weights exist at backend/ml/models/bori_yolo.pt (and ultralytics is installed),
       uses cached real YOLOv8 object detection automatically.
    2. Otherwise runs CLAHE-normalized OpenCV HSV + Distance-Transform Peak + NMS Bounding-Box Detector
       designed to separate stacked/touching sacks into individual boxes.
    """
    import cv2

    raw = await file.read()
    img = _decode_image_cv2(raw)
    h, w = img.shape[:2]
    img_area = float(h * w)

    boxes = []
    engine_name = "opencv-watershed-bbox"

    # Cached real YOLOv8 inference when custom trained weights exist
    try:
        yolo_model = _get_bori_yolo()
        if yolo_model is not None:
            results = yolo_model.predict(img, conf=0.35, verbose=False)
            for res in results:
                for b in res.boxes:
                    x1, y1, x2, y2 = b.xyxy[0].tolist()
                    conf = float(b.conf[0].item())
                    boxes.append({
                        "xPct": round(max(0.0, x1 / w * 100.0), 2),
                        "yPct": round(max(0.0, y1 / h * 100.0), 2),
                        "wPct": round(max(2.0, (x2 - x1) / w * 100.0), 2),
                        "hPct": round(max(2.0, (y2 - y1) / h * 100.0), 2),
                        "confidence": round(conf, 2),
                        "source": "ai",
                    })
            engine_name = "yolov8-custom-bori"
    except Exception as exc:
        print(f"[WARN] YOLO hook failed, falling back to OpenCV: {exc}")

    # CLAHE lighting normalization improves dark godown & sunlit outdoor sack separation
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(8, 8))
    img_norm = cv2.cvtColor(cv2.merge((clahe.apply(l_ch), a_ch, b_ch)), cv2.COLOR_LAB2BGR)

    # Real OpenCV HSV + Edge-Separated Distance Transform Bounding Boxes
    hsv = cv2.cvtColor(img_norm, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(img_norm, cv2.COLOR_BGR2GRAY)

    # Broad sack color mask (jute/tan/brown OR cream/white PP woven sacks)
    lower_jute = np.array([6, 26, 52], dtype=np.uint8)
    upper_jute = np.array([38, 220, 248], dtype=np.uint8)
    mask_jute = cv2.inRange(hsv, lower_jute, upper_jute)

    lower_pp = np.array([0, 0, 155], dtype=np.uint8)
    upper_pp = np.array([180, 48, 248], dtype=np.uint8)
    mask_pp = cv2.inRange(hsv, lower_pp, upper_pp)
    sack_mask = cv2.bitwise_or(mask_jute, mask_pp)

    # STRICT NON-BAG REJECTION GATE (only count real jute/woven sacks!)
    bori_gate = _verify_real_bori_photo(img_norm, sack_mask)
    if not boxes and not bori_gate["passed"]:
        return {
            "engine": engine_name,
            "isBori": False,
            "crop": crop,
            "count": 0,
            "boxes": [],
            "markers": [],
            "analysisTrace": bori_gate["trace"],
            "quality": {"uniformityPct": 0, "darkSpotPct": 0, "goldenGrainPct": 0},
            "note": f"Non-bag rejected: {bori_gate['reason']}",
        }

    if not boxes:
        blur = cv2.GaussianBlur(gray, (5, 5), 0)
        edges = cv2.Canny(blur, 40, 130)
        k_small = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        k_med = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))

        # Carve strong edge boundaries between touching stacked sacks
        edge_wall = cv2.dilate(edges, k_small, iterations=1)
        clean_mask = cv2.bitwise_and(sack_mask, cv2.bitwise_not(edge_wall))
        clean_mask = cv2.morphologyEx(clean_mask, cv2.MORPH_OPEN, k_med, iterations=1)

        # Distance transform separates touching sacks reliably
        dist = cv2.distanceTransform(clean_mask, cv2.DIST_L2, 5)
        max_dist = float(dist.max()) if dist.size else 0.0

        candidates = []
        if max_dist > 8.0:
            _, sure_fg = cv2.threshold(dist, 0.30 * max_dist, 255, 0)
            sure_fg = np.uint8(sure_fg)
            num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(sure_fg)
            for lbl in range(1, num_labels):
                cx, cy = centroids[lbl]
                area = stats[lbl, cv2.CC_STAT_AREA]
                if area < 40:
                    continue
                # Expand core box outward slightly to wrap full sack body
                bw = max(stats[lbl, cv2.CC_STAT_WIDTH] * 1.95, w * 0.09)
                bh = max(stats[lbl, cv2.CC_STAT_HEIGHT] * 1.85, h * 0.08)
                x1 = max(0.0, cx - bw / 2.0)
                y1 = max(0.0, cy - bh / 2.0)
                bw = min(bw, w - x1)
                bh = min(bh, h - y1)
                if (bw * bh) < img_area * 0.004 or (bw * bh) > img_area * 0.38:
                    continue
                conf = round(min(0.94, max(0.58, 0.62 + (float(dist[int(cy), int(cx)]) / max_dist) * 0.30)), 2)
                candidates.append((x1, y1, bw, bh, conf))

        # Fallback contours if scene contrast is low
        if len(candidates) == 0:
            contours, _ = cv2.findContours(clean_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            for cnt in contours:
                area = cv2.contourArea(cnt)
                if img_area * 0.006 <= area <= img_area * 0.30:
                    x, y, bw, bh = cv2.boundingRect(cnt)
                    candidates.append((float(x), float(y), float(bw), float(bh), 0.72))

        # Non-max suppression (IoU) to remove overlapping duplicate boxes
        candidates.sort(key=lambda t: t[4], reverse=True)
        kept = []
        for c in candidates:
            x1, y1, bw, bh, conf = c
            overlaps = False
            for k in kept:
                kx1, ky1, kbw, kbh, _ = k
                ix1 = max(x1, kx1)
                iy1 = max(y1, ky1)
                ix2 = min(x1 + bw, kx1 + kbw)
                iy2 = min(y1 + bh, ky1 + kbh)
                inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
                union = bw * bh + kbw * kbh - inter
                if union > 0 and (inter / union) > 0.38:
                    overlaps = True
                    break
            if not overlaps:
                kept.append(c)

        for x1, y1, bw, bh, conf in kept[:60]:
            boxes.append({
                "xPct": round(x1 / w * 100.0, 2),
                "yPct": round(y1 / h * 100.0, 2),
                "wPct": round(bw / w * 100.0, 2),
                "hPct": round(bh / h * 100.0, 2),
                "confidence": conf,
                "source": "ai",
            })

    luma_std = float(np.std(gray))
    uniformity = int(max(45, min(96, round(100 - luma_std * 0.55))))
    dark_pct = round(float(np.mean(gray < 55) * 100.0), 1)
    golden_pct = round(float(np.mean(mask_jute > 0) * 100.0), 1)

    return {
        "engine": engine_name,
        "isBori": True,
        "crop": crop,
        "count": len(boxes),
        "boxes": boxes,
        "analysisTrace": bori_gate["trace"],
        "markers": [
            {"xPct": round(b["xPct"] + b["wPct"] / 2.0, 1), "yPct": round(b["yPct"] + b["hPct"] / 2.0, 1), "source": b["source"]}
            for b in boxes
        ],
        "quality": {
            "uniformityPct": uniformity,
            "darkSpotPct": dark_pct,
            "goldenGrainPct": golden_pct,
        },
        "note": "Bag-only gate passed! Boxes detected via YOLOv8/OpenCV distance-transform. Click any box to delete or tap to add a missed bori.",
    }


@app.post("/predict/grain-quality")
async def predict_grain_quality(file: UploadFile = File(...), crop: str = Form("Wheat")):
    """Real OpenCV HSV/LAB visual grading for grains & produce."""
    import cv2

    raw = await file.read()
    img = _decode_image_cv2(raw)
    soil_gate = _verify_real_soil_photo(img)
    if not soil_gate["passed"]:
        return {
            "engine": "opencv-soil-gate",
            "isSoil": False,
            "analysisTrace": soil_gate["trace"],
            "surfaceMoistureLabel": "Not a Soil Photo",
            "estimatedMoistureHintPct": 0,
            "brightnessIndex": 0,
            "saturationIndex": 0,
            "whiteCrustPct": 0,
            "salinityCrustAlert": False,
            "organicToneHint": soil_gate["reason"],
            "disclaimer": "Strict Soil-Only Gate blocked this image. Hold camera over bare natural soil in daylight.",
        }
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    # Golden/healthy grain hue mask
    healthy_mask = cv2.inRange(hsv, np.array([12, 35, 75]), np.array([38, 230, 255]))
    healthy_pct = round(float(np.mean(healthy_mask > 0) * 100.0), 1)
    dark_pct = round(float(np.mean(gray < 65) * 100.0), 1)
    white_impurity_pct = round(float(np.mean((hsv[:, :, 1] < 30) & (hsv[:, :, 2] > 210)) * 100.0), 1)
    std_luma = float(np.std(gray))
    uniformity_pct = int(max(38, min(97, round(100 - std_luma * 0.6))))

    if dark_pct > 18 or white_impurity_pct > 15 or uniformity_pct < 55:
        grade, adj_pct = "C", -10
        summary = "High discoloration or impurity contrast detected. Clean/sieve lot and verify moisture before sale."
    elif dark_pct > 10 or white_impurity_pct > 9 or uniformity_pct < 68:
        grade, adj_pct = "B", -3
        summary = "Moderate variation detected. Manual sample grading advised."
    elif dark_pct > 5 or uniformity_pct < 82:
        grade, adj_pct = "A", 2
        summary = "Good visual uniformity and clean surface appearance — fair FPO/mill grade."
    else:
        grade, adj_pct = "A+", 6
        summary = "Premium bright uniform visual texture with minimal speckling or impurities."

    return {
        "engine": "opencv-hsv-grader",
        "crop": crop,
        "grade": grade,
        "priceAdjustmentPct": adj_pct,
        "uniformityPct": uniformity_pct,
        "healthyTonePct": healthy_pct,
        "darkSpotPct": dark_pct,
        "impurityPct": white_impurity_pct,
        "summary": summary,
    }


@app.post("/predict/soil-photo")
async def predict_soil_photo(file: UploadFile = File(...)):
    """Real OpenCV visual soil-surface estimator (moisture/darkness/salinity crust). NOT exact NPK."""
    import cv2

    raw = await file.read()
    img = _decode_image_cv2(raw)
    soil_gate = _verify_real_soil_photo(img)
    if not soil_gate["passed"]:
        return {
            "engine": "opencv-soil-gate",
            "isSoil": False,
            "analysisTrace": soil_gate["trace"],
            "surfaceMoistureLabel": "Not a Soil Photo",
            "estimatedMoistureHintPct": 0,
            "brightnessIndex": 0,
            "saturationIndex": 0,
            "whiteCrustPct": 0,
            "salinityCrustAlert": False,
            "organicToneHint": soil_gate["reason"],
            "disclaimer": "Strict Soil-Only Gate blocked this image. Hold camera over bare natural soil in daylight.",
        }
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    mean_val = float(np.mean(gray))
    mean_sat = float(np.mean(hsv[:, :, 1]))
    white_crust_pct = round(float(np.mean((hsv[:, :, 1] < 38) & (hsv[:, :, 2] > 185)) * 100.0), 1)

    if mean_val < 82:
        moisture_label = "Moist / High Organic Darkness"
        est_moisture_pct = 52
    elif mean_val < 130:
        moisture_label = "Medium / Balanced Surface"
        est_moisture_pct = 38
    else:
        moisture_label = "Dry / Light Surface"
        est_moisture_pct = 24

    salinity_alert = white_crust_pct >= 8.0
    organic_hint = "Likely Higher Organic Matter (darker humus tone)" if mean_val < 92 else "Moderate-to-Low Organic Tone (test OC in lab)"

    # Run newly trained soil_photo_classifier.pkl (7 Indian soil classes + 22 real crop medians)
    soil_ml = None
    try:
        sp_path = MODELS_DIR / "soil_photo_classifier.pkl"
        if sp_path.is_file():
            with sp_path.open("rb") as f:
                art = pickle.load(f)
            lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
            edges = cv2.Canny(gray, 55, 140)
            feat = np.array([[
                float(np.mean(lab[:, :, 0])),
                float(np.mean(lab[:, :, 1])),
                float(np.mean(lab[:, :, 2])),
                float(np.mean(hsv[:, :, 0])),
                float(np.mean(hsv[:, :, 1])),
                float(np.mean(hsv[:, :, 2])),
                float(np.mean(edges > 0)),
                float(np.std(gray)),
            ]], dtype=np.float32)
            probs = art["model"].predict_proba(feat)[0]
            classes = list(art["classes"])
            top_idx = int(np.argmax(probs))
            top_soil = classes[top_idx]
            spec = art["priors"].get(top_soil, {})
            crop_list = list(spec.get("crops", []))
            crop_details = []
            for cn in crop_list:
                med = art["crop_medians"].get(cn.lower()) or art["crop_medians"].get(cn.split()[0].lower())
                crop_details.append({"crop": cn.title(), "profile": med})
            soil_ml = {
                "soilType": top_soil,
                "soilTypeHindi": spec.get("hindi", top_soil),
                "texture": spec.get("npk_hint", {}).get("texture", "Loam"),
                "confidencePct": round(float(probs[top_idx]) * 100.0, 1),
                "npkHint": spec.get("npk_hint", {}),
                "bestCrops": crop_list,
                "cropDetails": crop_details,
                "top3": [
                    {"soilType": classes[int(i)], "confidencePct": round(float(probs[int(i)]) * 100.0, 1)}
                    for i in np.argsort(probs)[::-1][:3]
                ],
                "modelNote": art.get("honest_note", ""),
            }
    except Exception as exc:
        print(f"[WARN] soil_photo_classifier failed: {exc}")

    return {
        "engine": "opencv-soil-surface+rf-soil-crop" if soil_ml else "opencv-soil-surface",
        "isSoil": True,
        "analysisTrace": soil_gate["trace"],
        "surfaceMoistureLabel": moisture_label,
        "estimatedMoistureHintPct": est_moisture_pct,
        "brightnessIndex": round(mean_val, 1),
        "soilType": soil_ml["soilType"] if soil_ml else "Unclassified Soil",
        "soilTypeHindi": soil_ml["soilTypeHindi"] if soil_ml else "",
        "soilConfidencePct": soil_ml["confidencePct"] if soil_ml else 0,
        "bestCrops": soil_ml["bestCrops"] if soil_ml else [],
        "soilClassifier": soil_ml,
        "saturationIndex": round(mean_sat, 1),
        "whiteCrustPct": white_crust_pct,
        "salinityCrustAlert": salinity_alert,
        "organicToneHint": organic_hint,
        "disclaimer": "Visual photo screening ONLY estimates surface moisture, darkness & white salt crust — exact N, P, K and pH MUST come from a Soil Health Card lab test or calibrated sensor.",
    }
