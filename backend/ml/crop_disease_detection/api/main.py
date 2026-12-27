"""Standalone FastAPI entry point for Crop Disease Detection service."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routes import router

app = FastAPI(
    title="AgriVale / Annadata — Crop Disease Detection API",
    version="1.0.0",
    description=(
        "Production-structured crop disease classification API with image quality gating, "
        "unsupported-image rejection, confidence thresholding, and verified ICAR/KVK-aligned knowledgebase."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)
