# Crop Disease Detection — Modular ML Pipeline (Annadata / AgriVale)

A reproducible, honest, zero-leakage disease detection training & serving pipeline built alongside existing Annadata models (no legacy files overwritten).

## Folder Structure
```
crop_disease_detection/
  dataset/
    raw/        # Place newly downloaded PlantVillage / PlantDoc folders here
    processed/
    split/      # Generated stratified 70% train / 15% val / 15% test split + manifest
  ml/
    preprocessing.py   # Windows long-path safe audit, MD5/dHash dup checks, 70/15/15 split
    augmentation.py    # Train-only augmentation (zero augmentation on val/test)
    model.py           # MobileNetV3, EfficientNetB0, ResNet50 transfer learning builders
    train.py           # Full training & comparison suite (CNN + tabular disease risk)
    evaluate.py        # Confusion matrix PNG, curves PNG, precision/recall/F1 JSON
    predict.py         # Quality & leaf screening, confidence threshold, OOD rejection, Top-3
    export.py          # ONNX export + onnxruntime parity verification
    disease_kb.py      # Verified ICAR/KVK-aligned knowledgebase (zero invented doses)
  models/              # Saved checkpoints + best_rice_model.json
  exports/             # ONNX model + labels.txt
  reports/             # Audit JSONs, training reports, confusion matrices, curve PNGs
  api/
    schemas.py
    routes.py          # POST /predict, GET /diseases, GET /disease/{name}, GET /health
    main.py
  tests/
    test_pipeline.py
```

## Quick Commands
```powershell
# 1. Install dependencies
pip install -r backend/ml/crop_disease_detection/requirements.txt

# 2. Run full audit + 70/15/15 split + train & compare MobileNetV3 / EfficientNetB0 / ResNet50
python -m backend.ml.crop_disease_detection.ml.train

# 3. Export best model to ONNX & verify parity
python -m backend.ml.crop_disease_detection.ml.export

# 4. Run tests
pytest backend/ml/crop_disease_detection/tests/test_pipeline.py -v

# 5. Serve standalone API
python -m uvicorn backend.ml.crop_disease_detection.api.main:app --port 8020
```

## Notes on Datasets & Honest Metrics
- **Rice Leaf Diseases (`backend/datasets/rice_leaf_diseases`)**: 120 real DSLR images (40 each: `Bacterial leaf blight`, `Brown spot`, `Leaf smut`). No Healthy Rice class exists yet in this folder.
- **PlantDoc 28**: Only 9 leftover images remain locally after earlier disk cleanup; existing `backend/ml/models/crop_disease_model.pt` is preserved untouched. Place full PlantDoc dataset in `dataset/raw/plantdoc` to retrain.
- **PlantVillage 39**: Raw images are not stored locally; existing `backend/ml/models/plantvillage_39/model.tflite` is preserved untouched.
- **Disease Risk Tabular (`Smart_Farming_Crop_Yield_2024.csv`)**: Re-benchmarked on 70/15/15 split; synthetic overlap keeps accuracy near random baseline (~25%). Always pair with camera leaf CNN + field scouting.
- **Severity**: Kept explicitly separate from disease classification (severity grading requires severity-labeled segmentation data).
