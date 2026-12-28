"""
Anumaan (अनुमान) Unified Portal Backend
---------------------------------------
Integrates all 4 newly added projects in `backend/integrations/`:
  1. `FruitNeRF-main`            -> Hybrid 11-Fruit Auto-Detector (LAB/HSV Watershed + trained
                                    `anumaan_fruit_model.pkl` RF + cached ImageNet-1K `MobileNetV3-Small` CNN).
                                    Counts Apple, Mango, Lemon, Orange, Tomato, Peach, Pear, Plum, Banana, Guava, Pomegranate.
  2. `KhetAI-master`             -> Kisan Mitra AI scheme advisor, query router & SQLite persistent history.
  3. `OpenWorkoutTracker-master` -> Privacy-first local activity computer & PeakFinder telemetry storage.
  4. `PathTrackerApp-main`       -> Live GPS+Step route session lifecycle, WakeLock mobile guidance & history DB.
"""

from __future__ import annotations

import base64
import json
import math
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import joblib
import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from backend.module_a_api import DB_PATH

router = APIRouter(prefix="/api/anumaan", tags=["Anumaan Portal (4 Integrated Projects)"])

ROOT = Path(__file__).resolve().parent.parent
INT_DIR = ROOT / "backend" / "integrations"
FRUITNERF_DIR = INT_DIR / "FruitNeRF-main" / "FruitNeRF-main"
KHETAI_DIR = INT_DIR / "KhetAI-master" / "KhetAI-master"
OWT_DIR = INT_DIR / "OpenWorkoutTracker-master" / "OpenWorkoutTracker-master"
PATHTRACKER_DIR = INT_DIR / "PathTrackerApp-main" / "PathTrackerApp-main"

MODELS_DIR = Path(__file__).resolve().parent / "ml" / "models"
FRUIT_MODEL_PATH = MODELS_DIR / "anumaan_fruit_model.pkl"
FRUIT_METRICS_PATH = MODELS_DIR / "anumaan_fruit_metrics.json"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(str(DB_PATH))
    c.row_factory = sqlite3.Row
    return c


def init_anumaan_db() -> None:
    c = _conn()
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS anumaan_queries (
            id TEXT PRIMARY KEY,
            category TEXT NOT NULL,
            language TEXT DEFAULT 'en',
            question TEXT NOT NULL,
            answer TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS anumaan_sessions (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            activity_type TEXT NOT NULL,
            source_repo TEXT DEFAULT 'PathTrackerApp',
            steps INTEGER DEFAULT 0,
            cadence_spm INTEGER DEFAULT 0,
            distance_m REAL DEFAULT 0,
            duration_sec INTEGER DEFAULT 0,
            avg_speed_kmh REAL DEFAULT 0,
            area_sqm REAL DEFAULT 0,
            bigha REAL DEFAULT 0,
            biswa REAL DEFAULT 0,
            route_json TEXT DEFAULT '[]',
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )
        """
    )
    c.commit()
    c.close()


init_anumaan_db()

# ---------- 1. Hybrid 11-Fruit AI Engine (FruitNeRF-main Upgrade) ----------
FRUIT_SPECS: Dict[str, Dict[str, Any]] = {
    "apple":       {"label": "Apple (सेब)",        "hsv": [((0, 75, 50), (12, 255, 255)), ((165, 75, 50), (180, 255, 255))], "avgG": 165, "rateKg": 95,  "bgr": (38, 46, 220),  "ply": "apple_template.ply"},
    "mango":       {"label": "Mango (आम)",         "hsv": [((14, 70, 60), (35, 255, 255))],                                    "avgG": 260, "rateKg": 75,  "bgr": (24, 178, 245), "ply": None},
    "lemon":       {"label": "Lemon (नींबू)",       "hsv": [((22, 75, 95), (36, 255, 255))],                                    "avgG": 60,  "rateKg": 85,  "bgr": (20, 224, 245), "ply": "lemon_template.ply"},
    "orange":      {"label": "Orange (संतरा)",     "hsv": [((8, 95, 80), (22, 255, 255))],                                     "avgG": 145, "rateKg": 55,  "bgr": (20, 128, 249), "ply": None},
    "tomato":      {"label": "Tomato (टमाटर)",     "hsv": [((0, 95, 55), (10, 255, 255)), ((168, 95, 55), (180, 255, 255))],   "avgG": 95,  "rateKg": 35,  "bgr": (30, 38, 239),  "ply": None},
    "peach":       {"label": "Peach (आड़ू)",        "hsv": [((5, 55, 80), (22, 225, 255))],                                     "avgG": 150, "rateKg": 90,  "bgr": (110, 145, 251),"ply": "peach_template.ply"},
    "pear":        {"label": "Pear (नाशपाती)",     "hsv": [((26, 45, 70), (54, 230, 255))],                                    "avgG": 175, "rateKg": 75,  "bgr": (60, 200, 132), "ply": "pear_template.ply"},
    "plum":        {"label": "Plum (आलूबुखारा)",   "hsv": [((130, 40, 40), (168, 220, 210))],                                  "avgG": 65,  "rateKg": 110, "bgr": (165, 58, 138), "ply": None},
    "banana":      {"label": "Banana (केला)",      "hsv": [((20, 80, 90), (35, 255, 255))],                                    "avgG": 120, "rateKg": 48,  "bgr": (15, 210, 240), "ply": None},
    "guava":       {"label": "Guava (अमरूद)",      "hsv": [((32, 42, 65), (62, 210, 235))],                                    "avgG": 140, "rateKg": 45,  "bgr": (72, 185, 80),  "ply": None},
    "pomegranate": {"label": "Pomegranate (अनार)", "hsv": [((0, 70, 40), (10, 255, 200)), ((162, 60, 40), (180, 255, 210))],   "avgG": 230, "rateKg": 130, "bgr": (55, 30, 185),  "ply": None},
}

# ImageNet-1K fruit class indices present inside cached MobileNetV3-Small weights
IMAGENET_FRUIT_IDX: Dict[int, str] = {
    948: "apple",       # Granny Smith
    950: "orange",
    951: "lemon",
    954: "banana",
    957: "pomegranate",
}

FRUITNERF_REAL_CONFIGS = [
    {"id": "Baum_01_SAM", "gtCount": 179, "eps": 0.02, "clusterMergeDist": 0.04, "minSamples": 100, "outlierRadius": 0.015, "template": "apple_template.ply"},
    {"id": "Baum_02_SAM", "gtCount": 113, "eps": 0.03, "clusterMergeDist": 0.04, "minSamples": 100, "outlierRadius": 0.025, "template": "apple_template.ply"},
]

_rf_bundle: Optional[dict] = None
_cnn_model = None
_cnn_checked = False


def _get_rf_bundle() -> Optional[dict]:
    global _rf_bundle
    if _rf_bundle is None and FRUIT_MODEL_PATH.is_file():
        try:
            _rf_bundle = joblib.load(FRUIT_MODEL_PATH)
        except Exception:
            _rf_bundle = None
    return _rf_bundle


def _get_cnn():
    global _cnn_model, _cnn_checked
    if _cnn_checked:
        return _cnn_model
    _cnn_checked = True
    try:
        import torch
        from torchvision import models

        weights_path = Path.home() / ".cache" / "torch" / "hub" / "checkpoints" / "mobilenet_v3_small-047dcff4.pth"
        if not weights_path.is_file():
            return None
        m = models.mobilenet_v3_small(weights=None)
        sd = torch.load(str(weights_path), map_location="cpu", weights_only=True)
        m.load_state_dict(sd)
        m.eval()
        _cnn_model = m
    except Exception:
        _cnn_model = None
    return _cnn_model


def _classify_fruit_roi(roi_bgr: np.ndarray, mask_roi: np.ndarray, bw: int, bh: int, area: float, perim: float, rf_bundle: Optional[dict], cnn) -> Tuple[str, float, str]:
    """Hybrid classifier combining trained 11-fruit RF (LAB/HSV/Shape) + cached MobileNetV3-Small ImageNet-1K."""
    hsv_roi = cv2.cvtColor(roi_bgr, cv2.COLOR_BGR2HSV)
    lab_roi = cv2.cvtColor(roi_bgr, cv2.COLOR_BGR2LAB)
    valid = mask_roi > 0
    if int(np.sum(valid)) < 25:
        valid = np.ones((roi_bgr.shape[0], roi_bgr.shape[1]), dtype=bool)

    h_med = float(np.median(hsv_roi[:, :, 0][valid]))
    s_med = float(np.median(hsv_roi[:, :, 1][valid]))
    v_med = float(np.median(hsv_roi[:, :, 2][valid]))
    a_med = float(np.median(lab_roi[:, :, 1][valid]))
    b_med = float(np.median(lab_roi[:, :, 2][valid]))
    asp = float(max(bw, bh)) / max(1.0, float(min(bw, bh)))
    sol = float(area) / max(1.0, float(bw * bh))
    circ = min(1.0, (4.0 * math.pi * area) / max(1e-6, perim * perim))

    scores: Dict[str, float] = {k: 0.0 for k in FRUIT_SPECS}
    engine_used = "rf-11fruit"

    # 1. Trained 11-fruit RandomForest probabilities
    if rf_bundle is not None:
        rad = (h_med % 180.0) * (2.0 * math.pi / 180.0)
        feat = np.asarray([[
            math.sin(rad), math.cos(rad),
            s_med / 255.0, v_med / 255.0,
            (a_med - 128.0) / 128.0, (b_med - 128.0) / 128.0,
            min(4.0, max(0.5, asp)), min(1.0, max(0.0, sol)), circ,
        ]], dtype=np.float32)
        probs = rf_bundle["model"].predict_proba(feat)[0]
        for cls_name, pr in zip(rf_bundle["classes"], probs):
            if cls_name in scores:
                scores[cls_name] += float(pr) * 0.65

    # 2. Cached MobileNetV3-Small ImageNet-1K boost on supported fruit neurons
    if cnn is not None and min(roi_bgr.shape[:2]) >= 28:
        try:
            import torch

            rgb = cv2.cvtColor(cv2.resize(roi_bgr, (224, 224)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
            mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
            std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
            tensor = torch.from_numpy(((rgb - mean) / std).transpose(2, 0, 1)).unsqueeze(0)
            with torch.no_grad():
                logits = cnn(tensor)
                p_all = torch.softmax(logits, dim=1)[0]
            for idx_in, f_name in IMAGENET_FRUIT_IDX.items():
                p_val = float(p_all[idx_in].item())
                if p_val > 0.015:
                    scores[f_name] += min(0.65, p_val * 1.4)
                    engine_used = "mobilenetv3+rf-hybrid"
        except Exception:
            pass

    best_fruit = max(scores.items(), key=lambda kv: kv[1])
    return best_fruit[0], round(min(0.97, max(0.35, best_fruit[1])), 3), engine_used


def _img_to_data_url(img: np.ndarray, quality: int = 84) -> str:
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        raise HTTPException(status_code=500, detail="Failed to encode image.")
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def _nms_boxes(boxes: List[Tuple[int, int, int, int, float]], iou_thr: float = 0.28) -> List[Tuple[int, int, int, int, float]]:
    if not boxes:
        return []
    boxes = sorted(boxes, key=lambda b: b[4], reverse=True)
    kept: List[Tuple[int, int, int, int, float]] = []
    for cx1, cy1, cx2, cy2, sc in boxes:
        ok = True
        for kx1, ky1, kx2, ky2, _ in kept:
            ix1, iy1 = max(cx1, kx1), max(cy1, ky1)
            ix2, iy2 = min(cx2, kx2), min(cy2, ky2)
            inter = max(0, ix2 - ix1) * max(0, iy2 - iy1)
            ua = max(1, (cx2 - cx1) * (cy2 - cy1) + (kx2 - kx1) * (ky2 - ky1) - inter)
            if inter / ua >= iou_thr:
                ok = False
                break
        if ok:
            kept.append((cx1, cy1, cx2, cy2, sc))
    return kept


def _fruit_templates_inventory() -> List[Dict[str, Any]]:
    cluster_dir = FRUITNERF_DIR / "clustering"
    out = []
    for name in ("apple_template.ply", "lemon_template.ply", "peach_template.ply", "pear_template.ply"):
        p = cluster_dir / name
        sz = p.stat().st_size if p.is_file() else 0
        out.append({"name": name, "present": p.is_file(), "sizeBytes": sz, "isLfsPointer": 0 < sz < 512})
    return out


@router.get("/status")
def anumaan_status():
    c = _conn()
    q_cnt = c.execute("SELECT COUNT(*) FROM anumaan_queries").fetchone()[0]
    s_cnt = c.execute("SELECT COUNT(*) FROM anumaan_sessions").fetchone()[0]
    c.close()
    return {
        "portal": "Anumaan (अनुमान)",
        "integrations": {
            "FruitNeRF": {
                "present": FRUITNERF_DIR.is_dir(),
                "rfModelLoaded": FRUIT_MODEL_PATH.is_file(),
                "cnnWeightsCached": (Path.home() / ".cache" / "torch" / "hub" / "checkpoints" / "mobilenet_v3_small-047dcff4.pth").is_file(),
                "classesCount": len(FRUIT_SPECS),
            },
            "KhetAI": {"present": KHETAI_DIR.is_dir(), "savedQueries": q_cnt},
            "OpenWorkoutTracker": {"present": OWT_DIR.is_dir(), "savedSessions": s_cnt},
            "PathTrackerApp": {"present": PATHTRACKER_DIR.is_dir(), "savedSessions": s_cnt},
        },
    }


@router.get("/fruitnerf/status")
def fruitnerf_status():
    metrics = None
    if FRUIT_METRICS_PATH.is_file():
        try:
            metrics = json.loads(FRUIT_METRICS_PATH.read_text(encoding="utf-8"))
        except Exception:
            metrics = None
    return {
        "repoPresent": FRUITNERF_DIR.is_dir(),
        "rfModelLoaded": FRUIT_MODEL_PATH.is_file(),
        "cnnWeightsCached": (Path.home() / ".cache" / "torch" / "hub" / "checkpoints" / "mobilenet_v3_small-047dcff4.pth").is_file(),
        "metrics": metrics,
        "templates": _fruit_templates_inventory(),
        "realBenchmarks": FRUITNERF_REAL_CONFIGS,
        "supportedFruits": {
            "auto": {"label": "ALL Fruits (Auto Detect & Classify)", "avgG": 150, "rateKg": 80, "ply": None},
            **{k: {"label": v["label"], "avgG": v["avgG"], "rateKg": v["rateKg"], "ply": v["ply"]} for k, v in FRUIT_SPECS.items()},
        },
        "honestNote": "Note: FruitNeRF-main `.ply` files are Git LFS pointers (~130 bytes) and CUDA Nerfstudio is unavailable locally. Live counting runs a Hybrid Two-Stage Engine: LAB/HSV Bilateral Watershed + trained `anumaan_fruit_model.pkl` (11 fruits, calibrated on parametric priors) + cached pretrained `MobileNetV3-Small` ImageNet-1K CNN. Use tap-to-add/remove boxes to verify exact orchard counts!",
    }


@router.post("/fruitnerf/count")
async def fruitnerf_count(
    file: UploadFile = File(...),
    fruitType: str = Form("auto"),
    sensitivity: float = Form(0.55),
    avgWeightG: float = Form(0),
    ratePerKg: float = Form(0),
):
    key = fruitType.lower().strip()
    is_auto = key == "auto" or key not in FRUIT_SPECS
    raw = await file.read()
    arr = np.frombuffer(raw, dtype=np.uint8)
    img_bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img_bgr is None:
        raise HTTPException(status_code=400, detail="Invalid image file.")

    h, w = img_bgr.shape[:2]
    max_side = 900
    if max(h, w) > max_side:
        scale = max_side / float(max(h, w))
        work = cv2.resize(img_bgr, (int(w * scale), int(h * scale)))
    else:
        work = img_bgr.copy()
    wh, ww = work.shape[:2]
    img_area = float(wh * ww)

    smooth = cv2.bilateralFilter(work, 7, 45, 45)
    hsv = cv2.cvtColor(smooth, cv2.COLOR_BGR2HSV)

    if is_auto:
        # Multi-fruit saliency mask: isolate ripe/bright orchard fruits while rejecting green foliage canopy!
        mask = np.zeros((wh, ww), dtype=np.uint8)
        for fk, sp in FRUIT_SPECS.items():
            if fk in ("guava", "pear"):
                continue  # Exclude dull canopy-overlapping greens from auto-mode mask (available in targeted mode)
            for lo, hi in sp["hsv"]:
                mask = cv2.bitwise_or(mask, cv2.inRange(hsv, np.array(lo, dtype=np.uint8), np.array(hi, dtype=np.uint8)))
        lab = cv2.cvtColor(smooth, cv2.COLOR_BGR2LAB)
        # Reject green foliage (low LAB A + low L/B): keeps red/orange/yellow/purple fruits crisp
        ripe_boost = (
            (hsv[:, :, 1] >= 100)
            & (hsv[:, :, 2] >= 75)
            & ((lab[:, :, 1] >= 126) | ((lab[:, :, 2] >= 168) & (lab[:, :, 0] >= 125)))
        ).astype(np.uint8) * 255
        mask = cv2.bitwise_and(mask, ripe_boost)
    else:
        spec = FRUIT_SPECS[key]
        mask = np.zeros((wh, ww), dtype=np.uint8)
        for lo, hi in spec["hsv"]:
            mask = cv2.bitwise_or(mask, cv2.inRange(hsv, np.array(lo, dtype=np.uint8), np.array(hi, dtype=np.uint8)))

    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, k, iterations=1)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, k, iterations=2)

    # Distance transform + watershed splits touching/clustered fruits
    dist = cv2.distanceTransform(mask, cv2.DIST_L2, 5)
    dmax = float(dist.max()) if dist.size else 0.0
    candidates: List[Tuple[int, int, int, int, float, float, float]] = []
    if dmax > 3.5:
        pfrac = max(0.20, min(0.55, 0.43 - (sensitivity - 0.5) * 0.35))
        _, sure_fg = cv2.threshold(dist, pfrac * dmax, 255, 0)
        sure_fg = np.uint8(sure_fg)
        sure_bg = cv2.dilate(mask, k, iterations=2)
        unknown = cv2.subtract(sure_bg, sure_fg)
        n_lbl, markers = cv2.connectedComponents(sure_fg)
        markers = markers + 1
        markers[unknown == 255] = 0
        ws_in = smooth.copy()
        cv2.watershed(ws_in, markers)
        min_area = max(120.0, img_area * 0.00065)
        max_area = img_area * 0.24
        for lbl in range(2, n_lbl + 1):
            reg = (markers == lbl).astype(np.uint8) * 255
            cnts, _ = cv2.findContours(reg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            if not cnts:
                continue
            cnt = max(cnts, key=cv2.contourArea)
            area = cv2.contourArea(cnt)
            if area < min_area or area > max_area:
                continue
            x, y, bw, bh = cv2.boundingRect(cnt)
            aspect = max(bw, bh) / max(1.0, float(min(bw, bh)))
            if aspect > 3.4:
                continue
            sol = float(area) / max(1.0, float(bw * bh))
            if sol < 0.38:
                continue
            perim = cv2.arcLength(cnt, True)
            candidates.append((x, y, x + bw, y + bh, round(min(0.95, 0.45 + sol * 0.45), 3), area, perim))

    kept_tuples = _nms_boxes([(c[0], c[1], c[2], c[3], c[4]) for c in candidates], iou_thr=0.28)[:200]
    cand_map = {(c[0], c[1], c[2], c[3]): (c[5], c[6]) for c in candidates}

    rf_bundle = _get_rf_bundle()
    cnn = _get_cnn()

    annotated = work.copy()
    counts_by_fruit: Dict[str, int] = {}
    boxes_out: List[dict] = []
    total_kg = 0.0
    total_val = 0.0
    engines_seen = set()

    for idx, (x1, y1, x2, y2, det_sc) in enumerate(kept_tuples, start=1):
        area, perim = cand_map.get((x1, y1, x2, y2), (float((x2 - x1) * (y2 - y1)), float(2 * ((x2 - x1) + (y2 - y1)))))
        pad = 4
        rx1, ry1 = max(0, x1 - pad), max(0, y1 - pad)
        rx2, ry2 = min(ww, x2 + pad), min(wh, y2 + pad)
        if is_auto:
            f_cls, f_conf, eng = _classify_fruit_roi(work[ry1:ry2, rx1:rx2], mask[ry1:ry2, rx1:rx2], x2 - x1, y2 - y1, area, perim, rf_bundle, cnn)
            engines_seen.add(eng)
        else:
            f_cls, f_conf = key, det_sc
            engines_seen.add("targeted-hsv+watershed")

        sp = FRUIT_SPECS[f_cls]
        counts_by_fruit[f_cls] = counts_by_fruit.get(f_cls, 0) + 1
        wt_g = avgWeightG if avgWeightG > 0 else sp["avgG"]
        rate = ratePerKg if ratePerKg > 0 else sp["rateKg"]
        total_kg += wt_g / 1000.0
        total_val += (wt_g / 1000.0) * rate

        cv2.rectangle(annotated, (x1, y1), (x2, y2), sp["bgr"], 2)
        tag = f"#{idx} {f_cls.title()}"
        cv2.rectangle(annotated, (x1, max(0, y1 - 18)), (min(ww - 1, x1 + len(tag) * 7 + 8), y1), (10, 47, 31), -1)
        cv2.putText(annotated, tag, (x1 + 3, max(12, y1 - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (253, 224, 71), 1, cv2.LINE_AA)
        boxes_out.append({
            "id": idx,
            "fruit": f_cls,
            "confidence": f_conf,
            "nx1": round(x1 / ww, 4),
            "ny1": round(y1 / wh, 4),
            "nx2": round(x2 / ww, 4),
            "ny2": round(y2 / wh, 4),
        })

    mask_vis = cv2.cvtColor(mask, cv2.COLOR_GRAY2BGR)
    mask_vis[mask > 0] = (52, 211, 153)

    return {
        "fruitType": key,
        "fruitLabel": "ALL Fruits (Auto Hybrid)" if is_auto else FRUIT_SPECS[key]["label"],
        "engineUsed": ", ".join(sorted(engines_seen)) if engines_seen else "watershed",
        "fruitCount": len(kept_tuples),
        "countsByFruit": counts_by_fruit,
        "totalWeightKg": round(total_kg, 2),
        "estValueInr": round(total_val),
        "boxes": boxes_out,
        "maskPreview": _img_to_data_url(mask_vis, quality=76),
        "annotatedPreview": _img_to_data_url(annotated, quality=85),
    }


class SaveFruitLabelsIn(BaseModel):
    labelName: str = "orchard_batch"
    yoloLines: str
    verifiedCount: int


@router.post("/fruitnerf/save-labels")
def save_fruit_labels(payload: SaveFruitLabelsIn):
    out_dir = ROOT / "backend" / "datasets" / "fruit_verified_labels"
    out_dir.mkdir(parents=True, exist_ok=True)
    safe = "".join(ch if ch.isalnum() or ch in ("_", "-") else "_" for ch in payload.labelName)[:40] or "orchard_batch"
    fp = out_dir / f"{safe}.txt"
    fp.write_text(payload.yoloLines.strip() + "\n", encoding="utf-8")
    return {"saved": True, "file": str(fp.relative_to(ROOT)), "datasetTotalFiles": len(list(out_dir.glob("*.txt")))}


# ---------- 2. KhetAI-master Integration ----------
GOV_SCHEMES = [
    {"id": "pmkisan", "name": "PM-KISAN Samman Nidhi", "category": "Income Support", "benefit": "₹6,000 / year (3 installments of ₹2,000 DBT)", "eligibility": "Landholding farmer families with valid Aadhaar & e-KYC.", "url": "https://pmkisan.gov.in/"},
    {"id": "pmfby", "name": "PM Fasal Bima Yojana (PMFBY)", "category": "Crop Insurance", "benefit": "Kharif 2%, Rabi 1.5%, Horticulture 5% max farmer premium.", "eligibility": "Notified crops for both loanee & non-loanee farmers.", "url": "https://pmfby.gov.in/"},
    {"id": "kcc", "name": "Kisan Credit Card (KCC)", "category": "Low-Interest Credit", "benefit": "Crop loan at ~7% (4% effective on timely repayment).", "eligibility": "Owner cultivators, tenant farmers & sharecroppers.", "url": "https://www.myscheme.gov.in/schemes/kcc"},
    {"id": "pmksy", "name": "PMKSY — Per Drop More Crop (Drip)", "category": "Irrigation", "benefit": "45–55% subsidy on drip & sprinkler irrigation kits.", "eligibility": "Small/marginal & general farmers via state portal.", "url": "https://pmksy.gov.in/"},
    {"id": "shc", "name": "Soil Health Card (SHC)", "category": "Soil Testing", "benefit": "Free lab NPK, pH, EC & micronutrient soil report.", "eligibility": "All Indian farmers every 2–3 years.", "url": "https://soilhealth.dac.gov.in/"},
    {"id": "smam", "name": "SMAM — Agri Machinery Subsidy", "category": "Machinery", "benefit": "40–50% subsidy on tractors, seed drills, sprayers & CHCs.", "eligibility": "Individual farmers, FPOs & Custom Hiring Centres.", "url": "https://agrimachinery.nic.in/"},
    {"id": "enam", "name": "e-NAM National Mandi", "category": "Market Access", "benefit": "Direct online bidding across 1,500+ integrated mandis.", "eligibility": "Registered farmer with bank account & Aadhaar.", "url": "https://enam.gov.in/"},
    {"id": "pkvy", "name": "Paramparagat Krishi Vikas (PKVY)", "category": "Organic Farming", "benefit": "Cluster support for organic certification & inputs.", "eligibility": "Farmer groups forming organic clusters.", "url": "https://pgsindia-ncof.gov.in/"},
]


@router.get("/khetai/schemes")
def khetai_schemes(q: Optional[str] = None):
    if q and q.strip():
        ql = q.strip().lower()
        hits = [s for s in GOV_SCHEMES if ql in s["name"].lower() or ql in s["category"].lower() or ql in s["benefit"].lower()]
        return {"schemes": hits, "count": len(hits)}
    return {"schemes": GOV_SCHEMES, "count": len(GOV_SCHEMES)}


class KhetAiAskIn(BaseModel):
    question: str
    category: str = "general"
    language: str = "en"


def _answer_khetai_query(q: str, category: str) -> str:
    ql = q.lower()
    if any(k in ql for k in ("pm-kisan", "pmkisan", "6000", "scheme", "yojana", "subsidy", "kcc", "loan", "insurance", "pmfby", "drip")):
        matched = [s for s in GOV_SCHEMES if any(w in s["name"].lower() or w in s["category"].lower() for w in ql.split() if len(w) > 2)]
        picks = matched[:3] if matched else GOV_SCHEMES[:3]
        return "Relevant Government Schemes (from KhetAI advisor):\n" + "\n".join(f"• {s['name']}: {s['benefit']} → {s['url']}" for s in picks)
    if any(k in ql for k in ("mandi", "price", "rate", "bhav", "msp", "wheat", "paddy", "mustard", "potato")):
        return "GoI MSP Reference (₹/q): Wheat ₹2,425 | Paddy ₹2,300 | Mustard ₹5,950 | Maize ₹2,225 | Soybean ₹4,892. Open /mandi for live Google News RSS search & net profit optimization."
    if any(k in ql for k in ("disease", "rog", "blight", "rust", "leaf", "yellow", "spot", "pest", "keeda")):
        return "Open Crop Doctor (/crop-doctor) for live leaf scanning: Rice uses 92.5% CV MobileNetV3, and other crops use PlantVillage 39 TFLite."
    if any(k in ql for k in ("soil", "mitti", "npk", "urea", "dap", "ph", "fertilizer", "khad")):
        return "Open Soil Intelligence (/soil) for NPK/pH scoring, AgroLens Sentinel-2 indices & 99.55% CV Crop_recommendation engine."
    return f"KhetAI logged your {category} query. Explore Tab 1 (11-Fruit Hybrid Counter), /crop-doctor, /soil, or /mandi."


@router.post("/khetai/ask")
async def khetai_ask(payload: KhetAiAskIn):
    if not payload.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")
    qid = f"KHET-{secrets.token_hex(3).upper()}"
    from backend.module_gemini_assistant import AssistantAskRequest, ask_gemini_fast

    ai_res = await ask_gemini_fast(
        AssistantAskRequest(question=payload.question.strip(), language=payload.language, crop=payload.category),
        max_output_tokens=280,
    )
    ans = ai_res["answer"] if ai_res.get("engine") != "multilingual-local-kb" else _answer_khetai_query(payload.question, payload.category)
    now = _now_iso()
    c = _conn()
    c.execute(
        "INSERT INTO anumaan_queries (id, category, language, question, answer, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (qid, payload.category, payload.language, payload.question.strip(), ans, now),
    )
    c.commit()
    c.close()
    return {"id": qid, "category": payload.category, "question": payload.question.strip(), "answer": ans, "engine": ai_res.get("engine"), "createdAt": now}


@router.get("/khetai/history")
def khetai_history():
    c = _conn()
    rows = c.execute("SELECT * FROM anumaan_queries ORDER BY created_at DESC LIMIT 50").fetchall()
    c.close()
    return {"queries": [{"id": r["id"], "category": r["category"], "language": r["language"], "question": r["question"], "answer": r["answer"], "createdAt": r["created_at"]} for r in rows]}


@router.delete("/khetai/history/{qid}")
def khetai_delete(qid: str):
    c = _conn()
    c.execute("DELETE FROM anumaan_queries WHERE id=?", (qid,))
    c.commit()
    c.close()
    return {"deleted": True, "id": qid}


# ---------- 3 & 4. OpenWorkoutTracker + PathTrackerApp Session DB ----------
class SessionSaveIn(BaseModel):
    title: str
    activityType: str = "Boundary Walk"
    sourceRepo: str = "PathTrackerApp"
    steps: int = 0
    cadenceSpm: int = 0
    distanceM: float = 0.0
    durationSec: int = 0
    avgSpeedKmh: float = 0.0
    areaSqM: float = 0.0
    bigha: float = 0.0
    biswa: float = 0.0
    routePoints: List[Dict[str, Any]] = []
    notes: str = ""


@router.get("/sessions")
def list_sessions():
    c = _conn()
    rows = c.execute("SELECT * FROM anumaan_sessions ORDER BY created_at DESC LIMIT 100").fetchall()
    c.close()
    return {
        "sessions": [
            {
                "id": r["id"], "title": r["title"], "activityType": r["activity_type"],
                "sourceRepo": r["source_repo"], "steps": r["steps"], "cadenceSpm": r["cadence_spm"],
                "distanceM": r["distance_m"], "durationSec": r["duration_sec"], "avgSpeedKmh": r["avg_speed_kmh"],
                "areaSqM": r["area_sqm"], "bigha": r["bigha"], "biswa": r["biswa"],
                "routePoints": json.loads(r["route_json"] or "[]"), "notes": r["notes"], "createdAt": r["created_at"],
            }
            for r in rows
        ]
    }


@router.post("/sessions")
def save_session(payload: SessionSaveIn):
    if not payload.title.strip():
        raise HTTPException(status_code=400, detail="Session title is required.")
    sid = f"ANM-{secrets.token_hex(3).upper()}"
    now = _now_iso()
    c = _conn()
    c.execute(
        """
        INSERT INTO anumaan_sessions (
            id, title, activity_type, source_repo, steps, cadence_spm, distance_m,
            duration_sec, avg_speed_kmh, area_sqm, bigha, biswa, route_json, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            sid, payload.title.strip(), payload.activityType, payload.sourceRepo,
            int(payload.steps), int(payload.cadenceSpm), float(payload.distanceM),
            int(payload.durationSec), float(payload.avgSpeedKmh), float(payload.areaSqM),
            float(payload.bigha), float(payload.biswa), json.dumps(payload.routePoints),
            payload.notes.strip(), now,
        ),
    )
    c.commit()
    c.close()
    return {"id": sid, "saved": True, "createdAt": now}


@router.delete("/sessions/{sid}")
def delete_session(sid: str):
    c = _conn()
    c.execute("DELETE FROM anumaan_sessions WHERE id=?", (sid,))
    c.commit()
    c.close()
    return {"deleted": True, "id": sid}


# ---------- 3 & 4. NEWLY INTEGRATED PROJECTS (AS-IS inside backend/integrations/) ----------
FCC_DIR = INT_DIR / "Farmer-Call-Center-master" / "Farmer-Call-Center-master"
FVA_DIR = INT_DIR / "Farming-Voice-Assistant-main" / "Farming-Voice-Assistant-main"


def _init_fcc_table() -> None:
    c = _conn()
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS fcc_call_logs (
            id TEXT PRIMARY KEY,
            channel TEXT NOT NULL,
            language TEXT DEFAULT 'hi',
            farmer_phone TEXT DEFAULT '',
            topic TEXT NOT NULL,
            message TEXT NOT NULL,
            reply TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    c.commit()
    c.close()


_init_fcc_table()


class FccLogIn(BaseModel):
    channel: str = "Voice Call"
    language: str = "hi"
    farmerPhone: str = ""
    topic: str = "Crop Advisory"
    message: str


@router.get("/new-projects/status")
def new_projects_status():
    return {
        "farmerCallCenter": {
            "present": FCC_DIR.is_dir(),
            "path": "backend/integrations/Farmer-Call-Center-master",
            "modules": ["crop", "disease", "fertilizer", "sms", "voice"],
            "pdfGuidePresent": (FCC_DIR / "UIA- Krashak.AI.pdf").is_file(),
        },
        "farmingVoiceAssistant": {
            "present": FVA_DIR.is_dir(),
            "path": "backend/integrations/Farming-Voice-Assistant-main",
            "frontendEmbedded": "/integrations/farming-voice-assistant.html",
            "originalServer": "backend/integrations/Farming-Voice-Assistant-main/Farming-Voice-Assistant-main/backend/server.js",
        },
    }


@router.get("/fcc/logs")
def fcc_list_logs():
    c = _conn()
    rows = c.execute("SELECT * FROM fcc_call_logs ORDER BY created_at DESC LIMIT 50").fetchall()
    c.close()
    return {
        "logs": [
            {
                "id": r["id"],
                "channel": r["channel"],
                "language": r["language"],
                "farmerPhone": r["farmer_phone"],
                "topic": r["topic"],
                "message": r["message"],
                "reply": r["reply"],
                "createdAt": r["created_at"],
            }
            for r in rows
        ]
    }


@router.post("/fcc/logs")
async def fcc_log_call(payload: FccLogIn):
    if not payload.message.strip():
        raise HTTPException(status_code=400, detail="Message is required.")
    from backend.module_gemini_assistant import AssistantAskRequest, ask_gemini_fast

    auto = await ask_gemini_fast(
        AssistantAskRequest(question=payload.message, language=payload.language, crop=payload.topic),
        max_output_tokens=260,
    )
    lid = f"FCC-{secrets.token_hex(3).upper()}"
    now = _now_iso()
    c = _conn()
    c.execute(
        "INSERT INTO fcc_call_logs (id, channel, language, farmer_phone, topic, message, reply, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (lid, payload.channel, payload.language, payload.farmerPhone.strip(), payload.topic, payload.message.strip(), auto["answer"], now),
    )
    c.commit()
    c.close()
    return {"id": lid, "reply": auto["answer"], "engine": auto.get("engine"), "createdAt": now}


@router.delete("/fcc/logs/{lid}")
def fcc_delete_log(lid: str):
    c = _conn()
    c.execute("DELETE FROM fcc_call_logs WHERE id=?", (lid,))
    c.commit()
    c.close()
    return {"deleted": True, "id": lid}

