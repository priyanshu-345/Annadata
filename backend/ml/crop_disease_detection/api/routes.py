"""API Routes: POST /predict, GET /diseases, GET /disease/{disease_name}, GET /health."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from ..ml.disease_kb import list_diseases, lookup_disease
from ..ml.predict import DiseasePredictor
from .schemas import HealthResponse, PredictResponse

router = APIRouter()
_predictor: Optional[DiseasePredictor] = None


def get_predictor() -> DiseasePredictor:
    global _predictor
    if _predictor is None:
        _predictor = DiseasePredictor()
    return _predictor


@router.get("/health", response_model=HealthResponse)
def health():
    pred = get_predictor()
    return HealthResponse(
        status="ok" if pred.loaded else "model_not_loaded",
        model_loaded=pred.loaded,
        model_arch=pred.arch,
        crop=pred.crop,
        classes=pred.classes,
        weight_status=pred.weight_status,
        confidence_threshold=pred.confidence_threshold,
    )


@router.get("/diseases")
def get_all_diseases():
    items = list_diseases()
    return {"count": len(items), "diseases": items}


@router.get("/disease/{disease_name}")
def get_disease_detail(disease_name: str):
    info = lookup_disease(disease_name)
    if not info:
        raise HTTPException(
            status_code=404,
            detail=f"Disease '{disease_name}' not found in verified knowledgebase.",
        )
    return info


@router.post("/predict", response_model=PredictResponse)
async def predict_disease(
    file: UploadFile = File(...),
    crop: Optional[str] = Form(None),
    enforce_leaf_check: bool = Form(True),
):
    pred = get_predictor()
    if not pred.loaded:
        raise HTTPException(
            status_code=503,
            detail="No trained disease checkpoint found. Run `python -m backend.ml.crop_disease_detection.ml.train` first.",
        )
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty image upload.")
    res = pred.predict_bytes(raw, crop_hint=crop, enforce_leaf_check=enforce_leaf_check)
    return PredictResponse(**res)
