"""Independent pytest suite covering preprocessing, zero-leakage split, KB, predictor & API."""

from __future__ import annotations

import io
from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image

from backend.ml.crop_disease_detection.api.main import app
from backend.ml.crop_disease_detection.ml.disease_kb import list_diseases, lookup_disease
from backend.ml.crop_disease_detection.ml.preprocessing import (
    compute_class_weights,
    create_stratified_split,
    inspect_and_clean_dataset,
    preprocess_image_rgb,
)


def _png_bytes(rgb_tuple=(255, 255, 255), size=(224, 224)) -> bytes:
    img = Image.new("RGB", size, rgb_tuple)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_preprocess_image_rgb_shape_and_range():
    arr = preprocess_image_rgb(_png_bytes((30, 160, 40), size=(320, 180)), img_size=224, normalize_0_1=True)
    assert arr.shape == (224, 224, 3)
    assert 0.0 <= float(arr.min()) <= float(arr.max()) <= 1.0


def test_class_weights_balanced():
    w = compute_class_weights([0, 0, 0, 1], num_classes=2)
    assert w[1] > w[0]


def test_stratified_split_zero_leakage(tmp_path: Path):
    ds = tmp_path / "toy_ds"
    for cls in ("alpha", "beta"):
        cdir = ds / cls
        cdir.mkdir(parents=True)
        for i in range(10):
            # distinct colors so MD5 hashes are unique
            img = Image.new("RGB", (64, 64), (i * 20, 100 if cls == "alpha" else 200, i * 15))
            img.save(cdir / f"img_{i}.png")
    audit, recs = inspect_and_clean_dataset(ds, "toy_ds")
    assert audit.valid_unique_images == 20
    assert audit.ready_for_70_15_15_split is True
    splits = create_stratified_split(recs, tmp_path / "split", seed=42, materialize_copies=False)
    assert len(splits["train"]) == 14
    assert len(splits["val"]) == 3
    assert len(splits["test"]) == 3
    tr = {r["source_path"] for r in splits["train"]}
    va = {r["source_path"] for r in splits["val"]}
    te = {r["source_path"] for r in splits["test"]}
    assert tr.isdisjoint(va) and tr.isdisjoint(te) and va.isdisjoint(te)


def test_disease_kb_no_missing_core_entries():
    items = list_diseases()
    assert len(items) >= 5
    blb = lookup_disease("Bacterial leaf blight")
    assert blb is not None and "Rice" in str(blb["crop"])
    assert lookup_disease("completely_nonexistent_xyz") is None


def test_api_health_and_diseases():
    client = TestClient(app)
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert "model_loaded" in body

    d = client.get("/diseases")
    assert d.status_code == 200 and d.json()["count"] >= 5

    d1 = client.get("/disease/brown spot")
    assert d1.status_code == 200 and d1.json()["display_name"] == "Brown Spot"

    d404 = client.get("/disease/unknown_xyz_999")
    assert d404.status_code == 404


def test_api_rejects_blank_non_leaf_image():
    client = TestClient(app)
    if not client.get("/health").json()["model_loaded"]:
        return
    # Flat pure white image MUST be rejected (not forced into a disease class!)
    r = client.post(
        "/predict",
        files={"file": ("blank.png", _png_bytes((255, 255, 255)), "image/png")},
        data={"enforce_leaf_check": "true"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["rejected"] is True
    assert body["health_status"] == "Unknown"


def test_api_predicts_real_rice_test_image():
    client = TestClient(app)
    if not client.get("/health").json()["model_loaded"]:
        return
    sample_dir = Path(__file__).resolve().parent.parent / "dataset" / "split" / "rice_leaf_diseases" / "test"
    if not sample_dir.is_dir():
        return
    imgs = list(sample_dir.rglob("*.jpg")) + list(sample_dir.rglob("*.JPG")) + list(sample_dir.rglob("*.png"))
    if not imgs:
        return
    raw = imgs[0].read_bytes()
    r = client.post(
        "/predict",
        files={"file": (imgs[0].name, raw, "image/jpeg")},
        data={"enforce_leaf_check": "true"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["rejected"] is False
    assert len(body["top_3"]) == 3
    assert 0.0 <= body["confidence"] <= 1.0
