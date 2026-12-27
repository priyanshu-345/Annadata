"""
Production Crop Disease Prediction Module.
Features:
  - Loads the selected best trained checkpoint (best_rice_model.json)
  - Image quality check (blur/exposure)
  - Unsupported / non-leaf / out-of-distribution image rejection (do NOT force disease predictions!)
  - Confidence thresholding + uncertain prediction warning
  - Top-3 predictions with probabilities
  - Verified disease knowledgebase lookup (zero invented chemical doses)
  - Explicitly notes that disease severity grading is a separate segmentation task unless severity-labeled data exists
"""

from __future__ import annotations

import io
import json
from pathlib import Path
from typing import Dict, List, Optional

import cv2
import numpy as np
import torch
from PIL import Image, UnidentifiedImageError

from .augmentation import get_eval_transforms
from .disease_kb import lookup_disease
from .model import build_cnn_model
from .preprocessing import IMG_SIZE

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"

DEFAULT_CONF_THRESHOLD = 0.60
MIN_GREEN_OR_LESION_RATIO = 0.08
MIN_SHARPNESS_LAPLACIAN = 15.0


def assess_image_quality_and_leafness(img_bgr: np.ndarray) -> Dict[str, object]:
    """
    Screen blur, exposure, and whether the frame reasonably contains plant/leaf foliage.
    Measures sharpness specifically inside the leaf/foliage mask (normalized 512px max side)
    so smooth studio/sky backgrounds around a thin rice leaf do not trigger false blur rejections.
    """
    h0, w0 = img_bgr.shape[:2]
    scale = 512.0 / max(1, max(h0, w0))
    if scale < 1.0:
        work = cv2.resize(img_bgr, (max(1, int(w0 * scale)), max(1, int(h0 * scale))))
    else:
        work = img_bgr

    gray = cv2.cvtColor(work, cv2.COLOR_BGR2GRAY)
    brightness = float(np.mean(gray))
    lap = cv2.Laplacian(gray, cv2.CV_64F)

    hsv = cv2.cvtColor(work, cv2.COLOR_BGR2HSV)
    h, s, v = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]

    # Broad plant tissue coverage: green, yellow-chlorotic, brown-necrotic leaf tones with meaningful saturation
    green_mask = (h >= 25) & (h <= 92) & (s >= 35) & (v >= 30)
    yellow_brown_mask = (h >= 8) & (h <= 32) & (s >= 45) & (v >= 35)
    foliage_mask = green_mask | yellow_brown_mask
    foliage_ratio = float(np.mean(foliage_mask))

    if int(np.sum(foliage_mask)) >= 50:
        sharpness = float(lap[foliage_mask].var())
    else:
        sharpness = float(lap.var())

    reasons: List[str] = []
    if brightness < 25 or brightness > 240:
        reasons.append(f"Poor lighting (mean brightness {brightness:.1f}/255).")
    if sharpness < MIN_SHARPNESS_LAPLACIAN:
        reasons.append(f"Image too blurry (leaf Laplacian variance {sharpness:.1f} < {MIN_SHARPNESS_LAPLACIAN}).")
    if foliage_ratio < MIN_GREEN_OR_LESION_RATIO:
        reasons.append(
            f"Low plant/leaf foliage signal ({foliage_ratio * 100:.1f}% < {MIN_GREEN_OR_LESION_RATIO * 100:.0f}%). "
            "Upload a clear close-up photo of a crop leaf."
        )

    return {
        "accepted": len(reasons) == 0,
        "sharpness_laplacian": round(sharpness, 2),
        "brightness_mean": round(brightness, 2),
        "foliage_ratio_pct": round(foliage_ratio * 100.0, 2),
        "reasons": reasons,
    }


class DiseasePredictor:
    def __init__(
        self,
        best_meta_path: Path | str = MODELS_DIR / "best_rice_model.json",
        confidence_threshold: float = DEFAULT_CONF_THRESHOLD,
    ):
        self.best_meta_path = Path(best_meta_path)
        self.confidence_threshold = confidence_threshold
        self.loaded = False
        self.model: Optional[torch.nn.Module] = None
        self.classes: List[str] = []
        self.arch: str = ""
        self.crop: str = "Rice (Paddy)"
        self.img_size: int = IMG_SIZE
        self.eval_tf = get_eval_transforms(IMG_SIZE)
        self.checkpoint_path: str = ""
        self.weight_status: str = ""
        self._load()

    def _load(self) -> None:
        if not self.best_meta_path.is_file():
            return
        meta = json.loads(self.best_meta_path.read_text(encoding="utf-8"))
        ckpt_path = Path(meta["best_checkpoint"])
        if not ckpt_path.is_file():
            return
        ckpt = torch.load(ckpt_path, map_location="cpu", weights_only=False)
        self.arch = str(ckpt["arch"])
        self.classes = list(ckpt["classes"])
        self.crop = str(meta.get("crop", "Rice (Paddy)"))
        self.img_size = int(ckpt.get("img_size", IMG_SIZE))
        self.eval_tf = get_eval_transforms(self.img_size)
        self.weight_status = str(ckpt.get("meta", {}).get("weight_status", "unknown"))
        self.checkpoint_path = str(ckpt_path)

        model, _ = build_cnn_model(
            arch=self.arch,
            num_classes=len(self.classes),
            dropout=float(ckpt.get("meta", {}).get("dropout", 0.30)),
            try_pretrained=False,
        )
        model.load_state_dict(ckpt["state_dict"])
        model.eval()
        self.model = model
        self.loaded = True

    def predict_bytes(
        self,
        image_bytes: bytes,
        crop_hint: Optional[str] = None,
        enforce_leaf_check: bool = True,
    ) -> Dict[str, object]:
        if not self.loaded or self.model is None:
            raise RuntimeError("No trained disease model checkpoint is loaded.")

        try:
            pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            return {
                "status": "rejected",
                "rejected": True,
                "warning": f"Invalid or corrupted image file: {exc}",
                "crop": crop_hint or self.crop,
                "disease_name": "Unknown / Invalid Image",
                "health_status": "Unknown",
                "confidence": 0.0,
                "top_3": [],
                "severity_note": "Disease severity requires separate severity-labeled segmentation data.",
                "disease_info": None,
            }

        img_bgr = cv2.cvtColor(np.asarray(pil_img), cv2.COLOR_RGB2BGR)
        quality = assess_image_quality_and_leafness(img_bgr)
        if enforce_leaf_check and not quality["accepted"]:
            return {
                "status": "rejected",
                "rejected": True,
                "warning": "Image rejected as unclear or non-leaf / unsupported: " + " ".join(quality["reasons"]),
                "quality_check": quality,
                "crop": crop_hint or self.crop,
                "disease_name": "Unknown / Unsupported Image",
                "health_status": "Unknown",
                "confidence": 0.0,
                "top_3": [],
                "severity_note": "Disease severity estimation is separate from classification and is not run on rejected images.",
                "disease_info": None,
            }

        tensor = self.eval_tf(pil_img).unsqueeze(0)
        with torch.no_grad():
            logits = self.model(tensor)
            probs = torch.softmax(logits, dim=1).squeeze(0).cpu().numpy()

        order = np.argsort(probs)[::-1]
        top3 = [
            {"label": self.classes[int(i)], "confidence": round(float(probs[int(i)]), 4)}
            for i in order[:3]
        ]
        top_label = top3[0]["label"]
        top_conf = float(top3[0]["confidence"])
        margin = top_conf - (float(top3[1]["confidence"]) if len(top3) > 1 else 0.0)

        is_healthy = "healthy" in top_label.lower()
        uncertain = (top_conf < self.confidence_threshold) or (margin < 0.15)
        info = lookup_disease(top_label)

        warning = None
        if uncertain:
            warning = (
                f"Uncertain prediction (confidence {top_conf * 100:.1f}%, margin {margin * 100:.1f}%). "
                "Retake a clearer close-up leaf photo in daylight and consult your local KVK / agronomist."
            )

        return {
            "status": "uncertain" if uncertain else "predicted",
            "rejected": False,
            "model_arch": self.arch,
            "weight_status": self.weight_status,
            "crop": crop_hint or self.crop,
            "disease_name": top_label,
            "health_status": "Healthy" if is_healthy else "Diseased",
            "confidence": round(top_conf, 4),
            "confidence_pct": round(top_conf * 100.0, 2),
            "confidence_threshold": self.confidence_threshold,
            "margin": round(margin, 4),
            "top_3": top3,
            "uncertain": uncertain,
            "warning": warning,
            "quality_check": quality,
            "severity_note": (
                "Disease severity is intentionally kept separate from classification — "
                "reliable severity grading requires lesion-segmentation or severity-labeled field images."
            ),
            "disease_info": info,
        }
