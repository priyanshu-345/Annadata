"""
Part 2 — Feature 6: AI Crop Quality Grading & Smart Buyer Matching Backend
---------------------------------------------------------------------------
Implements the 6-stage smartphone photo grading pipeline + Buyer Ranking Engine
+ Digital Produce Passport (SHA-256 hash & QR payload):
  - Stage 1: Object / Produce Detection (OpenCV contours + crop color mask)
  - Stage 2: Approximate Size Classification (Small / Medium / Large / Extra Large)
  - Stage 3: Colour & Ripeness Uniformity Analysis (HSV/LAB)
  - Stage 4: Visible Defect Screening (dark spots, cuts/bruises, rot ratio)
  - Stage 5: Preliminary Suggested Grade (Grade A / Grade B / Grade C / Processing)
  - Stage 6: Persistent Digital Produce Passport (`quality_batches` SQLite table)

Honest limitation clearly returned: single smartphone photo cannot certify internal
defects, chemical residues, or exact physical dimensions without reference calibration.
"""

from __future__ import annotations

import base64
import hashlib
import json
import secrets
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List

import cv2
import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from backend.module_a_api import DB_PATH

router = APIRouter(prefix="/api/quality-grading", tags=["AI Crop Quality Grading & Buyer Matching (Feature 6)"])

CROP_PROFILES: Dict[str, Dict[str, Any]] = {
    "Tomato": {"hsv": [((0, 75, 55), (14, 255, 255)), ((165, 75, 55), (180, 255, 255))], "baseRateQ": 2100},
    "Potato": {"hsv": [((12, 35, 65), (32, 185, 235))], "baseRateQ": 1550},
    "Onion": {"hsv": [((140, 28, 45), (180, 220, 235)), ((0, 25, 50), (18, 175, 225))], "baseRateQ": 2250},
    "Mango": {"hsv": [((15, 75, 70), (38, 255, 255))], "baseRateQ": 5800},
    "Apple": {"hsv": [((0, 65, 55), (14, 255, 255)), ((162, 65, 55), (180, 255, 255))], "baseRateQ": 7200},
    "Banana": {"hsv": [((20, 80, 85), (36, 255, 255))], "baseRateQ": 2600},
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(str(DB_PATH))
    c.row_factory = sqlite3.Row
    return c


def init_quality_db() -> None:
    c = _conn()
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS quality_batches (
            batch_id TEXT PRIMARY KEY,
            farmer_name TEXT DEFAULT 'Farmer',
            crop TEXT NOT NULL,
            harvest_date TEXT NOT NULL,
            location TEXT DEFAULT '',
            quantity_q REAL DEFAULT 10,
            suggested_grade TEXT NOT NULL,
            size_class TEXT NOT NULL,
            ripeness TEXT NOT NULL,
            colour_uniformity_pct REAL DEFAULT 85,
            defect_pct REAL DEFAULT 5,
            confidence_pct REAL DEFAULT 80,
            object_count INTEGER DEFAULT 1,
            passport_hash TEXT NOT NULL,
            qr_payload TEXT NOT NULL,
            annotated_thumb TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )
        """
    )
    c.commit()
    c.close()


init_quality_db()


def _img_to_b64(img: np.ndarray, quality: int = 80) -> str:
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        return ""
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


_cq_model_cache = {"loaded": False, "bundle": None}


def _get_quality_model():
    if not _cq_model_cache["loaded"]:
        _cq_model_cache["loaded"] = True
        from pathlib import Path
        p = Path(__file__).resolve().parent / "ml" / "models" / "crop_quality_model.pkl"
        if p.is_file():
            try:
                import joblib
                _cq_model_cache["bundle"] = joblib.load(p)
            except Exception:
                _cq_model_cache["bundle"] = None
    return _cq_model_cache["bundle"]


@router.post("/analyze")
async def analyze_produce(
    file: UploadFile = File(...),
    crop: str = Form("Tomato"),
    farmerName: str = Form("Farmer"),
    location: str = Form("Uttar Pradesh"),
    quantityQ: float = Form(25.0),
    harvestDate: str = Form(""),
):
    crop_key = crop if crop in CROP_PROFILES else "Tomato"
    raw = await file.read()
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Invalid image file.")

    h, w = img.shape[:2]
    max_side = 760
    if max(h, w) > max_side:
        scale = max_side / float(max(h, w))
        work = cv2.resize(img, (int(w * scale), int(h * scale)))
    else:
        work = img.copy()
    wh, ww = work.shape[:2]
    img_area = float(wh * ww)

    # Stage 1: Produce Object Detection
    blur = cv2.GaussianBlur(work, (5, 5), 0)
    hsv = cv2.cvtColor(blur, cv2.COLOR_BGR2HSV)
    lab = cv2.cvtColor(blur, cv2.COLOR_BGR2LAB)

    mask = np.zeros((wh, ww), dtype=np.uint8)
    for lo, hi in CROP_PROFILES[crop_key]["hsv"]:
        mask = cv2.bitwise_or(mask, cv2.inRange(hsv, np.array(lo, np.uint8), np.array(hi, np.uint8)))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel, iterations=1)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=2)

    cnts, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    valid_cnts = [ct for ct in cnts if cv2.contourArea(ct) >= max(400.0, img_area * 0.008)]
    if not valid_cnts:
        # Fallback: analyze central region (70% frame) cleanly with lower confidence
        cy1, cy2 = int(wh * 0.15), int(wh * 0.85)
        cx1, cx2 = int(ww * 0.15), int(ww * 0.85)
        roi_mask = np.zeros((wh, ww), dtype=np.uint8)
        roi_mask[cy1:cy2, cx1:cx2] = 255
        boxes = [(cx1, cy1, cx2, cy2)]
        obj_count = 1
        avg_area_ratio = 0.25
        detected_flag = False
    else:
        roi_mask = np.zeros((wh, ww), dtype=np.uint8)
        cv2.drawContours(roi_mask, valid_cnts, -1, 255, -1)
        boxes = [cv2.boundingRect(ct) for ct in valid_cnts[:15]]
        boxes = [(x, y, x + bw, y + bh) for x, y, bw, bh in boxes]
        obj_count = len(valid_cnts)
        avg_area_ratio = float(np.mean([cv2.contourArea(ct) / img_area for ct in valid_cnts]))
        detected_flag = True

    # Stage 2: Approximate Size Classification (visual frame ratio)
    if avg_area_ratio >= 0.24:
        size_class = "Extra Large"
    elif avg_area_ratio >= 0.12:
        size_class = "Large"
    elif avg_area_ratio >= 0.045:
        size_class = "Medium"
    else:
        size_class = "Small"

    # Stage 3: Colour Uniformity & Ripeness
    inside = roi_mask > 0
    if int(np.sum(inside)) < 50:
        inside = np.ones((wh, ww), dtype=bool)
    a_vals = lab[:, :, 1][inside]
    b_vals = lab[:, :, 2][inside]
    v_vals = hsv[:, :, 2][inside]
    s_vals = hsv[:, :, 1][inside]
    colour_std = float(np.std(a_vals) + np.std(b_vals))
    colour_uniformity = round(max(42.0, min(98.0, 100.0 - colour_std * 0.9)), 1)
    sat_mean = float(np.mean(s_vals))
    if sat_mean >= 145:
        ripeness = "Ripe"
    elif sat_mean >= 100:
        ripeness = "Turning / Semi-Ripe"
    else:
        ripeness = "Unripe / Pale"

    # Stage 4: Visible Defect Screening (dark bruised/rot pixels inside produce mask)
    dark_defect = v_vals < 70
    brown_defect = (v_vals < 115) & (hsv[:, :, 0][inside] > 8) & (hsv[:, :, 0][inside] < 24) & (s_vals < 130)
    dark_pct = (float(np.sum(dark_defect)) / max(1.0, float(np.sum(inside)))) * 100.0
    brown_pct = (float(np.sum(brown_defect)) / max(1.0, float(np.sum(inside)))) * 100.0
    defect_pct = round(min(65.0, (float(np.sum(dark_defect | brown_defect)) / max(1.0, float(np.sum(inside)))) * 100.0), 1)

    # Strict Produce Subject Gate + Trained Ensemble Grading
    gray = cv2.cvtColor(work, cv2.COLOR_BGR2GRAY)
    lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    cq_bundle = _get_quality_model()
    ml_grade = None
    ml_conf = 0.0
    fill_ratio = float(np.sum(mask > 0)) / max(1.0, img_area)
    if cq_bundle is not None:
        feat = np.array([[
            sat_mean, float(np.std(s_vals)), float(np.mean(v_vals)),
            float(np.std(a_vals)), float(np.std(b_vals)), colour_uniformity,
            dark_pct, brown_pct, fill_ratio,
        ]], dtype=np.float32)
        probs = cq_bundle["model"].predict_proba(feat)[0]
        bi = int(np.argmax(probs))
        ml_grade = cq_bundle["classes"][bi]
        ml_conf = float(probs[bi]) * 100.0

    is_invalid = (not detected_flag and sat_mean < 52.0) or lap_var < 20.0 or (ml_grade == "Non-Produce / Invalid" and ml_conf >= 55.0)
    if is_invalid:
        return {
            "batchId": f"REJ-{secrets.token_hex(3).upper()}",
            "isProduce": False,
            "crop": crop_key,
            "engine": "crop-quality-ml-subject-gate",
            "stages": {
                "stage1ObjectCount": 0,
                "stage1Detected": False,
                "stage2Size": "—",
                "stage3ColourUniformityPct": 0.0,
                "stage3Ripeness": "Not Produce",
                "stage4VisibleDefectPct": 0.0,
                "stage5SuggestedGrade": "Rejected — Not a Produce Photo",
                "stage5ConfidencePct": round(ml_conf if ml_conf > 0 else 90.0, 1),
            },
            "passportHash": "",
            "qrPayload": "",
            "annotatedPreview": _img_to_b64(work, quality=72),
            "baseRatePerQ": CROP_PROFILES[crop_key]["baseRateQ"],
            "disclaimer": f"Subject Gate rejected this image — no clear {crop_key} produce detected (blurry, blank, or unrelated object). Capture a well-lit close-up of {crop_key}.",
        }

    # Stage 5: Preliminary Suggested Grade (Trained Soft-Voting Ensemble + physical guardrails)
    if ml_grade and ml_grade in ("Grade A", "Grade B", "Grade C", "Processing Grade"):
        grade = ml_grade
    elif defect_pct <= 4.5 and colour_uniformity >= 78 and size_class in ("Medium", "Large", "Extra Large"):
        grade = "Grade A"
    elif defect_pct <= 12.0 and colour_uniformity >= 62:
        grade = "Grade B"
    elif defect_pct <= 24.0:
        grade = "Grade C"
    else:
        grade = "Processing Grade"

    conf = round(max(55.0, min(95.0, ml_conf if ml_grade else ((82.0 if detected_flag else 61.0) + (colour_uniformity - 75.0) * 0.25))), 1)

    # Draw visual annotations
    annotated = work.copy()
    color_bgr = (16, 185, 129) if grade == "Grade A" else ((14, 165, 233) if grade == "Grade B" else (34, 100, 245))
    for i, (x1, y1, x2, y2) in enumerate(boxes, start=1):
        cv2.rectangle(annotated, (x1, y1), (x2, y2), color_bgr, 2)
        cv2.putText(annotated, f"#{i} {grade}", (x1 + 4, max(16, y1 + 18)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color_bgr, 2, cv2.LINE_AA)

    # Stage 6: Digital Produce Passport + SHA-256 Hash + QR Payload
    batch_id = f"QTY-{secrets.token_hex(3).upper()}"
    hdate = harvestDate.strip() or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    now = _now_iso()
    passport_raw = json.dumps({
        "batchId": batch_id, "farmer": farmerName, "crop": crop_key,
        "harvestDate": hdate, "location": location, "qtyQ": quantityQ,
        "grade": grade, "size": size_class, "ripeness": ripeness,
        "defectPct": defect_pct, "createdAt": now,
    }, sort_keys=True)
    passport_hash = hashlib.sha256(passport_raw.encode("utf-8")).hexdigest()
    qr_payload = json.dumps({
        "v": 1, "batch": batch_id, "crop": crop_key, "grade": grade,
        "qtyQ": quantityQ, "farmer": farmerName, "loc": location,
        "hash": passport_hash[:16],
    })

    thumb = _img_to_b64(annotated, quality=76)
    c = _conn()
    c.execute(
        """INSERT INTO quality_batches
           (batch_id, farmer_name, crop, harvest_date, location, quantity_q, suggested_grade, size_class, ripeness, colour_uniformity_pct, defect_pct, confidence_pct, object_count, passport_hash, qr_payload, annotated_thumb, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (batch_id, farmerName.strip(), crop_key, hdate, location.strip(), float(quantityQ), grade, size_class, ripeness, colour_uniformity, defect_pct, conf, obj_count, passport_hash, qr_payload, thumb, now),
    )
    c.commit()
    c.close()

    return {
        "batchId": batch_id,
        "isProduce": True,
        "crop": crop_key,
        "engine": "crop-quality-ensemble-rf-et" if cq_bundle else "opencv-6stage-screening",
        "stages": {
            "stage1ObjectCount": obj_count,
            "stage1Detected": detected_flag,
            "stage2Size": size_class,
            "stage3ColourUniformityPct": colour_uniformity,
            "stage3Ripeness": ripeness,
            "stage4VisibleDefectPct": defect_pct,
            "stage5SuggestedGrade": grade,
            "stage5ConfidencePct": conf,
        },
        "passportHash": passport_hash,
        "qrPayload": qr_payload,
        "annotatedPreview": thumb,
        "baseRatePerQ": CROP_PROFILES[crop_key]["baseRateQ"],
        "disclaimer": "Preliminary visual screening only — single smartphone photo cannot certify internal defects, chemical residues, or exact physical dimensions without calibration.",
    }


class BuyerMatchIn(BaseModel):
    crop: str = "Tomato"
    grade: str = "Grade A"
    quantityQ: float = 50.0
    baseRatePerQ: float = 0.0


@router.post("/match-buyers")
def match_buyers(payload: BuyerMatchIn):
    crop_key = payload.crop if payload.crop in CROP_PROFILES else "Tomato"
    base = payload.baseRatePerQ if payload.baseRatePerQ > 0 else CROP_PROFILES[crop_key]["baseRateQ"]
    qty = max(1.0, payload.quantityQ)
    grade_mult = {"Grade A": 1.08, "Grade B": 1.0, "Grade C": 0.84, "Processing Grade": 0.72}.get(payload.grade, 1.0)

    # Illustrative buyer-category comparison (real buyer quotes come from Live Vendor Connect!)
    candidates = [
        {"name": "Local Vegetable Wholesaler (Buyer A)", "category": "Wholesaler", "distanceKm": 8, "rateQ": round(base * grade_mult * 0.96), "transportInr": 500, "reliability": "Illustrative Benchmark"},
        {"name": "Regional Retail Chain / Hotel (Buyer B)", "category": "Retail & HoReCa", "distanceKm": 42, "rateQ": round(base * grade_mult * 1.06), "transportInr": 2500, "reliability": "Requires Grade A/B"},
        {"name": "FPO / Aggregator Hub (Buyer C)", "category": "FPO / Aggregator", "distanceKm": 16, "rateQ": round(base * grade_mult * 1.01), "transportInr": 1000, "reliability": "Bulk Friendly"},
        {"name": "Food Processing Unit (Buyer D)", "category": "Processor", "distanceKm": 28, "rateQ": round(base * 0.86), "transportInr": 1600, "reliability": "Accepts Grade B/C/Processing"},
        {"name": "Cold Storage Operator (Buyer E)", "category": "Cold Storage", "distanceKm": 22, "rateQ": round(base * grade_mult * 1.03), "transportInr": 1400, "reliability": "Hold & Sell Higher"},
    ]
    ranked = []
    for b in candidates:
        gross = round(b["rateQ"] * qty)
        net = round(gross - b["transportInr"])
        ranked.append({**b, "grossRevenueInr": gross, "netProfitInr": net, "netPerQ": round(net / qty, 1)})
    ranked.sort(key=lambda x: x["netProfitInr"], reverse=True)
    for idx, b in enumerate(ranked, start=1):
        b["rank"] = idx
    return {
        "crop": crop_key,
        "grade": payload.grade,
        "quantityQ": qty,
        "buyers": ranked,
        "bestBuyer": ranked[0],
        "honestNote": "Buyer comparison prices are illustrative reference benchmarks based on grade & transport. Use Live Vendor Connect (/vendors) for real negotiated buyer quotes.",
    }


@router.get("/batches")
def list_quality_batches():
    c = _conn()
    rows = c.execute("SELECT * FROM quality_batches ORDER BY created_at DESC LIMIT 40").fetchall()
    c.close()
    return {"batches": [dict(r) for r in rows]}


@router.delete("/batches/{batch_id}")
def delete_quality_batch(batch_id: str):
    c = _conn()
    c.execute("DELETE FROM quality_batches WHERE batch_id=?", (batch_id,))
    c.commit()
    c.close()
    return {"deleted": True, "batchId": batch_id}
