"""
Custom YOLOv8 Object Detection Training Script for Bori / Gunny-Bag Counting.

When you have annotated warehouse/mandi bori photos in YOLO format:
    ml/data/bori_yolo/
      data.yaml
      images/train/*.jpg
      images/val/*.jpg
      labels/train/*.txt
      labels/val/*.txt

1. Install ultralytics:
       pip install ultralytics
2. Run training:
       python ml/train_bori_yolo.py --data ml/data/bori_yolo/data.yaml --epochs 40
3. Trained weights are copied automatically to:
       ml/models/bori_yolo.pt
   And ml/serve_api.py (`POST /predict/bori`) auto-switches to real YOLOv8 inference!
"""

import argparse
import shutil
from pathlib import Path

MODELS_DIR = Path(__file__).parent / "models"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", default="ml/data/bori_yolo/data.yaml")
    parser.add_argument("--base", default="yolov8n.pt")
    parser.add_argument("--epochs", type=int, default=40)
    parser.add_argument("--imgsz", type=int, default=640)
    args = parser.parse_args()

    data_yaml = Path(args.data)
    if not data_yaml.is_file():
        print("=" * 68)
        print(f"YOLO dataset YAML not found: {data_yaml}")
        print("\nHow to create a real Bori YOLO dataset:")
        print("1. Capture 80-200 real godown/mandi bori photos (varied angles/lights).")
        print("2. Label bounding boxes for class 'bori' using Roboflow / CVAT / LabelImg.")
        print("3. Export in YOLOv8 format into ml/data/bori_yolo/.")
        print("4. Re-run: python ml/train_bori_yolo.py --data ml/data/bori_yolo/data.yaml")
        print("=" * 68)
        return

    try:
        from ultralytics import YOLO  # type: ignore
    except ImportError:
        print("Install Ultralytics first: pip install ultralytics")
        return

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    model = YOLO(args.base)
    results = model.train(
        data=str(data_yaml),
        epochs=args.epochs,
        imgsz=args.imgsz,
        project=str(MODELS_DIR / "yolo_runs"),
        name="bori_detector",
    )
    best_pt = Path(results.save_dir) / "weights" / "best.pt"
    if best_pt.is_file():
        target = MODELS_DIR / "bori_yolo.pt"
        shutil.copy2(best_pt, target)
        print(f"SUCCESS! Deployed real YOLOv8 bori weights to: {target}")
        print("Restart uvicorn ml.serve_api:app --port 8010 to activate live YOLOv8 box counting!")


if __name__ == "__main__":
    main()
