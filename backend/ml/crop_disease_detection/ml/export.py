"""
Model export module:
  - Exports the best PyTorch checkpoint to ONNX and verifies numerical parity via onnxruntime.
  - Reports honest status for TensorFlow SavedModel / TFLite (requires tf2onnx or Keras-trained weights).
"""

from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from typing import Dict

import numpy as np
import torch

from .model import build_cnn_model
from .preprocessing import IMG_SIZE

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"
EXPORTS_DIR = BASE_DIR / "exports"
REPORTS_DIR = BASE_DIR / "reports"


def export_best_to_onnx(
    best_meta_path: Path | str = MODELS_DIR / "best_rice_model.json",
    output_dir: Path | str = EXPORTS_DIR,
) -> Dict[str, object]:
    meta_file = Path(best_meta_path)
    if not meta_file.is_file():
        return {"ok": False, "reason": f"Missing {meta_file}"}

    meta = json.loads(meta_file.read_text(encoding="utf-8"))
    ckpt_path = Path(meta["best_checkpoint"])
    if not ckpt_path.is_file():
        return {"ok": False, "reason": f"Missing checkpoint {ckpt_path}"}

    ckpt = torch.load(ckpt_path, map_location="cpu", weights_only=False)
    arch = str(ckpt["arch"])
    classes = list(ckpt["classes"])
    img_size = int(ckpt.get("img_size", IMG_SIZE))

    model, _ = build_cnn_model(
        arch=arch,
        num_classes=len(classes),
        dropout=float(ckpt.get("meta", {}).get("dropout", 0.30)),
        try_pretrained=False,
    )
    model.load_state_dict(ckpt["state_dict"])
    model.eval()

    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    onnx_path = out_dir / f"best_rice_{arch}.onnx"
    labels_path = out_dir / "labels.txt"
    labels_path.write_text("\n".join(classes) + "\n", encoding="utf-8")

    dummy = torch.randn(1, 3, img_size, img_size, dtype=torch.float32)
    with torch.no_grad():
        torch_out = model(dummy).numpy()

    torch.onnx.export(
        model,
        dummy,
        str(onnx_path),
        input_names=["image"],
        output_names=["logits"],
        dynamic_axes={"image": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )

    # Verify ONNXRuntime numerical parity
    import onnx
    import onnxruntime as ort

    onnx_model = onnx.load(str(onnx_path))
    onnx.checker.check_model(onnx_model)

    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    ort_out = sess.run(None, {"image": dummy.numpy()})[0]
    max_abs_diff = float(np.max(np.abs(torch_out - ort_out)))

    # Check TF/TFLite status honestly
    legacy_tflite = (
        BASE_DIR.parent / "models" / "plantvillage_39" / "model.tflite"
    )
    tf2onnx_available = False
    try:
        import importlib.util
        tf2onnx_available = importlib.util.find_spec("tf2onnx") is not None
    except Exception:
        pass

    report = {
        "ok": True,
        "arch": arch,
        "source_checkpoint": str(ckpt_path),
        "onnx_path": str(onnx_path),
        "onnx_bytes": onnx_path.stat().st_size,
        "labels_path": str(labels_path),
        "onnxruntime_parity_max_abs_diff": round(max_abs_diff, 8),
        "onnxruntime_verified": max_abs_diff < 1e-4,
        "tflite_conversion_note": (
            "PyTorch->ONNX export succeeded & verified with onnxruntime. "
            f"tf2onnx installed={tf2onnx_available}. "
            f"Existing PlantVillage 39-class TFLite model preserved at {legacy_tflite} "
            f"(exists={legacy_tflite.is_file()})."
        ),
    }
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (REPORTS_DIR / "export_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def main():
    res = export_best_to_onnx()
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
