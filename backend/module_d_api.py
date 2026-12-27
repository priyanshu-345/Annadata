"""
Module D: Seed & Fertilizer Management (Features 33–43)
Grounded in verified Indian public datasets & portals:
- ICAR / IARI / IIWBR / CPRI / CCSHAU notified seed varieties
- Indian Minimum Seed Certification Standards (IMSCS, Seeds Act 1966)
- GoI Subsidized Fertilizer MRP (Urea ₹266.50/45kg, DAP ₹1,350/50kg, MOP ~₹1,700/50kg,
  SSP ₹400-650/50kg, NPK 12-32-16 ~₹1,720/50kg, NPK 10-26-26 ~₹1,720-1,815/50kg,
  NPK 20-20-0-13 ~₹1,300/50kg, IFFCO Nano Urea ₹225/500ml, Nano DAP ₹600/500ml)
- CIBRC / PPQS approved fungicides, insecticides & herbicides with dosage & PHI

Persists saved input plans in backend/annadata.db and syncs fertilizer schedules
directly into the Module K farm_tasks table.
"""

import json
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from backend.module_a_api import DB_PATH, get_current_user

router = APIRouter(prefix="/api/module-d", tags=["Module D - Seed & Fertilizer Management"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    c.row_factory = sqlite3.Row
    return c


def init_module_d_db() -> None:
    c = _conn()
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS input_plans (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            crop TEXT NOT NULL,
            variety TEXT NOT NULL,
            area_acres REAL NOT NULL,
            strategy TEXT NOT NULL,
            total_cost_inr REAL NOT NULL,
            cost_per_acre REAL NOT NULL,
            breakdown_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        """
    )
    c.commit()
    c.close()


init_module_d_db()


# ---------- Official Online Portals (Verified) ----------
ONLINE_PORTALS = [
    {
        "name": "IFFCO eBazaar",
        "url": "https://www.iffcobazaar.in/",
        "type": "Cooperative E-Commerce",
        "covers": "Nano Urea, Nano DAP, Bio-fertilizers, Certified Seeds, Sprayers",
    },
    {
        "name": "SeedNet India (DA&FW)",
        "url": "https://seednet.gov.in/",
        "type": "Official Govt Portal",
        "covers": "Notified varieties, seed availability, certification & producer lookup",
    },
    {
        "name": "Soil Health Card Portal",
        "url": "https://soilhealth.dac.gov.in/",
        "type": "Official Govt Portal",
        "covers": "Soil test reports, NPK/micronutrient status & balanced fertilizer doses",
    },
    {
        "name": "PPQS / CIBRC Registry",
        "url": "https://ppqs.gov.in/",
        "type": "Regulatory Authority",
        "covers": "Approved pesticides/herbicides, MRL safety, label claims & quarantine",
    },
    {
        "name": "BigHaat Marketplace",
        "url": "https://www.bighaat.com/",
        "type": "Private Agri E-Commerce",
        "covers": "Hybrid seeds, micronutrients, crop protection & doorstep delivery",
    },
    {
        "name": "ICAR Research Portal",
        "url": "https://icar.org.in/",
        "type": "National Research",
        "covers": "Variety release bulletins, KVK agronomy guides & IPM manuals",
    },
]

# ---------- Verified ICAR Seed Varieties (Features 33, 34, 35) ----------
SEED_VARIETIES = [
    {
        "id": "sd-hd3086",
        "crop": "Wheat",
        "name": "HD-3086 (Pusa Gautami)",
        "developer": "ICAR-IARI, New Delhi",
        "season": "Rabi",
        "sowingWindow": "Timely (Nov 1–25)",
        "soilFit": ["Loamy", "Clayey", "Alluvial"],
        "waterNeed": "Medium (4–5 irrigations)",
        "durationDays": 142,
        "avgYieldQPerAcre": 22.0,
        "potentialYieldQPerAcre": 28.7,
        "seedRateKgPerAcre": 40,
        "pricePerKgInr": 42,
        "fpoPricePerKgInr": 36.5,
        "diseaseTrait": "High Yellow & Brown Rust Resistance",
        "minGerminationPct": 85,
        "minPurityPct": 98.0,
        "maxMoisturePct": 12.0,
        "tagClass": "Certified (Azure Blue)",
        "seedTreatment": "Carboxin + Thiram or Trichoderma viride @ 4 g/kg seed",
        "onlineUrl": "https://seednet.gov.in/",
    },
    {
        "id": "sd-dbw303",
        "crop": "Wheat",
        "name": "DBW-303 (Karan Vaishnavi)",
        "developer": "ICAR-IIWBR, Karnal",
        "season": "Rabi",
        "sowingWindow": "Early-Timely (Oct 25–Nov 15)",
        "soilFit": ["Loamy", "Alluvial"],
        "waterNeed": "High (5–6 irrigations)",
        "durationDays": 158,
        "avgYieldQPerAcre": 32.5,
        "potentialYieldQPerAcre": 39.4,
        "seedRateKgPerAcre": 40,
        "pricePerKgInr": 50,
        "fpoPricePerKgInr": 44,
        "diseaseTrait": "Very High Rust Resistance & Lodging Tolerant",
        "minGerminationPct": 85,
        "minPurityPct": 98.0,
        "maxMoisturePct": 12.0,
        "tagClass": "Certified (Azure Blue)",
        "seedTreatment": "Tebuconazole 2% DS @ 1 g/kg or Azotobacter + PSB",
        "onlineUrl": "https://seednet.gov.in/",
    },
    {
        "id": "sd-dbw187",
        "crop": "Wheat",
        "name": "DBW-187 (Karan Vandana)",
        "developer": "ICAR-IIWBR, Karnal",
        "season": "Rabi",
        "sowingWindow": "Timely / Early (Oct 25–Nov 20)",
        "soilFit": ["Loamy", "Clayey"],
        "waterNeed": "Medium (4–5 irrigations)",
        "durationDays": 140,
        "avgYieldQPerAcre": 24.5,
        "potentialYieldQPerAcre": 30.0,
        "seedRateKgPerAcre": 40,
        "pricePerKgInr": 46,
        "fpoPricePerKgInr": 41,
        "diseaseTrait": "High Wheat Blast & Yellow Rust Tolerance (Biofortified Fe)",
        "minGerminationPct": 85,
        "minPurityPct": 98.0,
        "maxMoisturePct": 12.0,
        "tagClass": "Certified (Azure Blue)",
        "seedTreatment": "Trichoderma viride @ 4 g/kg + PSB culture",
        "onlineUrl": "https://seednet.gov.in/",
    },
    {
        "id": "sd-pb1509",
        "crop": "Paddy",
        "name": "Pusa Basmati 1509",
        "developer": "ICAR-IARI, New Delhi",
        "season": "Kharif",
        "sowingWindow": "Transplant (Jun 20–Jul 20)",
        "soilFit": ["Clayey", "Loamy", "Alluvial"],
        "waterNeed": "Medium (Saves ~33% water vs PB-1121)",
        "durationDays": 118,
        "avgYieldQPerAcre": 20.0,
        "potentialYieldQPerAcre": 24.0,
        "seedRateKgPerAcre": 5,
        "pricePerKgInr": 95,
        "fpoPricePerKgInr": 84,
        "diseaseTrait": "Extra-Early Aromatic Export Basmati",
        "minGerminationPct": 80,
        "minPurityPct": 98.0,
        "maxMoisturePct": 13.0,
        "tagClass": "Certified (Azure Blue)",
        "seedTreatment": "Carbendazim 50% WP @ 2 g/kg or Pseudomonas fluorescens",
        "onlineUrl": "https://www.iffcobazaar.in/",
    },
    {
        "id": "sd-pukhraj",
        "crop": "Potato",
        "name": "Kufri Pukhraj",
        "developer": "ICAR-CPRI, Shimla",
        "season": "Rabi",
        "sowingWindow": "Early-Main (Oct 10–Nov 10)",
        "soilFit": ["Sandy Loam", "Loamy"],
        "waterNeed": "Medium (Light frequent furrow/drip)",
        "durationDays": 82,
        "avgYieldQPerAcre": 135.0,
        "potentialYieldQPerAcre": 162.0,
        "seedRateKgPerAcre": 1000,
        "pricePerKgInr": 37,
        "fpoPricePerKgInr": 34.2,
        "diseaseTrait": "Early Bulking · Moderate Late Blight Tolerance",
        "minGerminationPct": 90,
        "minPurityPct": 99.0,
        "maxMoisturePct": 0.0,
        "tagClass": "Certified Tuber (25–75 g)",
        "seedTreatment": "Boric acid 3% dip (30 min) against black scurf before shade-drying",
        "onlineUrl": "https://seednet.gov.in/",
    },
    {
        "id": "sd-rh749",
        "crop": "Mustard",
        "name": "RH-749",
        "developer": "CCSHAU, Hisar (ICAR AICRP)",
        "season": "Rabi",
        "sowingWindow": "Timely (Oct 1–Oct 25)",
        "soilFit": ["Loamy", "Sandy Loam", "Alluvial"],
        "waterNeed": "Low (2 irrigations)",
        "durationDays": 146,
        "avgYieldQPerAcre": 9.8,
        "potentialYieldQPerAcre": 11.2,
        "seedRateKgPerAcre": 1.2,
        "pricePerKgInr": 160,
        "fpoPricePerKgInr": 145,
        "diseaseTrait": "High Oil (40–41%) · Irrigated Bold-Seeded",
        "minGerminationPct": 85,
        "minPurityPct": 98.0,
        "maxMoisturePct": 8.0,
        "tagClass": "Certified (Azure Blue)",
        "seedTreatment": "Metalaxyl 35% WS @ 6 g/kg or Trichoderma @ 5 g/kg",
        "onlineUrl": "https://www.bighaat.com/",
    },
    {
        "id": "sd-pusabold",
        "crop": "Mustard",
        "name": "Pusa Bold",
        "developer": "ICAR-IARI, New Delhi",
        "season": "Rabi",
        "sowingWindow": "Timely (Oct 1–Oct 30)",
        "soilFit": ["Sandy Loam", "Loamy", "Black"],
        "waterNeed": "Low (1–2 irrigations)",
        "durationDays": 135,
        "avgYieldQPerAcre": 8.2,
        "potentialYieldQPerAcre": 9.5,
        "seedRateKgPerAcre": 1.5,
        "pricePerKgInr": 155,
        "fpoPricePerKgInr": 140,
        "diseaseTrait": "Shatter-Resistant · Frost & Drought Tolerant",
        "minGerminationPct": 85,
        "minPurityPct": 98.0,
        "maxMoisturePct": 8.0,
        "tagClass": "Certified (Azure Blue)",
        "seedTreatment": "Azotobacter + PSB bio-coating @ 20 g/kg seed",
        "onlineUrl": "https://seednet.gov.in/",
    },
    {
        "id": "sd-pusa372",
        "crop": "Chickpea",
        "name": "Pusa 372 (Chana)",
        "developer": "ICAR-IARI, New Delhi",
        "season": "Rabi",
        "sowingWindow": "Late/Rainfed (Oct 20–Nov 30)",
        "soilFit": ["Loamy", "Sandy Loam", "Black"],
        "waterNeed": "Very Low (1 protective irrigation)",
        "durationDays": 122,
        "avgYieldQPerAcre": 7.5,
        "potentialYieldQPerAcre": 9.0,
        "seedRateKgPerAcre": 28,
        "pricePerKgInr": 92,
        "fpoPricePerKgInr": 84,
        "diseaseTrait": "Wilt & Ascochyta Blight Tolerant · Nitrogen Fixer",
        "minGerminationPct": 85,
        "minPurityPct": 98.0,
        "maxMoisturePct": 9.0,
        "tagClass": "Certified (Azure Blue)",
        "seedTreatment": "Rhizobium + PSB + Trichoderma viride (FIR order)",
        "onlineUrl": "https://seednet.gov.in/",
    },
    {
        "id": "sd-pmh1",
        "crop": "Maize",
        "name": "PMH-1 Hybrid",
        "developer": "PAU Ludhiana / ICAR",
        "season": "Kharif",
        "sowingWindow": "Jun 15–Jul 15",
        "soilFit": ["Loamy", "Sandy Loam", "Alluvial"],
        "waterNeed": "Medium (Well-drained soil)",
        "durationDays": 95,
        "avgYieldQPerAcre": 22.0,
        "potentialYieldQPerAcre": 26.5,
        "seedRateKgPerAcre": 8,
        "pricePerKgInr": 210,
        "fpoPricePerKgInr": 185,
        "diseaseTrait": "Maydis Leaf Blight Tolerant · Strong Stalks",
        "minGerminationPct": 90,
        "minPurityPct": 98.0,
        "maxMoisturePct": 12.0,
        "tagClass": "Certified Hybrid (Azure Blue)",
        "seedTreatment": "Thiamethoxam 30% FS or Trichoderma viride",
        "onlineUrl": "https://www.bighaat.com/",
    },
]

# ---------- IMSCS Seed Tag Standards (Feature 34) ----------
SEED_TAG_STANDARDS = [
    {"class": "Breeder Seed", "tagColor": "Golden Yellow", "hex": "#EAB308", "size": "Institution standard", "desc": "Direct progeny of nucleus seed supervised by originating plant breeder."},
    {"class": "Foundation Seed", "tagColor": "White", "hex": "#F8FAFC", "size": "15 cm × 7.5 cm", "desc": "Progeny of Breeder Seed (Stages I & II); used to multiply Certified Seed."},
    {"class": "Certified Seed", "tagColor": "Azure Blue", "hex": "#0284C7", "size": "15 cm × 7.5 cm", "desc": "Progeny of Foundation Seed; recommended class for farmers to sow."},
    {"class": "Truthfully Labelled (TL)", "tagColor": "Opal Green", "hex": "#10B981", "size": "15 cm × 10 cm", "desc": "Commercial non-notified lines; producer must legally meet printed germination & purity."},
]

# ---------- Subsidized Chemical & Nano Fertilizers (Feature 38) ----------
CHEMICAL_FERTILIZERS = [
    {"id": "cf-urea", "name": "Neem-Coated Urea", "grade": "46-0-0", "bagKg": 45, "mrpInr": 266.50, "scheme": "Urea Subsidy (Fixed Statutory MRP)", "note": "Buy via PoS + Aadhaar. Split in 2–3 doses; never apply dry before heavy rain.", "url": "https://www.iffcobazaar.in/"},
    {"id": "cf-dap", "name": "DAP (Di-ammonium Phosphate)", "grade": "18-46-0", "bagKg": 50, "mrpInr": 1350.0, "scheme": "NBS Subsidized", "note": "Apply basal into root zone. Do NOT mix directly with Lime or strong alkaline sprays.", "url": "https://www.iffcobazaar.in/"},
    {"id": "cf-mop", "name": "MOP (Muriate of Potash)", "grade": "0-0-60", "bagKg": 50, "mrpInr": 1710.0, "scheme": "NBS Subsidized (₹1,700–1,720 avg)", "note": "Boosts grain weight, stalk strength & drought/cold tolerance. Avoid excess on chloride-sensitive crops.", "url": "https://www.iffcobazaar.in/"},
    {"id": "cf-ssp", "name": "SSP (Single Super Phosphate)", "grade": "0-16-0 (+11% S, 21% Ca)", "bagKg": 50, "mrpInr": 525.0, "scheme": "NBS Subsidized (₹400–650 range)", "note": "Excellent economical P + Sulphur source for Mustard, Pulses & Oilseeds.", "url": "https://www.iffcobazaar.in/"},
    {"id": "cf-npk12", "name": "NPK 12-32-16 Complex", "grade": "12-32-16", "bagKg": 50, "mrpInr": 1715.0, "scheme": "NBS Complex (₹1,710–1,720 avg)", "note": "Balanced basal starter for Potato, Vegetables & Cereal crops.", "url": "https://www.iffcobazaar.in/"},
    {"id": "cf-npk10", "name": "NPK 10-26-26 Complex", "grade": "10-26-26", "bagKg": 50, "mrpInr": 1765.0, "scheme": "NBS Complex (₹1,720–1,815 range)", "note": "High-K basal complex ideal for tuber crops and potassium-deficient soils.", "url": "https://www.iffcobazaar.in/"},
    {"id": "cf-npk20", "name": "NPK 20-20-0-13 (APS)", "grade": "20-20-0 (+13% S)", "bagKg": 50, "mrpInr": 1300.0, "scheme": "NBS Complex", "note": "Cost-effective N+P+Sulphur basal dose for oilseeds & cereals.", "url": "https://www.iffcobazaar.in/"},
    {"id": "cf-nanourea", "name": "IFFCO Nano Urea (Liquid)", "grade": "4% N (Nanoparticle)", "bagKg": 0.5, "mrpInr": 225.0, "scheme": "Non-subsidized Coop MRP (500 ml)", "note": "Foliar spray @ 2–4 ml/L at active tillering/branching. Can supplement 1 top-dress bag of Urea.", "url": "https://www.iffcobazaar.in/"},
    {"id": "cf-nanodap", "name": "IFFCO Nano DAP (Liquid)", "grade": "8% N · 16% P₂O₅", "bagKg": 0.5, "mrpInr": 600.0, "scheme": "Non-subsidized Coop MRP (500 ml)", "note": "Use for seed treatment (5 ml/kg) + foliar spray (4 ml/L at 30–35 DAS).", "url": "https://www.iffcobazaar.in/"},
    {"id": "cf-zn", "name": "Zinc Sulphate Monohydrate 33%", "grade": "33% Zn (+15% S)", "bagKg": 5.0, "mrpInr": 460.0, "scheme": "Micronutrient (Retail ref.)", "note": "Essential for paddy khaira & UP alkaline/calcareous soils. Apply separately from DAP.", "url": "https://www.bighaat.com/"},
]

# ---------- Organic & Bio-Fertilizers (Feature 37) ----------
ORGANIC_FERTILIZERS = [
    {"id": "of-fym", "name": "Well-Decomposed FYM (Cow Dung)", "npk": "~0.5-0.25-0.5%", "dosePerAcre": "4–5 tonnes", "costPerAcreInr": 3200, "benefit": "Builds humus, soil microbes & water holding capacity.", "timing": "15–20 days before sowing", "url": "https://soilhealth.dac.gov.in/"},
    {"id": "of-vermi", "name": "Vermicompost", "npk": "~1.5-0.8-1.2%", "dosePerAcre": "1.0–1.5 tonnes", "costPerAcreInr": 4800, "benefit": "Fast-release humus + micronutrients + earthworm hormones.", "timing": "Basal soil incorporation", "url": "https://www.iffcobazaar.in/"},
    {"id": "of-neem", "name": "Neem Cake (Organic Cake)", "npk": "~5.0-1.0-1.4%", "dosePerAcre": "100 kg", "costPerAcreInr": 1800, "benefit": "Slow-release Nitrogen + natural nematode & termite suppression.", "timing": "Basal before final ploughing", "url": "https://www.bighaat.com/"},
    {"id": "of-jeev", "name": "Jeevamrit (On-Farm Microbial)", "npk": "Live Culture", "dosePerAcre": "200 L / irrigation", "costPerAcreInr": 350, "benefit": "Zero-budget microbial booster activating locked soil phosphorus.", "timing": "Every 15–21 days with irrigation", "url": "https://icar.org.in/"},
    {"id": "of-azoto", "name": "Azotobacter / Rhizobium Liquid", "npk": "N-Fixing Bio", "dosePerAcre": "250 ml (seed/soil)", "costPerAcreInr": 180, "benefit": "Fixes atmospheric N (saves ~15–25% synthetic Urea in pulses/cereals).", "timing": "Seed treatment or basal compost mix", "url": "https://www.iffcobazaar.in/"},
    {"id": "of-psb", "name": "PSB (Phosphate Solubilizing Bacteria)", "npk": "P-Solubilizer", "dosePerAcre": "250–500 ml", "costPerAcreInr": 190, "benefit": "Unlocks fixed soil phosphorus; cuts DAP dependency.", "timing": "Mix in moist compost at sowing", "url": "https://www.iffcobazaar.in/"},
    {"id": "of-tricho", "name": "Trichoderma viride (Bio-Fungicide)", "npk": "Soil Biocontrol", "dosePerAcre": "1 kg in 50 kg FYM", "costPerAcreInr": 260, "benefit": "Protects roots from wilt, damping-off & soil-borne fungi.", "timing": "Basal furrow application", "url": "https://www.iffcobazaar.in/"},
]

# ---------- Recommended NPK Targets per Crop (kg/ha, ICAR Baseline) ----------
CROP_NPK_TARGETS_HA = {
    "Wheat": {"N": 120, "P": 60, "K": 40, "ZnKgPerAcre": 5, "defaultSeedCostAcre": 1680, "defaultWeedCostAcre": 580, "defaultPestCostAcre": 650, "typicalYieldQPerAcre": 20},
    "Paddy": {"N": 120, "P": 60, "K": 60, "ZnKgPerAcre": 10, "defaultSeedCostAcre": 475, "defaultWeedCostAcre": 720, "defaultPestCostAcre": 950, "typicalYieldQPerAcre": 20},
    "Potato": {"N": 180, "P": 80, "K": 120, "ZnKgPerAcre": 5, "defaultSeedCostAcre": 34200, "defaultWeedCostAcre": 690, "defaultPestCostAcre": 1850, "typicalYieldQPerAcre": 125},
    "Mustard": {"N": 80, "P": 40, "K": 20, "ZnKgPerAcre": 4, "defaultSeedCostAcre": 240, "defaultWeedCostAcre": 550, "defaultPestCostAcre": 520, "typicalYieldQPerAcre": 9},
    "Chickpea": {"N": 20, "P": 40, "K": 20, "ZnKgPerAcre": 4, "defaultSeedCostAcre": 2350, "defaultWeedCostAcre": 520, "defaultPestCostAcre": 680, "typicalYieldQPerAcre": 7.5},
    "Maize": {"N": 120, "P": 60, "K": 40, "ZnKgPerAcre": 6, "defaultSeedCostAcre": 1480, "defaultWeedCostAcre": 620, "defaultPestCostAcre": 780, "typicalYieldQPerAcre": 22},
}

# ---------- CIBRC-Approved Pesticides & Fungicides (Feature 41) ----------
PESTICIDES = [
    {"crop": "Wheat", "target": "Yellow / Stripe Rust", "active": "Propiconazole 25% EC", "dosePerAcre": "200 ml in 200 L water", "phiDays": 30, "group": "FRAC 3 (Triazole)", "organicIpm": "Early-sow resistant DBW-303/HD-3086 + monitor morning dew leaves", "safety": "Avoid spray in windy hours; wear mask & gloves.", "estCostAcre": 340, "source": "PPQS / CIBRC"},
    {"crop": "Wheat", "target": "Yellow Rust (Dual Action)", "active": "Azoxystrobin 7.1% + Propiconazole 11.9% SE", "dosePerAcre": "400 ml in 200 L water", "phiDays": 40, "group": "FRAC 11 + 3", "organicIpm": "Scout field borders first; destroy volunteer wheat.", "safety": "Rotate FRAC group next season; PPE mandatory.", "estCostAcre": 680, "source": "PPQS / CIBRC"},
    {"crop": "Potato", "target": "Late Blight (Preventive)", "active": "Mancozeb 75% WP", "dosePerAcre": "600–800 g in 200–300 L water", "phiDays": 10, "group": "FRAC M03 (Contact)", "organicIpm": "Certified disease-free tubers + Trichoderma furrow mix + ridge spacing", "safety": "Use full sleeves & face mask; do not mix with strongly alkaline sprays.", "estCostAcre": 420, "source": "PPQS / CIBRC"},
    {"crop": "Potato", "target": "Late Blight (Curative)", "active": "Cymoxanil 8% + Mancozeb 64% WP", "dosePerAcre": "600 g in 200 L water", "phiDays": 14, "group": "FRAC 27 + M03", "organicIpm": "Avoid overhead evening irrigation during fog/cloudy spells.", "safety": "Follow 14-day PHI before digging tubers.", "estCostAcre": 780, "source": "PPQS / CIBRC"},
    {"crop": "Paddy", "target": "Leaf & Neck Blast", "active": "Tricyclazole 75% WP", "dosePerAcre": "120–160 g in 200 L water", "phiDays": 30, "group": "FRAC 16.1", "organicIpm": "Avoid excess Urea + Pseudomonas fluorescens seed treatment", "safety": "Strict 30-day PHI for Basmati exports (MRL compliance).", "estCostAcre": 390, "source": "PPQS / CIBRC"},
    {"crop": "Mustard", "target": "Aphids (Chepa)", "active": "Dimethoate 30% EC", "dosePerAcre": "265–300 ml in 200–300 L water", "phiDays": 18, "group": "IRAC 1B (Organophosphate)", "organicIpm": "Neem Oil 1500 ppm (3 ml/L) + yellow sticky traps; avoid peak bloom!", "safety": "CRITICAL: Never spray during peak honeybee foraging (9 AM–4 PM).", "estCostAcre": 280, "source": "PPQS / CIBRC"},
    {"crop": "Tomato", "target": "Early Blight", "active": "Chlorothalonil 75% WP or Mancozeb 75% WP", "dosePerAcre": "500–600 g in 200 L water", "phiDays": 10, "group": "FRAC M05 / M03", "organicIpm": "Prune lower leaves + drip irrigation + Neem/Trichoderma foliar cover", "safety": "Wash harvested produce; observe 7–14 day PHI label.", "estCostAcre": 410, "source": "PPQS / CIBRC"},
    {"crop": "Chickpea", "target": "Pod Borer (Helicoverpa)", "active": "Emamectin Benzoate 5% SG", "dosePerAcre": "88 g in 200 L water", "phiDays": 14, "group": "IRAC 6", "organicIpm": "HaNPV @ 250 LE/ha + pheromone traps (5/ac) + bird perches", "safety": "Apply evening hours; keep bees safe during flowering.", "estCostAcre": 360, "source": "PPQS / CIBRC"},
]

# ---------- CIBRC-Approved Weedicides (Feature 42) ----------
WEEDICIDES = [
    {"crop": "Wheat", "type": "Pre-emergence", "weeds": "Grasses (Phalaris minor) & Broad-leaf", "active": "Pendimethalin 30% EC / 38.7% CS", "timing": "1–3 DAS on moist soil", "dosePerAcre": "1.0–1.5 L (30% EC) or 700 ml (38.7% CS)", "waterL": 200, "ecoAlt": "Zero-till straw mulching + stale seedbed", "safety": "Flat-fan nozzle only; avoid dry cloddy soil.", "estCostAcre": 580},
    {"crop": "Wheat", "type": "Post-emergence", "weeds": "Grassy (Guli Danda / Phalaris minor)", "active": "Clodinafop-propargyl 15% WP", "timing": "30–35 DAS (2–4 weed leaf stage)", "dosePerAcre": "160 g", "waterL": 200, "ecoAlt": "Inter-row hoeing / manual rouging", "safety": "Do NOT mix with broad-leaf herbicides blindly; check label.", "estCostAcre": 490},
    {"crop": "Wheat", "type": "Post-emergence", "weeds": "Grassy + Broad-leaf (Bathua / Melilotus)", "active": "Sulfosulfuron 75% WG", "timing": "30–35 DAS", "dosePerAcre": "13.3 g + recommended surfactant", "waterL": 200, "ecoAlt": "Crop rotation with Mustard/Potato breaks resistance", "safety": "Caution: carryover risk if Maize/Sorghum follows immediately.", "estCostAcre": 440},
    {"crop": "Wheat", "type": "Post-emergence", "weeds": "Broad-leaf only (Bathua, Jangli Palak)", "active": "Metsulfuron-methyl 20% WP", "timing": "30–35 DAS", "dosePerAcre": "8 g", "waterL": 200, "ecoAlt": "Line sowing + hand weeding at 25 DAS", "safety": "Prevent spray drift onto adjoining Mustard/Chana plots!", "estCostAcre": 220},
    {"crop": "Paddy", "type": "Pre-emergence", "weeds": "Annual grasses, sedges & broad-leaf (TPR)", "active": "Pretilachlor 50% EC", "timing": "3–5 DAT into standing water", "dosePerAcre": "500–600 ml", "waterL": 200, "ecoAlt": "Cono-weeder at 15 & 30 DAT + Azolla mat", "safety": "Maintain thin water film for 3–5 days post application.", "estCostAcre": 410},
    {"crop": "Paddy", "type": "Post-emergence", "weeds": "Broad-spectrum (Grasses, Sedges, Broad-leaf)", "active": "Bispyribac-sodium 10% SC", "timing": "10–14 DAT (drain water before spray)", "dosePerAcre": "80–100 ml", "waterL": 200, "ecoAlt": "Mechanical rotary weeder", "safety": "Re-flood field 1–2 days after spray.", "estCostAcre": 640},
    {"crop": "Potato", "type": "Pre-emergence", "weeds": "Annual grasses & broad-leaf", "active": "Metribuzin 70% WP", "timing": "Pre-emergence right after planting (<5% shoot)", "dosePerAcre": "120–160 g", "waterL": 200, "ecoAlt": "Earthing-up + straw mulch between ridges", "safety": "Lower dose on sandy soil to avoid tuber phytotoxicity.", "estCostAcre": 490},
    {"crop": "Mustard", "type": "Pre-emergence", "weeds": "Chenopodium, Melilotus, Digera", "active": "Pendimethalin 38.7% CS / Oxadiargyl 6% EC", "timing": "1–3 DAS on well-pulverized moist soil", "dosePerAcre": "350–400 ml", "waterL": 200, "ecoAlt": "Inter-cultivation at 25–30 DAS", "safety": "Uniform spray; avoid overlapping passes.", "estCostAcre": 430},
]


# ---------- Helper: Build Stage-Wise Schedule ----------
def _build_schedule(crop: str, urea_kg: float, p_src_name: str, p_kg: float, mop_kg: float, zn_kg: float, strategy: str):
    if strategy == "organic":
        return [
            {"stage": "Pre-Sowing / Land Prep", "dayOffset": -15, "timing": "15 days before sowing", "application": "Well-decomposed FYM / Vermicompost + Neem Cake incorporated into soil."},
            {"stage": "Basal & Seed Treatment", "dayOffset": 0, "timing": "Day 0 (Sowing)", "application": "Azotobacter / Rhizobium + PSB + Trichoderma viride seed/furrow inoculation."},
            {"stage": "First Bio-Booster", "dayOffset": 21, "timing": "Day 21 (First Irrigation)", "application": "Jeevamrit 200 L/acre applied with irrigation water."},
            {"stage": "Vegetative / Flowering", "dayOffset": 45, "timing": "Day 42–48", "application": "Repeat Jeevamrit + vermiwash foliar nutrition (5%)."},
        ]
    if crop == "Potato":
        return [
            {"stage": "Basal (At Planting)", "dayOffset": 0, "timing": "Day 0", "application": f"Full {p_src_name} ({round(p_kg)} kg) + MOP ({round(mop_kg)} kg) + Zinc ({round(zn_kg)} kg) + 50% Urea ({round(urea_kg * 0.5)} kg)."},
            {"stage": "Earthing-Up Top Dress", "dayOffset": 28, "timing": "Day 25–30", "application": f"Remaining 50% Urea ({round(urea_kg * 0.5)} kg) right before earthing-up & irrigation."},
            {"stage": "Tuber Bulking Support", "dayOffset": 50, "timing": "Day 45–55", "application": "Optional foliar 0.5% Potassium Nitrate / Nano Urea if canopy looks pale."},
        ]
    if crop == "Mustard" or crop == "Chickpea":
        return [
            {"stage": "Basal (At Sowing)", "dayOffset": 0, "timing": "Day 0", "application": f"Full {p_src_name} ({round(p_kg)} kg) + MOP ({round(mop_kg)} kg) + Zinc ({round(zn_kg)} kg) + 50% Urea ({round(urea_kg * 0.5)} kg)."},
            {"stage": "First Irrigation Top-Dress", "dayOffset": 30, "timing": "Day 28–35 (Pre-flowering)", "application": f"Remaining 50% Urea ({round(urea_kg * 0.5)} kg) after irrigation."},
            {"stage": "Siliqua / Pod Development", "dayOffset": 60, "timing": "Day 55–65", "application": "Optional Boron (0.2%) or Nano Urea foliar spray on stressed patches."},
        ]
    return [
        {"stage": "Basal (At Sowing)", "dayOffset": 0, "timing": "Day 0", "application": f"Full {p_src_name} ({round(p_kg)} kg) + MOP ({round(mop_kg)} kg) + Zinc ({round(zn_kg)} kg, separate band) + 1/3 Urea ({round(urea_kg / 3)} kg)."},
        {"stage": "First Top-Dress (CRI / Tillering)", "dayOffset": 21, "timing": "Day 21–25", "application": f"1/3 Urea ({round(urea_kg / 3)} kg) immediately after first irrigation."},
        {"stage": "Second Top-Dress (Active Growth)", "dayOffset": 45, "timing": "Day 42–48", "application": f"Final 1/3 Urea ({round(urea_kg / 3)} kg) OR 1 bottle IFFCO Nano Urea (500 ml/ac foliar)."},
        {"stage": "Panicle / Grain Filling", "dayOffset": 75, "timing": "Day 70–80", "application": "Monitor leaves — optional 0.5% Potash/Boron foliar spray only if deficiency seen."},
    ]


# ---------- API Routes ----------
@router.get("/catalog")
def get_module_d_catalog():
    return {
        "sources": ONLINE_PORTALS,
        "seedVarieties": SEED_VARIETIES,
        "seedTagStandards": SEED_TAG_STANDARDS,
        "chemicalFertilizers": CHEMICAL_FERTILIZERS,
        "organicFertilizers": ORGANIC_FERTILIZERS,
        "pesticides": PESTICIDES,
        "weedicides": WEEDICIDES,
        "cropTargets": CROP_NPK_TARGETS_HA,
        "priceVerifiedNote": "Subsidized MRPs reflect GoI statutory Urea (₹266.50/45kg) & NBS P&K ranges (DAP ₹1,350/50kg, MOP ₹1,700–1,720, SSP ₹400–650, Nano Urea ₹225/500ml). Always confirm printed bag MRP & PoS receipt.",
    }


class SeedRecIn(BaseModel):
    crop: str = "Wheat"
    season: str = "Rabi"
    soilTexture: str = "Loamy"
    waterLevel: str = "Medium"  # Low | Medium | High


@router.post("/seeds/recommend")
def recommend_seeds(payload: SeedRecIn):
    scored = []
    for v in SEED_VARIETIES:
        score = 45
        if v["crop"].lower() == payload.crop.lower():
            score += 35
        if v["season"].lower() == payload.season.lower():
            score += 10
        if any(payload.soilTexture.lower() in s.lower() for s in v["soilFit"]):
            score += 6
        if payload.waterLevel.lower() in v["waterNeed"].lower():
            score += 4
        scored.append({**v, "matchScore": min(99, score)})
    scored.sort(key=lambda x: x["matchScore"], reverse=True)
    return {"recommendations": scored[:5]}


class SeedQualityCheckIn(BaseModel):
    crop: str = "Wheat"
    germinationPct: float
    purityPct: float
    moisturePct: float


@router.post("/seeds/check-quality")
def check_seed_quality(payload: SeedQualityCheckIn):
    # Official IMSCS standards lookup
    std = {"Wheat": (85, 98.0, 12.0), "Paddy": (80, 98.0, 13.0), "Mustard": (80, 98.0, 8.0), "Chickpea": (85, 98.0, 9.0), "Maize": (90, 98.0, 12.0)}
    min_g, min_p, max_m = std.get(payload.crop, (85, 98.0, 12.0))
    issues = []
    if payload.germinationPct < min_g:
        issues.append(f"Germination {payload.germinationPct}% is below IMSCS min {min_g}% — increase seed rate or reject lot.")
    if payload.purityPct < min_p:
        issues.append(f"Physical purity {payload.purityPct}% is below IMSCS min {min_p}% — risk of weed/inert contamination.")
    if payload.moisturePct > max_m:
        issues.append(f"Moisture {payload.moisturePct}% exceeds IMSCS safe limit {max_m}% — dry seed before storage.")
    return {
        "crop": payload.crop,
        "standards": {"minGerminationPct": min_g, "minPurityPct": min_p, "maxMoisturePct": max_m},
        "passed": len(issues) == 0,
        "grade": "IMSCS Certified Pass" if len(issues) == 0 else "Below Standard — Inspect / Replace",
        "issues": issues,
    }


class DosageCalcIn(BaseModel):
    crop: str = "Wheat"
    areaValue: float = 2.0
    areaUnit: str = "acre"  # acre | bigha_up | hectare
    nStatus: str = "Low"  # Low | Medium | High
    pStatus: str = "Medium"
    kStatus: str = "High"
    pSource: str = "DAP"  # DAP | SSP
    strategy: str = "balanced"  # balanced | organic
    includeFymCredit: bool = True
    useNanoUreaSplit: bool = False


@router.post("/fertilizer/calculate")
def calculate_fertilizer_dosage(payload: DosageCalcIn):
    # Convert area to acres and hectares
    if payload.areaUnit == "bigha_up":
        area_acres = payload.areaValue / 1.6
    elif payload.areaUnit == "hectare":
        area_acres = payload.areaValue * 2.47105
    else:
        area_acres = payload.areaValue
    area_ha = area_acres * 0.404686

    base = CROP_NPK_TARGETS_HA.get(payload.crop, CROP_NPK_TARGETS_HA["Wheat"])
    mult = {"Low": 1.25, "Medium": 1.0, "High": 0.75}
    req_n_ha = base["N"] * mult.get(payload.nStatus, 1.0)
    req_p_ha = base["P"] * mult.get(payload.pStatus, 1.0)
    req_k_ha = base["K"] * mult.get(payload.kStatus, 1.0)

    # Subtract FYM organic nutrient credit (~12 kg N, 6 kg P, 12 kg K per ha if well-decomposed 5t/ha)
    if payload.includeFymCredit and payload.strategy == "balanced":
        req_n_ha = max(0.0, req_n_ha - 12.0)
        req_p_ha = max(0.0, req_p_ha - 6.0)
        req_k_ha = max(0.0, req_k_ha - 12.0)

    req_n_total = req_n_ha * area_ha
    req_p_total = req_p_ha * area_ha
    req_k_total = req_k_ha * area_ha

    if payload.strategy == "organic":
        fym_t = round(area_acres * 4.0, 2)
        vermi_t = round(area_acres * 1.0, 2)
        neem_kg = round(area_acres * 100, 1)
        bio_l = round(area_acres * 0.5, 2)
        org_cost = round(fym_t * 800 + vermi_t * 4800 + neem_kg * 18 + area_acres * 630)
        return {
            "crop": payload.crop,
            "strategy": "organic",
            "areaAcres": round(area_acres, 2),
            "areaHa": round(area_ha, 3),
            "targetKgPerHa": {"N": round(req_n_ha), "P": round(req_p_ha), "K": round(req_k_ha)},
            "items": [
                {"name": "Well-Decomposed FYM", "qty": f"{fym_t} tonnes", "bags": "-", "costInr": round(fym_t * 800)},
                {"name": "Vermicompost", "qty": f"{vermi_t} tonnes", "bags": f"{round(vermi_t * 20)} × 50kg", "costInr": round(vermi_t * 4800)},
                {"name": "Neem Cake", "qty": f"{neem_kg} kg", "bags": f"{round(neem_kg / 50, 1)} × 50kg", "costInr": round(neem_kg * 18)},
                {"name": "Bio-Fertilizer Kit (Azoto + PSB + Trichoderma)", "qty": f"{bio_l} L + {round(area_acres)} kg", "bags": "-", "costInr": round(area_acres * 630)},
            ],
            "totalFertCostInr": org_cost,
            "schedule": _build_schedule(payload.crop, 0, "Organic Basal", 0, 0, 0, "organic"),
        }

    # Exact chemical stoichiometry calculation
    if payload.pSource.upper() == "SSP":
        p_kg = req_p_total / 0.16
        n_from_p = 0.0
        p_bag_kg, p_mrp, p_label = 50.0, 525.0, "SSP (16% P₂O₅ + 11% S)"
    else:
        p_kg = req_p_total / 0.46
        n_from_p = p_kg * 0.18
        p_bag_kg, p_mrp, p_label = 50.0, 1350.0, "DAP (18-46-0)"

    remaining_n = max(0.0, req_n_total - n_from_p)
    urea_kg = remaining_n / 0.46
    nano_bottles = 0
    if payload.useNanoUreaSplit and urea_kg >= 22.5:
        nano_bottles = max(1, int(round(area_acres)))
        urea_kg = max(0.0, urea_kg - nano_bottles * 22.5)  # advisory supplement replacement

    mop_kg = req_k_total / 0.60
    zn_kg = base["ZnKgPerAcre"] * area_acres

    p_cost = round((p_kg / p_bag_kg) * p_mrp)
    urea_cost = round((urea_kg / 45.0) * 266.50)
    nano_cost = round(nano_bottles * 225.0)
    mop_cost = round((mop_kg / 50.0) * 1710.0)
    zn_cost = round((zn_kg / 5.0) * 460.0)

    items = [
        {"name": p_label, "qty": f"{round(p_kg, 1)} kg", "bags": f"{round(p_kg / p_bag_kg, 2)} bags (50kg)", "costInr": p_cost},
        {"name": "Neem-Coated Urea (46% N)", "qty": f"{round(urea_kg, 1)} kg", "bags": f"{round(urea_kg / 45.0, 2)} bags (45kg)", "costInr": urea_cost},
        {"name": "MOP Potash (60% K₂O)", "qty": f"{round(mop_kg, 1)} kg", "bags": f"{round(mop_kg / 50.0, 2)} bags (50kg)", "costInr": mop_cost},
        {"name": "Zinc Sulphate 33%", "qty": f"{round(zn_kg, 1)} kg", "bags": f"{round(zn_kg / 5.0, 2)} packs (5kg)", "costInr": zn_cost},
    ]
    if nano_bottles > 0:
        items.append({"name": "IFFCO Nano Urea (500 ml)", "qty": f"{nano_bottles} bottle(s)", "bags": "Foliar @ 4ml/L", "costInr": nano_cost})

    total_cost = p_cost + urea_cost + nano_cost + mop_cost + zn_cost
    return {
        "crop": payload.crop,
        "strategy": "balanced",
        "areaAcres": round(area_acres, 2),
        "areaHa": round(area_ha, 3),
        "targetKgPerHa": {"N": round(req_n_ha), "P": round(req_p_ha), "K": round(req_k_ha)},
        "fymCreditApplied": payload.includeFymCredit,
        "items": items,
        "totalFertCostInr": total_cost,
        "schedule": _build_schedule(payload.crop, urea_kg, payload.pSource.upper(), p_kg, mop_kg, zn_kg, "balanced"),
    }


class PushScheduleIn(BaseModel):
    crop: str
    sowingDate: str  # YYYY-MM-DD
    items: List[dict]


@router.post("/schedule/push-tasks")
def push_schedule_to_calendar(payload: PushScheduleIn, user: sqlite3.Row = Depends(get_current_user)):
    try:
        base_dt = datetime.strptime(payload.sowingDate, "%Y-%m-%d")
    except Exception:
        base_dt = datetime.now()
    c = _conn()
    created = 0
    for item in payload.items:
        offset = int(item.get("dayOffset", 0))
        due = (base_dt + timedelta(days=offset)).strftime("%Y-%m-%d")
        title = f"[{payload.crop}] {item.get('stage', 'Fertilizer')}: {str(item.get('application', ''))[:70]}"
        c.execute(
            "INSERT INTO farm_tasks (id, user_id, title, due_date, done, created_at) VALUES (?, ?, ?, ?, 0, ?)",
            (f"tsk-{secrets.token_hex(4)}", user["id"], title, due, _now_iso()),
        )
        created += 1
    c.commit()
    c.close()
    return {"createdTasks": created, "status": "synced_to_farm_calendar"}


class InputPlanIn(BaseModel):
    crop: str
    variety: str
    areaAcres: float
    strategy: str
    totalCostInr: float
    breakdown: dict


@router.get("/plans")
def list_input_plans(user: sqlite3.Row = Depends(get_current_user)):
    c = _conn()
    rows = c.execute("SELECT * FROM input_plans WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", (user["id"],)).fetchall()
    c.close()
    return {
        "plans": [
            {
                "id": r["id"],
                "crop": r["crop"],
                "variety": r["variety"],
                "areaAcres": r["area_acres"],
                "strategy": r["strategy"],
                "totalCostInr": r["total_cost_inr"],
                "costPerAcre": r["cost_per_acre"],
                "breakdown": json.loads(r["breakdown_json"] or "{}"),
                "createdAt": r["created_at"][:10],
            }
            for r in rows
        ]
    }


@router.post("/plans")
def save_input_plan(payload: InputPlanIn, user: sqlite3.Row = Depends(get_current_user)):
    pid = f"inp-{secrets.token_hex(4)}"
    per_ac = round(payload.totalCostInr / max(0.1, payload.areaAcres), 2)
    c = _conn()
    c.execute(
        "INSERT INTO input_plans (id, user_id, crop, variety, area_acres, strategy, total_cost_inr, cost_per_acre, breakdown_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (pid, user["id"], payload.crop, payload.variety, payload.areaAcres, payload.strategy, payload.totalCostInr, per_ac, json.dumps(payload.breakdown), _now_iso()),
    )
    c.commit()
    c.close()
    return {"id": pid, "status": "saved", "costPerAcre": per_ac}


@router.delete("/plans/{plan_id}")
def delete_input_plan(plan_id: str, user: sqlite3.Row = Depends(get_current_user)):
    c = _conn()
    c.execute("DELETE FROM input_plans WHERE id = ? AND user_id = ?", (plan_id, user["id"]))
    c.commit()
    c.close()
    return {"status": "deleted"}
