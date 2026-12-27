"""Pydantic response schemas for Crop Disease Detection API."""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel


class TopPrediction(BaseModel):
    label: str
    confidence: float


class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    model_arch: str = ""
    crop: str = ""
    classes: List[str] = []
    weight_status: str = ""
    confidence_threshold: float = 0.6


class PredictResponse(BaseModel):
    status: str
    rejected: bool
    crop: str
    disease_name: str
    health_status: str
    confidence: float
    confidence_pct: Optional[float] = None
    margin: Optional[float] = None
    top_3: List[TopPrediction] = []
    uncertain: Optional[bool] = None
    warning: Optional[str] = None
    model_arch: Optional[str] = None
    weight_status: Optional[str] = None
    quality_check: Optional[Dict[str, Any]] = None
    severity_note: str
    disease_info: Optional[Dict[str, Any]] = None
