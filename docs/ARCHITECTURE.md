# Annadata · AGRI-NEXUS AI — Production System Architecture

This document defines the production backend, AI/ML pipeline, database schema, and government interoperability architecture backing the Annadata web application.

## 1. Layered Production Stack

```text
Frontend Clients (Web PWA / React + TypeScript  ·  Mobile / Flutter)
        │
        ▼
API Gateway & Auth (OTP, RBAC: Farmer / FPO / Buyer / Expert / Exporter / Admin)
        │
        ├── Core Business API (Python FastAPI + Node.js microservices)
        ├── AI/ML Inference Layer (PyTorch, EfficientNet, YOLO, LightGBM, XGBoost, LSTM, LLM+RAG)
        ├── Real-Time Data Pipeline (IMD Weather, Soil Health Card, AGMARKNET, e-NAM, MQTT IoT, Satellite NDVI)
        └── Document & Trade Engine (OCR for Soil Reports, Export Invoice/Packing List, APEDA/DGFT rules)
        │
        ▼
Data Layer (PostgreSQL + PostGIS + pgvector · Redis Cache · S3 Object Storage)
        │
        ▼
Cloud & Ops (Docker · AWS/Azure · GitHub Actions CI/CD · Prometheus + Grafana)
```

## 2. Core AI / ML Model Specifications

| Capability | Recommended Model | Primary Input Features | Dataset / Source | Validation Safeguard |
|---|---|---|---|---|
| Leaf Disease Classification | EfficientNet-B3 / ViT | RGB leaf image (224–384 px) | PlantVillage + PlantDoc + local field captures | Low-confidence (<70%) triggers mandatory expert escalation |
| Pest & Damage Detection | YOLOv8 / YOLOv11 | Field / trap / drone imagery | Annotated field datasets | Severity bands calibrated with ICAR advisories |
| Crop Recommendation | XGBoost / Random Forest | NPK, pH, EC, OC, water, soil type, season, budget, district | Soil Health Card + ICAR + historic yield | Never blind single pick; outputs top-N with risk & profit bands |
| Yield & Price Prediction | LightGBM + LSTM / Temporal Transformer | Weather series, NDVI/EVI, sowing date, mandi arrivals | AGMARKNET + IMD + NASA Earthdata | P10 / P50 / P90 uncertainty range displayed |
| Vegetation Health | Geospatial ML (NDVI/EVI) | Sentinel-2 / ISRO Bhuvan multispectral bands | Bhuvan / Google Earth Engine | Cloud masking + baseline anomaly comparison |
| Profit & Logistics Optimizer | Mixed-Integer / Multi-Criteria Optimizer | Mandi rates, transport, storage, commission, shrinkage | AGMARKNET + local freight | Full cost breakdown visible to farmer |
| Knowledge Assistant | LLM + RAG (`pgvector`) | Hindi/English voice/text + farm digital twin context | ICAR, KVK, PMFBY, APEDA docs | Grounded citations + offline-cached critical advisories |
| Document Parsing | OCR + Document AI | Soil report PDFs, invoices, phytosanitary certificates | Verified templates | Human review before committing regulatory filings |

## 3. Core PostgreSQL + PostGIS Tables
- `users`, `roles`, `consent_grants`, `audit_logs`
- `farms` (with `GEOGRAPHY(POLYGON, 4326)` GPS boundary), `plots`
- `soil_reports` (pH, N, P, K, OC, EC, micronutrients, lab_id, report_source)
- `crops`, `crop_cycles`, `farm_activities`
- `sensor_devices`, `sensor_readings` (time-series partitioned)
- `weather_observations`, `weather_forecasts`, `risk_alerts`
- `disease_diagnoses` (image_url, candidates_json, confidence, expert_status)
- `yield_predictions`, `harvest_batches`
- `quality_inspections` (moisture, damage_pct, foreign_matter, grade)
- `ledger_entries`, `insurance_policies`, `insurance_claims`
- `warehouses`, `storage_bookings`, `shipments`
- `mandi_prices`, `marketplace_listings`, `buyer_orders`, `escrow_payments`
- `export_orders`, `compliance_checklists`, `export_documents`
- `traceability_events` (immutable batch QR event log)

## 4. Government & Ecosystem Interoperability
Subject to official API access, farmer consent, and program guidelines:
- **AgriStack** (8.48 Cr+ Farmer IDs as of 4 Feb 2026) — federated identity, land & crop registry
- **e-NAM** (1.79 Cr farmers, 1,522 integrated mandis as of 31 Jan 2026) — mandi trading connectivity
- **AGMARKNET** — daily wholesale mandi rates & arrivals
- **Soil Health Card** — standardized soil test parameters
- **IMD** — hyperlocal weather forecasts & severe weather warnings
- **ISRO Bhuvan / NASA Earthdata** — satellite imagery & geospatial baselines
- **PMFBY** — crop insurance enrollment & claim workflow guidance
- **APEDA & DGFT** — export compliance, IEC, phytosanitary documentation & policy updates

## 5. Security, Privacy & Governance
- OTP-based authentication and role-based access control (RBAC)
- Explicit farmer consent before sharing land coordinates or input history with buyers/lenders
- Encrypted PII/land data at rest and in transit
- Complete audit log for traceability QR events, trade documents, and escrow states
- AI recommendations always remain decision-support with uncertainty bounds; regulatory & phytosanitary sign-offs require authorized human/agency verification.
