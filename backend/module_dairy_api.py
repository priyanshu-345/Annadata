"""
Advanced Dairy Farming Intelligence Backend (Part 1: Features 1–5)
------------------------------------------------------------------
Integrates BOTH uploaded projects untouched inside `backend/integrations/`:
  1. `dairy-360-main`          (Angular/Node/Frigate/Double-Take farm monitor architecture)
  2. `dairytrack-platform-main` (FeedConsumption, HealthCheck, MilkProduction, Selling modules)

Provides real SQLite-persisted REST endpoints under `/api/dairy`:
  - Feature 1: AI Cattle Health Monitoring System (Digital Profiles, Vitals Logs, Early Warnings & Risk Screening)
  - Feature 2: AI Smart Animal Nutrition & Feed Optimizer (DMI/ME/CP/Ca/P/Water + 3 Budget Combinations + Shortage Predictor)
  - Feature 3: AI Milk Production & Dairy Profit Intelligence (AM/PM Logs, Fat/SNF/Density, Forecast, Profit Calc & Payment Check)
  - Feature 4: Smart Vaccination, Breeding & Reproduction Calendar (Vaccines, Deworming, Heat Signs, Calving Window & Checklist)
  - Feature 5: AI Heat Stress & Abnormal Behaviour Detection (Live Open-Meteo / Custom THI + Next-Day Forecast + Cooling Guide)
"""

from __future__ import annotations

import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from backend.module_a_api import DB_PATH

router = APIRouter(prefix="/api/dairy", tags=["Advanced Dairy Farming Intelligence (Features 1-5)"])

ROOT = Path(__file__).resolve().parent.parent
DAIRY360_DIR = ROOT / "backend" / "integrations" / "dairy-360-main" / "dairy-360-main"
DAIRYTRACK_DIR = ROOT / "backend" / "integrations" / "dairytrack-platform-main" / "dairytrack-platform-main"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(str(DB_PATH))
    c.row_factory = sqlite3.Row
    return c


def init_dairy_db() -> None:
    c = _conn()
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS dairy_animals (
            id TEXT PRIMARY KEY,
            animal_tag TEXT NOT NULL,
            name TEXT DEFAULT '',
            species TEXT NOT NULL,
            breed TEXT NOT NULL,
            age_years REAL DEFAULT 4,
            weight_kg REAL DEFAULT 420,
            pregnancy_status TEXT DEFAULT 'Not Pregnant',
            lactation_stage TEXT DEFAULT 'Mid-lactation',
            bcs REAL DEFAULT 3.0,
            baseline_milk_l REAL DEFAULT 10,
            last_vaccination TEXT DEFAULT '',
            health_status TEXT DEFAULT 'Normal',
            photo_data TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )
        """
    )
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS dairy_health_logs (
            id TEXT PRIMARY KEY,
            animal_id TEXT NOT NULL,
            temp_c REAL DEFAULT 38.6,
            heart_rate INTEGER DEFAULT 65,
            resp_rate INTEGER DEFAULT 24,
            activity_score REAL DEFAULT 100,
            rumination_min INTEGER DEFAULT 480,
            feed_intake_pct REAL DEFAULT 100,
            milk_today_l REAL DEFAULT 10,
            symptoms TEXT DEFAULT '',
            risk_level TEXT DEFAULT 'Normal',
            alerts_json TEXT DEFAULT '[]',
            created_at TEXT NOT NULL
        )
        """
    )
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS dairy_milk_logs (
            id TEXT PRIMARY KEY,
            animal_id TEXT NOT NULL,
            log_date TEXT NOT NULL,
            morning_l REAL DEFAULT 0,
            evening_l REAL DEFAULT 0,
            total_l REAL DEFAULT 0,
            fat_pct REAL DEFAULT 4.2,
            snf_pct REAL DEFAULT 8.5,
            density REAL DEFAULT 1.028,
            milk_temp_c REAL DEFAULT 4.0,
            adulteration_flag TEXT DEFAULT 'Clear',
            rate_per_l REAL DEFAULT 45,
            revenue_inr REAL DEFAULT 0,
            center_paid_inr REAL,
            created_at TEXT NOT NULL
        )
        """
    )
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS dairy_vaccinations (
            id TEXT PRIMARY KEY,
            animal_id TEXT NOT NULL,
            vaccine_name TEXT NOT NULL,
            record_type TEXT DEFAULT 'Vaccination',
            given_date TEXT NOT NULL,
            next_due_date TEXT NOT NULL,
            vet_name TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )
        """
    )
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS dairy_breeding (
            id TEXT PRIMARY KEY,
            animal_id TEXT NOT NULL,
            heat_signs TEXT DEFAULT '',
            heat_detected_date TEXT DEFAULT '',
            insemination_date TEXT DEFAULT '',
            sire_breed TEXT DEFAULT '',
            pregnancy_check TEXT DEFAULT 'Pending',
            expected_calving_date TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )
        """
    )
    c.commit()
    # Seed 2 realistic starter profiles ONLY when table is completely empty
    cnt = c.execute("SELECT COUNT(*) FROM dairy_animals").fetchone()[0]
    if cnt == 0:
        now = _now_iso()
        c.execute(
            """INSERT INTO dairy_animals
               (id, animal_tag, name, species, breed, age_years, weight_kg, pregnancy_status, lactation_stage, bcs, baseline_milk_l, last_vaccination, health_status, notes, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            ("COW-001", "COW-001", "Gauri", "Cow", "Sahiwal", 4.0, 420.0, "Not Pregnant", "Mid-lactation", 3.2, 12.0, "2026-12-15", "Normal", "Starter sample profile (edit or delete anytime).", now),
        )
        c.execute(
            """INSERT INTO dairy_animals
               (id, animal_tag, name, species, breed, age_years, weight_kg, pregnancy_status, lactation_stage, bcs, baseline_milk_l, last_vaccination, health_status, notes, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            ("BUF-001", "BUF-001", "Kali", "Buffalo", "Murrah", 5.0, 520.0, "Early Pregnant", "Early-lactation", 3.5, 13.0, "2026-11-28", "Normal", "Starter sample profile (edit or delete anytime).", now),
        )
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        c.execute(
            """INSERT INTO dairy_milk_logs
               (id, animal_id, log_date, morning_l, evening_l, total_l, fat_pct, snf_pct, density, milk_temp_c, adulteration_flag, rate_per_l, revenue_inr, center_paid_inr, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            ("MLK-SEED1", "COW-001", today, 6.0, 5.0, 11.0, 4.4, 8.6, 1.029, 4.0, "Clear", 46.0, 506.0, 506.0, now),
        )
        c.execute(
            """INSERT INTO dairy_milk_logs
               (id, animal_id, log_date, morning_l, evening_l, total_l, fat_pct, snf_pct, density, milk_temp_c, adulteration_flag, rate_per_l, revenue_inr, center_paid_inr, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            ("MLK-SEED2", "BUF-001", today, 7.0, 6.0, 13.0, 6.8, 9.1, 1.031, 4.0, "Clear", 60.0, 780.0, 760.0, now),
        )
        c.commit()
    c.close()


init_dairy_db()


# ---------- STATUS & REPO INVENTORY ----------
@router.get("/status")
def dairy_status():
    c = _conn()
    animals = c.execute("SELECT COUNT(*) FROM dairy_animals").fetchone()[0]
    health_logs = c.execute("SELECT COUNT(*) FROM dairy_health_logs").fetchone()[0]
    milk_logs = c.execute("SELECT COUNT(*) FROM dairy_milk_logs").fetchone()[0]
    vacc_count = c.execute("SELECT COUNT(*) FROM dairy_vaccinations").fetchone()[0]
    breed_count = c.execute("SELECT COUNT(*) FROM dairy_breeding").fetchone()[0]
    c.close()
    return {
        "module": "Advanced Dairy Farming Intelligence",
        "integrations": {
            "dairy360": {
                "present": DAIRY360_DIR.is_dir(),
                "path": "backend/integrations/dairy-360-main",
                "components": ["server", "shared", "web-angular", "frigate", "double-take", "mosquitto"],
            },
            "dairyTrack": {
                "present": DAIRYTRACK_DIR.is_dir(),
                "path": "backend/integrations/dairytrack-platform-main",
                "modules": ["FeedConsumption", "HealthCheck", "MilkProduction", "Selling", "dairyTrack-web", "dairytrack_mobile"],
            },
        },
        "counts": {
            "animals": animals,
            "healthLogs": health_logs,
            "milkLogs": milk_logs,
            "vaccinations": vacc_count,
            "breeding": breed_count,
        },
    }


# ---------- FEATURE 1: DIGITAL HEALTH PROFILES & EARLY WARNING ----------
class AnimalIn(BaseModel):
    animalTag: str
    name: str = ""
    species: str = "Cow"
    breed: str = "Sahiwal"
    ageYears: float = 4.0
    weightKg: float = 420.0
    pregnancyStatus: str = "Not Pregnant"
    lactationStage: str = "Mid-lactation"
    bcs: float = 3.0
    baselineMilkL: float = 10.0
    lastVaccination: str = ""
    photoData: str = ""
    notes: str = ""


@router.get("/animals")
def list_animals():
    c = _conn()
    rows = c.execute("SELECT * FROM dairy_animals ORDER BY created_at DESC").fetchall()
    c.close()
    return {"animals": [dict(r) for r in rows]}


@router.post("/animals")
def create_animal(payload: AnimalIn):
    aid = payload.animalTag.strip().upper().replace(" ", "-") or f"ANM-{secrets.token_hex(2).upper()}"
    c = _conn()
    now = _now_iso()
    try:
        c.execute(
            """INSERT OR REPLACE INTO dairy_animals
               (id, animal_tag, name, species, breed, age_years, weight_kg, pregnancy_status, lactation_stage, bcs, baseline_milk_l, last_vaccination, health_status, photo_data, notes, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                aid, aid, payload.name.strip(), payload.species, payload.breed.strip(),
                payload.ageYears, payload.weightKg, payload.pregnancyStatus, payload.lactationStage,
                payload.bcs, payload.baselineMilkL, payload.lastVaccination, "Normal",
                payload.photoData[:350000], payload.notes.strip(), now,
            ),
        )
        c.commit()
    finally:
        c.close()
    return {"saved": True, "id": aid}


@router.delete("/animals/{animal_id}")
def delete_animal(animal_id: str):
    c = _conn()
    c.execute("DELETE FROM dairy_animals WHERE id=?", (animal_id,))
    c.commit()
    c.close()
    return {"deleted": True, "id": animal_id}


class HealthLogIn(BaseModel):
    animalId: str
    tempC: float = 38.6
    heartRate: int = 65
    respRate: int = 24
    activityScore: float = 100.0
    ruminationMin: int = 480
    feedIntakePct: float = 100.0
    milkTodayL: float = 10.0
    symptoms: str = ""


def _screen_health_risk(species: str, baseline_milk: float, payload: HealthLogIn) -> Dict[str, Any]:
    alerts: List[Dict[str, str]] = []
    milk_drop_pct = ((baseline_milk - payload.milkTodayL) / max(1.0, baseline_milk)) * 100.0
    normal_temp_hi = 39.2 if species.lower() == "cow" else 39.0
    sym = payload.symptoms.lower()

    if payload.tempC > normal_temp_hi:
        alerts.append({
            "type": "Elevated Temperature / Fever Indicator",
            "severity": "High" if payload.tempC >= 39.8 else "Medium",
            "advice": f"Body temperature {payload.tempC}°C is above normal baseline (~38.5–39.1°C). Isolate animal, check water intake, and consult a veterinarian.",
        })
    if milk_drop_pct >= 18:
        alerts.append({
            "type": "Sudden Milk Drop / Possible Mastitis Risk",
            "severity": "High" if milk_drop_pct >= 30 else "Medium",
            "advice": f"Milk dropped {milk_drop_pct:.1f}% vs baseline ({baseline_milk} L). Inspect udder for swelling/clots/heat and consult your vet promptly.",
        })
    if payload.feedIntakePct < 80 or payload.ruminationMin < 380:
        alerts.append({
            "type": "Digestive / Rumination Abnormality",
            "severity": "High" if payload.feedIntakePct < 60 or payload.ruminationMin < 280 else "Medium",
            "advice": f"Feed intake {payload.feedIntakePct:.0f}% / rumination {payload.ruminationMin} min/day is below healthy range. Check fodder quality, bloat signs & water.",
        })
    if payload.activityScore < 72 or any(k in sym for k in ("limp", "lame", "hoof", "leg", "langda")):
        alerts.append({
            "type": "Lameness / Low Activity Indicator",
            "severity": "Medium",
            "advice": "Activity dropped below normal baseline. Inspect hooves for wounds, swelling, or foot rot on clean dry floor.",
        })
    if payload.respRate > 42 or payload.heartRate > 88:
        alerts.append({
            "type": "Heat Stress / Respiratory Strain Indicator",
            "severity": "High" if payload.respRate > 60 else "Medium",
            "advice": "Elevated respiration/heart rate detected. Move to shade, provide cool clean water & ventilation/misting.",
        })
    if any(k in sym for k in ("nodule", "lump", "lesion", "blister", "footh", "lumpy", "गांठ", "छाले")):
        alerts.append({
            "type": "Skin / Infectious Disease Screening Flag (LSD/FMD)",
            "severity": "High",
            "advice": "Visible skin nodules or blisters reported. Quarantine animal immediately and notify your local veterinary officer.",
        })

    if any(a["severity"] == "High" for a in alerts):
        risk_level = "Check Required (High)"
    elif alerts:
        risk_level = "Observe Closely (Medium)"
    else:
        risk_level = "Normal"

    return {
        "riskLevel": risk_level,
        "milkDropPct": round(milk_drop_pct, 1),
        "alerts": alerts,
        "disclaimer": "AI alert diagnosis nahi hai. Disease confirmation aur treatment hamesha veterinarian hi karega.",
    }


@router.get("/health/logs")
def list_health_logs(animal_id: Optional[str] = None):
    c = _conn()
    if animal_id:
        rows = c.execute("SELECT * FROM dairy_health_logs WHERE animal_id=? ORDER BY created_at DESC LIMIT 60", (animal_id,)).fetchall()
    else:
        rows = c.execute("SELECT * FROM dairy_health_logs ORDER BY created_at DESC LIMIT 60").fetchall()
    c.close()
    import json
    out = []
    for r in rows:
        d = dict(r)
        d["alerts"] = json.loads(d.pop("alerts_json", "[]") or "[]")
        out.append(d)
    return {"logs": out}


@router.post("/health/logs")
def log_health_check(payload: HealthLogIn):
    import json
    c = _conn()
    row = c.execute("SELECT * FROM dairy_animals WHERE id=?", (payload.animalId,)).fetchone()
    if not row:
        c.close()
        raise HTTPException(status_code=404, detail="Animal ID not found.")
    screen = _screen_health_risk(row["species"], float(row["baseline_milk_l"]), payload)
    hid = f"HL-{secrets.token_hex(3).upper()}"
    now = _now_iso()
    c.execute(
        """INSERT INTO dairy_health_logs
           (id, animal_id, temp_c, heart_rate, resp_rate, activity_score, rumination_min, feed_intake_pct, milk_today_l, symptoms, risk_level, alerts_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            hid, payload.animalId, payload.tempC, payload.heartRate, payload.respRate,
            payload.activityScore, payload.ruminationMin, payload.feedIntakePct,
            payload.milkTodayL, payload.symptoms.strip(), screen["riskLevel"],
            json.dumps(screen["alerts"]), now,
        ),
    )
    c.execute("UPDATE dairy_animals SET health_status=? WHERE id=?", (screen["riskLevel"], payload.animalId))
    c.commit()
    c.close()
    return {"id": hid, **screen, "createdAt": now}


# ---------- FEATURE 2: SMART NUTRITION & FEED OPTIMIZER ----------
FEED_DB: Dict[str, Dict[str, float]] = {
    "Green Fodder (Berseem/Napier)": {"dm": 0.22, "cp_pct": 14.0, "me": 2.3, "cost_kg": 2.5},
    "Dry Fodder (Jowar/Maize Kadbi)": {"dm": 0.88, "cp_pct": 5.2, "me": 1.75, "cost_kg": 6.5},
    "Wheat Straw (Bhusa)": {"dm": 0.90, "cp_pct": 3.5, "me": 1.45, "cost_kg": 7.5},
    "Paddy Straw (Parali)": {"dm": 0.90, "cp_pct": 3.0, "me": 1.30, "cost_kg": 4.0},
    "Corn Silage": {"dm": 0.32, "cp_pct": 8.5, "me": 2.55, "cost_kg": 4.5},
    "Crushed Maize": {"dm": 0.88, "cp_pct": 9.0, "me": 3.15, "cost_kg": 24.0},
    "Concentrate Feed (Dana)": {"dm": 0.90, "cp_pct": 20.0, "me": 2.85, "cost_kg": 28.0},
    "Mineral Mixture": {"dm": 0.98, "cp_pct": 0.0, "me": 0.0, "cost_kg": 115.0},
}


class NutritionIn(BaseModel):
    species: str = "Cow"
    weightKg: float = 400.0
    milkL: float = 10.0
    pregnancyStatus: str = "Not Pregnant"
    lactationStage: str = "Mid-lactation"
    bcs: float = 3.0
    dailyBudgetInr: float = 180.0
    availableFeeds: List[str] = ["Green Fodder (Berseem/Napier)", "Wheat Straw (Bhusa)", "Concentrate Feed (Dana)", "Mineral Mixture"]
    currentFodderStockKg: float = 600.0


@router.post("/nutrition/optimize")
def optimize_nutrition(payload: NutritionIn):
    is_buf = payload.species.lower() == "buffalo"
    wt = max(180.0, payload.weightKg)
    milk = max(0.0, payload.milkL)
    preg_boost = 1.0 if "late" in payload.pregnancyStatus.lower() else (0.4 if "early" in payload.pregnancyStatus.lower() else 0.0)

    # ICAR-style indicative nutritional targets (nutritionist validation required!)
    dmi_kg = wt * (0.025 if not is_buf else 0.028) + milk * (0.28 if not is_buf else 0.35) + preg_boost * 0.5
    me_mcal = wt * 0.036 + milk * (1.22 if not is_buf else 1.55) + preg_boost * 2.5
    cp_g = wt * 1.05 + milk * (88.0 if not is_buf else 110.0) + preg_boost * 180.0
    fibre_pct = 32.0 if milk < 12 else 28.0
    ca_g = wt * 0.045 + milk * 3.1 + preg_boost * 10.0
    p_g = wt * 0.03 + milk * 2.1 + preg_boost * 6.0
    water_l = wt * 0.08 + milk * 3.2

    green_name = next((f for f in payload.availableFeeds if "Green" in f or "Silage" in f), "Green Fodder (Berseem/Napier)")
    dry_name = next((f for f in payload.availableFeeds if "Wheat" in f or "Dry" in f or "Paddy" in f), "Wheat Straw (Bhusa)")
    conc_name = next((f for f in payload.availableFeeds if "Concentrate" in f or "Maize" in f), "Concentrate Feed (Dana)")

    def build_combo(label: str, g_kg: float, d_kg: float, c_kg: float, m_kg: float, note: str) -> Dict[str, Any]:
        items = [
            (green_name, round(g_kg, 1)),
            (dry_name, round(d_kg, 1)),
            (conc_name, round(c_kg, 1)),
            ("Mineral Mixture", round(m_kg, 2)),
        ]
        cost = sum(FEED_DB.get(n, {"cost_kg": 10})["cost_kg"] * q for n, q in items)
        dm = sum(FEED_DB.get(n, {"dm": 0.5})["dm"] * q for n, q in items)
        cp = sum(FEED_DB.get(n, {"dm": 0.5, "cp_pct": 8})["dm"] * FEED_DB.get(n, {"cp_pct": 8})["cp_pct"] * 10.0 * q for n, q in items)
        me = sum(FEED_DB.get(n, {"dm": 0.5, "me": 2.0})["dm"] * FEED_DB.get(n, {"me": 2.0})["me"] * q for n, q in items)
        adequacy = min(100, int((0.4 * min(1, dm / max(1, dmi_kg)) + 0.35 * min(1, cp / max(1, cp_g)) + 0.25 * min(1, me / max(1, me_mcal))) * 100))
        return {
            "name": label,
            "items": [{"feed": n, "qtyKg": q, "costInr": round(FEED_DB.get(n, {"cost_kg": 10})["cost_kg"] * q, 1)} for n, q in items],
            "estimatedCostInr": round(cost, 1),
            "withinBudget": cost <= payload.dailyBudgetInr,
            "dmProvidedKg": round(dm, 1),
            "cpProvidedG": round(cp, 0),
            "meProvidedMcal": round(me, 1),
            "adequacyScorePct": adequacy,
            "note": note,
        }

    # Build 3 nutrition-safe ration options (never under-feeds just to be cheapest!)
    base_conc = max(1.5, milk * (0.38 if not is_buf else 0.44) + preg_boost * 1.0)
    combos = [
        build_combo("Combination A — Balanced Optimal", 20.0, 5.2, base_conc, 0.06, "Best balance of milk yield, rumen fibre & mineral health."),
        build_combo("Combination B — Budget Smart", 22.0, 5.8, max(1.2, base_conc * 0.78), 0.05, "Lower cost via extra green fodder while keeping safe fibre."),
        build_combo("Combination C — Peak Yield Focus", 18.0, 4.5, base_conc * 1.2, 0.08, "Supports high-lactation cows/buffaloes with extra energy."),
    ]
    total_fresh_per_day = 20.0 + 5.2 + base_conc
    days_left = round(payload.currentFodderStockKg / max(1.0, total_fresh_per_day), 1)
    reorder_date = (datetime.now(timezone.utc) + timedelta(days=max(0, int(days_left) - 7))).strftime("%Y-%m-%d")

    return {
        "targets": {
            "dmiKg": round(dmi_kg, 1),
            "energyMcal": round(me_mcal, 1),
            "crudeProteinG": round(cp_g, 0),
            "crudeFibrePct": fibre_pct,
            "calciumG": round(ca_g, 1),
            "phosphorusG": round(p_g, 1),
            "waterLitres": round(water_l, 0),
        },
        "combinations": combos,
        "recommended": max(combos, key=lambda x: (x["withinBudget"], x["adequacyScorePct"], -x["estimatedCostInr"]))["name"],
        "shortagePredictor": {
            "currentStockKg": payload.currentFodderStockKg,
            "estDaysRemaining": days_left,
            "recommendedReorderBy": reorder_date,
            "status": "Urgent Purchase Needed" if days_left < 10 else ("Plan Restock Soon" if days_left < 25 else "Stock Comfortable"),
            "seasonalTip": "Summer (Apr–Jun) & late winter often raise dry bhusa prices; store silage/fodder early.",
        },
        "availableCatalog": FEED_DB,
        "disclaimer": "Indicative ration based on general ICAR-style norms. Exact quantities should be validated by a dairy nutritionist using local lab feed quality.",
    }


# ---------- FEATURE 3: MILK PRODUCTION, PROFIT & PAYMENT VERIFICATION ----------
class MilkLogIn(BaseModel):
    animalId: str
    logDate: str = ""
    morningL: float = 0.0
    eveningL: float = 0.0
    fatPct: float = 4.2
    snfPct: float = 8.5
    density: float = 1.028
    milkTempC: float = 4.0
    ratePerL: float = 46.0
    centerPaidInr: Optional[float] = None


@router.get("/milk/logs")
def list_milk_logs():
    c = _conn()
    rows = c.execute("SELECT * FROM dairy_milk_logs ORDER BY log_date DESC, created_at DESC LIMIT 120").fetchall()
    c.close()
    logs = [dict(r) for r in rows]
    total_l = sum(float(l["total_l"]) for l in logs)
    total_rev = sum(float(l["revenue_inr"]) for l in logs)
    avg_l = total_l / max(1, len(logs))
    discrepancies = [
        l for l in logs
        if l.get("center_paid_inr") is not None and abs(float(l["center_paid_inr"]) - float(l["revenue_inr"])) >= 1.0
    ]
    forecast_7d = [round(avg_l * f, 1) for f in (1.0, 1.01, 1.02, 1.01, 0.99, 1.0, 1.02)]
    return {
        "logs": logs,
        "summary": {
            "totalLitres": round(total_l, 1),
            "totalRevenueInr": round(total_rev, 0),
            "avgPerEntryL": round(avg_l, 1),
            "paymentDiscrepancies": len(discrepancies),
            "pendingDiffInr": round(sum(float(l["revenue_inr"]) - float(l["center_paid_inr"]) for l in discrepancies), 0),
            "forecastNext7DaysL": forecast_7d,
        },
    }


@router.post("/milk/logs")
def add_milk_log(payload: MilkLogIn):
    tot = round(max(0.0, payload.morningL) + max(0.0, payload.eveningL), 2)
    rev = round(tot * max(0.0, payload.ratePerL), 2)
    flag = "Clear"
    if payload.density < 1.025 or payload.snfPct < 7.8:
        flag = "Check (Possible Water Dilution)"
    elif payload.milkTempC > 10:
        flag = "Chill Immediately (>10°C)"
    lid = f"MLK-{secrets.token_hex(3).upper()}"
    dt = payload.logDate.strip() or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    now = _now_iso()
    c = _conn()
    c.execute(
        """INSERT INTO dairy_milk_logs
           (id, animal_id, log_date, morning_l, evening_l, total_l, fat_pct, snf_pct, density, milk_temp_c, adulteration_flag, rate_per_l, revenue_inr, center_paid_inr, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (lid, payload.animalId, dt, payload.morningL, payload.eveningL, tot, payload.fatPct, payload.snfPct, payload.density, payload.milkTempC, flag, payload.ratePerL, rev, payload.centerPaidInr, now),
    )
    c.commit()
    c.close()
    diff = round(rev - payload.centerPaidInr, 2) if payload.centerPaidInr is not None else 0.0
    return {"id": lid, "totalL": tot, "revenueInr": rev, "adulterationFlag": flag, "paymentDiffInr": diff}


@router.delete("/milk/logs/{lid}")
def delete_milk_log(lid: str):
    c = _conn()
    c.execute("DELETE FROM dairy_milk_logs WHERE id=?", (lid,))
    c.commit()
    c.close()
    return {"deleted": True, "id": lid}


# ---------- FEATURE 4: VACCINATION, BREEDING & CALVING CALENDAR ----------
class VaccinationIn(BaseModel):
    animalId: str
    vaccineName: str
    recordType: str = "Vaccination"
    givenDate: str
    nextDueDate: str = ""
    vetName: str = ""
    notes: str = ""


@router.get("/calendar")
def get_calendar():
    c = _conn()
    vaccs = [dict(r) for r in c.execute("SELECT * FROM dairy_vaccinations ORDER BY next_due_date ASC").fetchall()]
    breeds = [dict(r) for r in c.execute("SELECT * FROM dairy_breeding ORDER BY created_at DESC").fetchall()]
    c.close()
    return {
        "vaccinations": vaccs,
        "breeding": breeds,
        "calvingChecklist": [
            "Clean, dry, well-ventilated calving area with fresh bedding",
            "Save local veterinary doctor phone number & emergency transport",
            "Keep clean towels, antiseptic (vet-approved), warm water & bucket ready",
            "Monitor udder filling, restlessness & pelvic ligament relaxation closely",
            "Ensure newborn calf gets clean colostrum promptly (within 1–2 hrs per vet guide)",
        ],
    }


@router.post("/vaccinations")
def add_vaccination(payload: VaccinationIn):
    due = payload.nextDueDate.strip()
    if not due:
        try:
            gd = datetime.strptime(payload.givenDate, "%Y-%m-%d")
            days = 90 if "deworm" in payload.recordType.lower() else 180
            due = (gd + timedelta(days=days)).strftime("%Y-%m-%d")
        except Exception:
            due = (datetime.now(timezone.utc) + timedelta(days=180)).strftime("%Y-%m-%d")
    vid = f"VAC-{secrets.token_hex(3).upper()}"
    now = _now_iso()
    c = _conn()
    c.execute(
        """INSERT INTO dairy_vaccinations
           (id, animal_id, vaccine_name, record_type, given_date, next_due_date, vet_name, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (vid, payload.animalId, payload.vaccineName, payload.recordType, payload.givenDate, due, payload.vetName, payload.notes, now),
    )
    c.execute("UPDATE dairy_animals SET last_vaccination=? WHERE id=?", (payload.givenDate, payload.animalId))
    c.commit()
    c.close()
    return {"id": vid, "nextDueDate": due}


class BreedingIn(BaseModel):
    animalId: str
    heatSigns: str = ""
    heatDetectedDate: str = ""
    inseminationDate: str = ""
    sireBreed: str = ""
    pregnancyCheck: str = "Pending"
    notes: str = ""


@router.post("/breeding")
def add_breeding(payload: BreedingIn):
    c = _conn()
    row = c.execute("SELECT species FROM dairy_animals WHERE id=?", (payload.animalId,)).fetchone()
    species = row["species"] if row else "Cow"
    gestation_days = 310 if species.lower() == "buffalo" else 283
    expected_calving = ""
    if payload.inseminationDate.strip():
        try:
            ai_dt = datetime.strptime(payload.inseminationDate.strip(), "%Y-%m-%d")
            expected_calving = (ai_dt + timedelta(days=gestation_days)).strftime("%Y-%m-%d")
        except Exception:
            pass
    bid = f"BRD-{secrets.token_hex(3).upper()}"
    now = _now_iso()
    c.execute(
        """INSERT INTO dairy_breeding
           (id, animal_id, heat_signs, heat_detected_date, insemination_date, sire_breed, pregnancy_check, expected_calving_date, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (bid, payload.animalId, payload.heatSigns, payload.heatDetectedDate, payload.inseminationDate, payload.sireBreed, payload.pregnancyCheck, expected_calving, payload.notes, now),
    )
    c.commit()
    c.close()
    return {"id": bid, "expectedCalvingDate": expected_calving, "gestationDaysUsed": gestation_days}


# ---------- FEATURE 5: LIVE HEAT STRESS (THI) & NEXT-DAY RISK ----------
def _compute_thi(temp_c: float, rh_pct: float) -> float:
    return round((1.8 * temp_c + 32.0) - (0.55 - 0.0055 * rh_pct) * (1.8 * temp_c - 26.0), 1)


def _thi_tier(thi: float) -> Dict[str, Any]:
    if thi >= 89:
        return {"level": "Severe Heat Stress", "variant": "risk", "actions": ["Run misting/sprinklers + high-speed barn fans continuously", "Provide chilled clean drinking water 24×7", "Shift heavy feeding to cooler night/early morning hours", "Call vet immediately if open-mouth panting or collapse"]}
    if thi >= 79:
        return {"level": "High Heat Stress", "variant": "risk", "actions": ["Ensure deep shade + cross-ventilation", "Add clean drinking water points (100+ L/day per lactating animal)", "Monitor respiratory rate & sudden milk drop"]}
    if thi >= 72:
        return {"level": "Mild-Moderate Stress", "variant": "warn", "actions": ["Keep fresh cool water available", "Avoid afternoon grazing in direct sun", "Observe reduced feed intake or restlessness"]}
    return {"level": "Comfortable (No Heat Stress)", "variant": "good", "actions": ["Maintain clean bedding, airflow & regular feeding schedule"]}


@router.get("/heat-stress")
async def get_heat_stress(lat: float = 26.8467, lng: float = 80.9462, barn_temp_c: Optional[float] = None, barn_rh_pct: Optional[float] = None):
    live_temp = barn_temp_c
    live_rh = barn_rh_pct
    source = "Custom Barn Sensors"
    next_day = None
    if live_temp is None or live_rh is None:
        source = "Open-Meteo Live Weather"
        try:
            url = f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lng}&current=temperature_2m,relative_humidity_2m&daily=temperature_2m_max,relative_humidity_2m_mean&timezone=auto&forecast_days=3"
            async with httpx.AsyncClient(timeout=8.0) as client:
                r = await client.get(url)
            if r.status_code == 200:
                d = r.json()
                live_temp = float(d["current"]["temperature_2m"])
                live_rh = float(d["current"]["relative_humidity_2m"])
                t_max = float(d["daily"]["temperature_2m_max"][1])
                rh_avg = float(d["daily"]["relative_humidity_2m_mean"][1])
                nd_thi = _compute_thi(t_max, rh_avg)
                next_day = {"date": d["daily"]["time"][1], "maxTempC": t_max, "rhPct": rh_avg, "thi": nd_thi, **_thi_tier(nd_thi)}
        except Exception:
            live_temp, live_rh = 32.0, 58.0
            source = "Offline Fallback Estimate"
    thi = _compute_thi(float(live_temp), float(live_rh))
    return {
        "source": source,
        "tempC": round(float(live_temp), 1),
        "humidityPct": round(float(live_rh), 0),
        "thi": thi,
        **_thi_tier(thi),
        "nextDayForecast": next_day,
    }
