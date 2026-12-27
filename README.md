# Annadata · AGRI-NEXUS AI

End-to-end AI-powered Indian agriculture web OS (*Soil → Planning → Inputs → Weather → Disease/Pest AI → Harvest/Bori → Mandi → Export QR*).

## Clean Project Structure

```text
Annadata/
├── frontend/                 # React 18 + TypeScript + Tailwind v4 + Vite (port 4900)
│   ├── src/
│   │   ├── components/       # Layout (Top Navbar + Live A–G Strip), UI, CameraUploadCapture
│   │   ├── context/          # AuthContext & AppContext (Digital Farm Twin)
│   │   ├── data/             # Reference datasets & 110 Problems Atlas
│   │   ├── engines/          # Client-side fallback calculators
│   │   ├── pages/            # All 27 standalone module pages (Auth, A–R, Bori, Bigha, ML Lab)
│   │   └── services/         # API client (http://localhost:8010/api)
│   ├── public/
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── backend/                  # FastAPI + SQLite + PyTorch / Scikit-Learn / OpenCV (port 8010)
│   ├── annadata.db           # Unified SQLite database (auto-seeded demo data)
│   ├── module_a_api.py       # Module A: Auth, OTP, Farms, GPS Polygon, Crop History
│   ├── module_b_api.py       # Module B: Soil Health Card, NPK, Soil ML & Moisture
│   ├── module_c_api.py       # Module C: AI Crop Recommendation & Profit Plans
│   ├── module_d_api.py       # Module D: ICAR Seeds, IMSCS, GoI MRP, NPK Calc, CIBRC
│   ├── module_e_api.py       # Module E: Live Open-Meteo 7/15d, ET0 Irrigation, Spray Matrix
│   ├── module_fg_api.py      # Modules F & G: PlantDoc 28-Class PyTorch, Pest/Weed & Outbreaks
│   ├── modules_rest_api.py   # Modules H–R: Orders, Tasks, Ledger, Mandi, FPO, Export QR
│   ├── requirements.txt
│   └── ml/
│       ├── serve_api.py      # Unified FastAPI server entrypoint
│       ├── models/           # Trained .pt & .pkl artifacts + metrics JSON
│       ├── data/             # Extracted PlantDoc & tabular datasets
│       └── train_*.py        # Training scripts (Crop, Fert, Yield, Soil, PlantDoc, YOLOv8 Bori)
└── docs/
    ├── ARCHITECTURE.md
    └── AGRI_NEXUS_AI_Dataset_Catalog.xlsx
```

## Quick Start

### 1. Start Backend (FastAPI + ML + SQLite on port `8010`)
From the **project root** (`Annadata/`):
```powershell
python -m uvicorn backend.ml.serve_api:app --host 0.0.0.0 --port 8010
```
- API Docs: `http://localhost:8010/docs`
- Demo Farmer Account: Phone `9839001122` · Password `Farmer@123`

### 2. Start Frontend (React + Vite on port `4900`)
```powershell
cd frontend
npx vite --port 4900 --strictPort
```
- Web App: `http://localhost:4900/`
- Production Build: `cd frontend; npm run build`
