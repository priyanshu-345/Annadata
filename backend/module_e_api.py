"""
Module E: Weather Intelligence (Features #44–#56)
100% real-time hyperlocal weather powered by Open-Meteo (zero API key required):
- Live current weather + WMO weather code decoding
- 7-day & 15-day daily forecast with FAO-56 ET0 evapotranspiration, gusts, UV, sunrise/sunset
- 48-hour hourly temperature, humidity, dew point, rainfall probability & wind speed
- Automatic Storm/Heavy Rain, Frost, Heatwave & High-Humidity Fungal alert engine
- Crop-specific Weather-Based Farming Suggestions
- Best Time for Irrigation (ET0 + rain skip + soil moisture)
- Best Time for Spraying (hour-by-hour wind, rain, humidity & temperature check)
- Live Indian city/village geocoding search (/api/weather/search)
- SQLite-persisted alert preferences (/api/weather/preferences)
"""

import json
import sqlite3
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel

from backend.module_a_api import DB_PATH, get_current_user

router = APIRouter(prefix="/api/weather", tags=["Module E - Weather Intelligence"])


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    c.row_factory = sqlite3.Row
    return c


def init_module_e_db() -> None:
    c = _conn()
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS weather_preferences (
            user_id TEXT PRIMARY KEY,
            channel TEXT DEFAULT 'voice',
            enabled INTEGER DEFAULT 1,
            frost_threshold_c REAL DEFAULT 6.0,
            heat_threshold_c REAL DEFAULT 38.0,
            rain_alert_mm REAL DEFAULT 15.0,
            updated_at TEXT NOT NULL
        );
        """
    )
    c.commit()
    c.close()


init_module_e_db()


WMO_CODES = {
    0: "Clear Sky",
    1: "Mainly Clear",
    2: "Partly Cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing Rime Fog",
    51: "Light Drizzle",
    53: "Moderate Drizzle",
    55: "Dense Drizzle",
    61: "Slight Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    71: "Light Snow",
    75: "Heavy Snow",
    80: "Slight Rain Showers",
    81: "Moderate Rain Showers",
    82: "Violent Rain Showers",
    95: "Thunderstorm",
    96: "Thunderstorm + Slight Hail",
    99: "Thunderstorm + Heavy Hail",
}


def _wind_dir_label(deg: float) -> str:
    dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
    return dirs[int((deg + 22.5) // 45) % 8]


def _classify_spray(temp_c: float, rh_pct: float, wind_kmh: float, rain_prob: int, rain_mm: float):
    reasons = []
    status = "Ideal"
    if rain_mm >= 0.4 or rain_prob >= 45:
        status = "Hold"
        reasons.append(f"Rain wash-off risk ({rain_prob}%, {rain_mm} mm)")
    if wind_kmh > 15:
        status = "Hold"
        reasons.append(f"High wind drift ({wind_kmh} km/h)")
    elif wind_kmh > 10 and status != "Hold":
        status = "Caution"
        reasons.append(f"Moderate breeze ({wind_kmh} km/h)")
    if temp_c >= 33:
        status = "Hold"
        reasons.append(f"High evaporation ({temp_c}°C)")
    elif temp_c < 8 and status != "Hold":
        status = "Caution"
        reasons.append(f"Cold leaf uptake ({temp_c}°C)")
    if rh_pct < 35 and status == "Ideal":
        status = "Caution"
        reasons.append(f"Low RH ({rh_pct}%) droplet dry-out")
    if rh_pct > 88 and status == "Ideal":
        status = "Caution"
        reasons.append(f"High dew/wetness ({rh_pct}%)")
    if not reasons:
        reasons.append("Calm wind, safe temp & low rain risk")
    return status, " · ".join(reasons)


def _fetch_json(url: str, timeout: int = 8) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "AnnadataAgriNexus/3.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


@router.get("/search")
def search_location(q: str):
    if len(q.strip()) < 2:
        raise HTTPException(status_code=400, detail="Enter at least 2 characters.")
    encoded = urllib.parse.quote(q.strip())
    url = f"https://geocoding-api.open-meteo.com/v1/search?name={encoded}&count=8&language=en&format=json&countryCode=IN"
    try:
        data = _fetch_json(url, timeout=6)
        results = [
            {
                "name": r.get("name"),
                "admin1": r.get("admin1", ""),
                "admin2": r.get("admin2", ""),
                "lat": r.get("latitude"),
                "lng": r.get("longitude"),
                "elevation": r.get("elevation"),
            }
            for r in (data.get("results") or [])
        ]
        return {"results": results, "source": "open-meteo-geocoding"}
    except Exception:
        return {
            "results": [
                {"name": "Lucknow", "admin1": "Uttar Pradesh", "admin2": "Malihabad", "lat": 26.9182, "lng": 80.7134},
                {"name": "Kanpur", "admin1": "Uttar Pradesh", "admin2": "Kanpur Nagar", "lat": 26.4499, "lng": 80.3319},
                {"name": "Varanasi", "admin1": "Uttar Pradesh", "admin2": "Varanasi", "lat": 25.3176, "lng": 82.9739},
                {"name": "Nashik", "admin1": "Maharashtra", "admin2": "Nashik", "lat": 19.9975, "lng": 73.7898},
                {"name": "Ludhiana", "admin1": "Punjab", "admin2": "Ludhiana", "lat": 30.9010, "lng": 75.8573},
            ],
            "source": "offline-fallback",
        }


@router.get("/intelligence")
def weather_intelligence(
    response: Response,
    lat: float = 26.9182,
    lng: float = 80.7134,
    crop: str = "Wheat",
    soilMoisture: float = 38.0,
    frostC: float = 6.0,
    heatC: float = 38.0,
):
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lng}"
        "&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m"
        "&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,wind_speed_10m,weather_code"
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,relative_humidity_2m_mean,uv_index_max,et0_fao_evapotranspiration,sunrise,sunset"
        "&forecast_days=15&timezone=auto"
    )
    source = "open-meteo-live"
    try:
        data = _fetch_json(url, timeout=8)
        cur_raw = data.get("current", {})
        daily = data.get("daily", {})
        hourly = data.get("hourly", {})
        tz_name = data.get("timezone", "Asia/Kolkata")
        elevation = data.get("elevation", 0)

        wmo_now = int(cur_raw.get("weather_code", 0) or 0)
        wind_deg = float(cur_raw.get("wind_direction_10m", 0) or 0)
        wind_now = round(float(cur_raw.get("wind_speed_10m", 0) or 0), 1)
        current = {
            "tempC": round(float(cur_raw.get("temperature_2m", 24) or 24), 1),
            "feelsLikeC": round(float(cur_raw.get("apparent_temperature", 24) or 24), 1),
            "humidityPct": int(cur_raw.get("relative_humidity_2m", 58) or 58),
            "precipitationMm": round(float(cur_raw.get("precipitation", 0) or 0), 1),
            "cloudCoverPct": int(cur_raw.get("cloud_cover", 0) or 0),
            "pressureHpa": round(float(cur_raw.get("surface_pressure", 1013) or 1013), 1),
            "windKmh": wind_now,
            "windGustsKmh": round(float(cur_raw.get("wind_gusts_10m", wind_now) or wind_now), 1),
            "windDirDeg": int(wind_deg),
            "windDirLabel": _wind_dir_label(wind_deg),
            "wmoCode": wmo_now,
            "condition": WMO_CODES.get(wmo_now, "Clear"),
            "driftRisk": "Unsafe (>15 km/h)" if wind_now > 15 else ("Caution (10–15 km/h)" if wind_now > 10 else "Safe (<10 km/h)"),
            "observedAt": cur_raw.get("time", ""),
        }

        # Process 15-day daily
        days = []
        for i in range(len(daily.get("time", []))):
            dt_str = daily["time"][i]
            wmo = int((daily.get("weather_code") or [0] * 15)[i] or 0)
            tmax = round(float((daily.get("temperature_2m_max") or [24] * 15)[i] or 24), 1)
            tmin = round(float((daily.get("temperature_2m_min") or [10] * 15)[i] or 10), 1)
            rain = round(float((daily.get("precipitation_sum") or [0] * 15)[i] or 0), 1)
            rprob = int((daily.get("precipitation_probability_max") or [0] * 15)[i] or 0)
            wind = round(float((daily.get("wind_speed_10m_max") or [8] * 15)[i] or 8), 1)
            gusts = round(float((daily.get("wind_gusts_10m_max") or [wind] * 15)[i] or wind), 1)
            rh = int((daily.get("relative_humidity_2m_mean") or [60] * 15)[i] or 60)
            uv = round(float((daily.get("uv_index_max") or [4] * 15)[i] or 4), 1)
            et0 = round(float((daily.get("et0_fao_evapotranspiration") or [2.5] * 15)[i] or 2.5), 2)
            sunrise = ((daily.get("sunrise") or [""] * 15)[i] or "")[-5:]
            sunset = ((daily.get("sunset") or [""] * 15)[i] or "")[-5:]

            if wmo in (95, 96, 99) or rain >= 15 or gusts >= 45:
                alert = "Storm Alert"
            elif tmin <= frostC:
                alert = "Frost Watch"
            elif tmax >= heatC:
                alert = "Heatwave"
            elif rprob >= 55 or rain >= 4 or wind > 18:
                alert = "Spray Hold"
            elif rprob < 20 and wind < 12:
                alert = "Ideal Window"
            else:
                alert = "Clear"

            days.append({
                "date": dt_str,
                "day": datetime.strptime(dt_str, "%Y-%m-%d").strftime("%a %d"),
                "wmoCode": wmo,
                "condition": WMO_CODES.get(wmo, "Clear"),
                "tempMax": tmax,
                "tempMin": tmin,
                "rainMm": rain,
                "rainProb": rprob,
                "humidity": rh,
                "windKmh": wind,
                "gustsKmh": gusts,
                "uvMax": uv,
                "et0Mm": et0,
                "sunrise": sunrise,
                "sunset": sunset,
                "alert": alert,
            })

        # Process next 48 hours from current timestamp
        now_str = (cur_raw.get("time") or "")[:13]
        h_times = hourly.get("time", [])
        start_idx = 0
        for idx, t in enumerate(h_times):
            if t[:13] >= now_str:
                start_idx = idx
                break
        hourly48 = []
        for idx in range(start_idx, min(len(h_times), start_idx + 48)):
            t_str = h_times[idx]
            tc = round(float((hourly.get("temperature_2m") or [20])[idx] or 20), 1)
            rh = int((hourly.get("relative_humidity_2m") or [60])[idx] or 60)
            dp = round(float((hourly.get("dew_point_2m") or [12])[idx] or 12), 1)
            rp = int((hourly.get("precipitation_probability") or [0])[idx] or 0)
            rm = round(float((hourly.get("precipitation") or [0])[idx] or 0), 2)
            wk = round(float((hourly.get("wind_speed_10m") or [8])[idx] or 8), 1)
            wmo = int((hourly.get("weather_code") or [0])[idx] or 0)
            sp_status, sp_reason = _classify_spray(tc, rh, wk, rp, rm)
            hourly48.append({
                "time": t_str,
                "label": datetime.strptime(t_str[:16], "%Y-%m-%dT%H:%M").strftime("%a %H:%M"),
                "hour": t_str[11:16],
                "tempC": tc,
                "humidityPct": rh,
                "dewPointC": dp,
                "rainProb": rp,
                "rainMm": rm,
                "windKmh": wk,
                "wmoCode": wmo,
                "sprayStatus": sp_status,
                "sprayReason": sp_reason,
            })
    except Exception:
        source = "offline-fallback"
        tz_name = "Asia/Kolkata"
        elevation = 123
        current = {
            "tempC": 23.5, "feelsLikeC": 23.0, "humidityPct": 56, "precipitationMm": 0.0,
            "cloudCoverPct": 18, "pressureHpa": 1015.2, "windKmh": 8.4, "windGustsKmh": 14.0,
            "windDirDeg": 310, "windDirLabel": "NW", "wmoCode": 1, "condition": "Mainly Clear",
            "driftRisk": "Safe (<10 km/h)", "observedAt": datetime.now().strftime("%Y-%m-%dT%H:%M"),
        }
        today = datetime.now()
        days = []
        for i in range(15):
            dt = today + timedelta(days=i)
            rain = 6.5 if i == 3 else (2.4 if i == 2 else 0.0)
            rprob = 68 if i == 3 else (42 if i == 2 else 10)
            tmin = 5.5 if i == 4 else 10.0 + (i % 3)
            tmax = 23.0 + (i % 4)
            days.append({
                "date": dt.strftime("%Y-%m-%d"), "day": dt.strftime("%a %d"),
                "wmoCode": 63 if rain >= 4 else 1, "condition": "Moderate Rain" if rain >= 4 else "Mainly Clear",
                "tempMax": tmax, "tempMin": tmin, "rainMm": rain, "rainProb": rprob,
                "humidity": 78 if i == 3 else 56, "windKmh": 18.0 if i == 3 else 9.0,
                "gustsKmh": 28.0 if i == 3 else 14.0, "uvMax": 5.2, "et0Mm": 2.4,
                "sunrise": "06:51", "sunset": "17:20",
                "alert": "Spray Hold" if rprob >= 55 else ("Frost Watch" if tmin <= frostC else "Ideal Window"),
            })
        hourly48 = []
        base_dt = datetime.now().replace(minute=0, second=0, microsecond=0)
        for i in range(48):
            dt = base_dt + timedelta(hours=i)
            tc = round(14 + 9 * max(0, 1 - abs(dt.hour - 14) / 8), 1)
            rh = 76 if dt.hour < 8 else 48
            wk = 7.0 if dt.hour < 11 else 13.0
            sp_status, sp_reason = _classify_spray(tc, rh, wk, 10, 0.0)
            hourly48.append({
                "time": dt.strftime("%Y-%m-%dT%H:%M"), "label": dt.strftime("%a %H:%M"), "hour": dt.strftime("%H:%M"),
                "tempC": tc, "humidityPct": rh, "dewPointC": round(tc - (100 - rh) / 5.0, 1),
                "rainProb": 10, "rainMm": 0.0, "windKmh": wk, "wmoCode": 1,
                "sprayStatus": sp_status, "sprayReason": sp_reason,
            })

    # ---------- Feature 51, 52, 53: Dynamic Alert Engine ----------
    rain_7d_mm = round(sum(d["rainMm"] for d in days[:7]), 1)
    rain_15d_mm = round(sum(d["rainMm"] for d in days), 1)
    min_7d_c = min(d["tempMin"] for d in days[:7])
    max_7d_c = max(d["tempMax"] for d in days[:7])
    max_gust_7d = max(d["gustsKmh"] for d in days[:7])
    storm_days = [d["day"] for d in days[:7] if d["wmoCode"] in (95, 96, 99, 65, 82) or d["rainMm"] >= 15 or d["gustsKmh"] >= 40]
    frost_days = [d["day"] for d in days[:7] if d["tempMin"] <= frostC]
    heat_days = [d["day"] for d in days[:7] if d["tempMax"] >= heatC]
    high_rh_hours = sum(1 for h in hourly48 if h["humidityPct"] >= 82)

    alerts = [
        {
            "id": "storm",
            "title": "Storm / Heavy Rain Alert (#51)",
            "level": "Risk" if storm_days else ("Watch" if rain_7d_mm >= 10 else "Safe"),
            "variant": "risk" if storm_days else ("warn" if rain_7d_mm >= 10 else "good"),
            "metric": f"7d Rain {rain_7d_mm} mm · Max Gust {max_gust_7d} km/h",
            "action": f"Clear drainage channels & secure tarpaulins before {', '.join(storm_days[:2])}." if storm_days else "No severe storm or violent rain detected in next 7 days.",
        },
        {
            "id": "frost",
            "title": "Frost Alert (#52)",
            "level": "Risk" if min_7d_c <= 3 else ("Watch" if frost_days else "Safe"),
            "variant": "risk" if min_7d_c <= 3 else ("warn" if frost_days else "good"),
            "metric": f"7d Lowest Min: {min_7d_c}°C (threshold {frostC}°C)",
            "action": f"Light evening irrigation on {', '.join(frost_days[:2])} to protect Mustard/Potato/Peas from radiation frost." if frost_days else "Night temperatures safely above frost threshold.",
        },
        {
            "id": "heat",
            "title": "Heatwave Alert (#53)",
            "level": "Risk" if max_7d_c >= 40 else ("Watch" if heat_days else "Safe"),
            "variant": "risk" if max_7d_c >= 40 else ("warn" if heat_days else "good"),
            "metric": f"7d Peak Max: {max_7d_c}°C (threshold {heatC}°C)",
            "action": f"Straw mulching + early morning irrigation recommended around {', '.join(heat_days[:2])}." if heat_days else "No heatwave stress detected; crop thermal band comfortable.",
        },
        {
            "id": "humidity",
            "title": "Fungal / Blight Humidity Risk (#49)",
            "level": "Watch" if high_rh_hours >= 10 else "Low",
            "variant": "warn" if high_rh_hours >= 10 else "good",
            "metric": f"{high_rh_hours} hrs with RH ≥82% in next 48h",
            "action": "Prolonged leaf wetness increases blight/mildew risk — scout lower canopy & check Crop Doctor AI." if high_rh_hours >= 10 else "Leaf-wetness duration low; fungal outbreak risk contained.",
        },
    ]

    # ---------- Feature 55: Best Time for Irrigation (ET0 + Rain + Soil Moisture) ----------
    rain_next_3d = round(sum(d["rainMm"] for d in days[:3]), 1)
    et0_next_3d = round(sum(d["et0Mm"] for d in days[:3]), 2)
    if rain_next_3d >= 6.0:
        irr_action = "SKIP Irrigation (Natural Rain Incoming)"
        irr_window = f"Wait until rain clears ({days[3]['day']} morning)"
        irr_reason = f"{rain_next_3d} mm rain forecast over next 72h covers crop ET₀ demand ({et0_next_3d} mm)."
    elif soilMoisture >= 62:
        irr_action = "DELAY Irrigation 2–3 Days"
        irr_window = f"Re-check soil around {days[2]['day']} (06:00–08:30 AM)"
        irr_reason = f"Current soil moisture ({soilMoisture}%) is already ample; over-irrigation risks root hypoxia & N leaching."
    else:
        irr_action = "IRRIGATE Recommended"
        irr_window = "Tomorrow 06:00–09:00 AM (or 04:30–06:30 PM)"
        if min_7d_c <= frostC:
            irr_window = "Light Evening Irrigation (04:30–06:30 PM) for Frost Buffering"
        irr_reason = f"Moisture {soilMoisture}% with 3-day ET₀ loss ~{et0_next_3d} mm and only {rain_next_3d} mm rain expected. Morning/evening cuts evaporation loss."

    irrigation_plan = {
        "action": irr_action,
        "bestWindow": irr_window,
        "rainNext3dMm": rain_next_3d,
        "et0Next3dMm": et0_next_3d,
        "reason": irr_reason,
    }

    # ---------- Feature 56: Best Time for Spraying (Next 48h Windows) ----------
    ideal_slots = [h for h in hourly48 if h["sprayStatus"] == "Ideal"]
    best_spray_windows = []
    if ideal_slots:
        run_start = ideal_slots[0]
        prev = ideal_slots[0]
        for slot in ideal_slots[1:] + [None]:
            contiguous = False
            if slot is not None:
                dt_prev = datetime.strptime(prev["time"][:16], "%Y-%m-%dT%H:%M")
                dt_cur = datetime.strptime(slot["time"][:16], "%Y-%m-%dT%H:%M")
                contiguous = (dt_cur - dt_prev).total_seconds() <= 3600
            if not contiguous:
                best_spray_windows.append({
                    "start": run_start["label"],
                    "end": prev["hour"],
                    "avgWind": round(run_start["windKmh"], 1),
                    "avgTemp": round(run_start["tempC"], 1),
                })
                if slot is not None:
                    run_start = slot
            if slot is not None:
                prev = slot

    # ---------- Feature 54: Dynamic Weather-Based Farming Suggestions ----------
    suggestions = []
    if crop.lower() == "wheat" and min_7d_c <= 8:
        suggestions.append("Wheat: Cool night temps favor tillering & grain filling; avoid excessive late Urea if rain approaches.")
    if crop.lower() == "potato" and high_rh_hours >= 10:
        suggestions.append("Potato: High RH detected — scout strictly for Late Blight spots; consider preventive Mancozeb/IPM if forecast clears.")
    if rain_next_3d >= 5:
        suggestions.append(f"Hold foliar fertilizer & pesticide sprays — {rain_next_3d} mm rain forecast will cause wash-off.")
    else:
        suggestions.append(f"Good field-work window over next 48h for {crop} top-dressing, weeding or harvesting operations.")
    if max_7d_c >= 34:
        suggestions.append("Warm daytime peaks — shift heavy labour & spraying to before 10:00 AM to reduce heat stress & drift.")
    if current["windKmh"] > 15:
        suggestions.append(f"Live wind is {current['windKmh']} km/h — postpone drone/boom spraying to avoid neighbor-plot drift.")
    else:
        suggestions.append(f"Live wind ({current['windKmh']} km/h {current['windDirLabel']}) is suitable for calm ground operations.")

    return {
        "source": source,
        "isLive": "live" in source,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "timezone": tz_name,
        "elevationM": elevation,
        "lat": lat,
        "lng": lng,
        "crop": crop,
        "current": current,
        "days": days,
        "hourly48": hourly48,
        "summary": {
            "rain7dMm": rain_7d_mm,
            "rain15dMm": rain_15d_mm,
            "min7dC": min_7d_c,
            "max7dC": max_7d_c,
            "maxGust7d": max_gust_7d,
            "highRhHours48h": high_rh_hours,
        },
        "alerts": alerts,
        "irrigationPlan": irrigation_plan,
        "bestSprayWindows": best_spray_windows[:4],
        "idealSprayHours48": len(ideal_slots),
        "farmingSuggestions": suggestions,
    }


@router.get("/ensemble")
def multi_model_weather_ensemble(lat: float, lng: float):
    """
    Live Multi-Model Consensus Weather Forecast (ECMWF + GFS + ICON via Open-Meteo).
    Computes inter-model agreement % & min-max spread honestly — never claims fake 100% weather certainty.
    """
    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={lat:.5f}&longitude={lng:.5f}"
        "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum"
        "&models=ecmwf_ifs025,gfs_seamless,icon_seamless"
        "&forecast_days=5&timezone=auto"
    )
    try:
        raw = _fetch_json(url, timeout=9)
        daily = raw.get("daily", {})
        dates = daily.get("time", [])
        days_out = []
        spreads = []
        for idx, dt in enumerate(dates[:5]):
            tmax_vals = [
                daily.get(f"temperature_2m_max_{m}", [None] * 5)[idx]
                for m in ("ecmwf_ifs025", "gfs_seamless", "icon_seamless")
            ]
            tmax_clean = [float(v) for v in tmax_vals if v is not None]
            rain_vals = [
                daily.get(f"precipitation_sum_{m}", [None] * 5)[idx]
                for m in ("ecmwf_ifs025", "gfs_seamless", "icon_seamless")
            ]
            rain_clean = [float(v) for v in rain_vals if v is not None]
            if not tmax_clean:
                continue
            spread_c = max(tmax_clean) - min(tmax_clean)
            spreads.append(spread_c)
            agree_pct = max(45, min(98, round(100 - spread_c * 9.5)))
            days_out.append({
                "date": dt,
                "ecmwfMaxC": tmax_vals[0],
                "gfsMaxC": tmax_vals[1],
                "iconMaxC": tmax_vals[2],
                "consensusMaxC": round(sum(tmax_clean) / len(tmax_clean), 1),
                "tempSpreadC": round(spread_c, 1),
                "consensusRainMm": round(sum(rain_clean) / len(rain_clean), 1) if rain_clean else 0.0,
                "rainRangeMm": f"{min(rain_clean):.1f}–{max(rain_clean):.1f}" if rain_clean else "0.0",
                "agreementPct": agree_pct,
            })
        avg_spread = round(sum(spreads) / len(spreads), 1) if spreads else 0.0
        avg_agree = round(sum(d["agreementPct"] for d in days_out) / len(days_out)) if days_out else 0
        confidence = "High" if avg_spread <= 1.8 else ("Moderate" if avg_spread <= 3.2 else "Low")
        return {
            "source": "open-meteo-3model-ensemble",
            "models": ["ECMWF IFS 0.25°", "NOAA GFS Seamless", "DWD ICON Seamless"],
            "avgTempSpreadC": avg_spread,
            "overallAgreementPct": avg_agree,
            "confidenceLevel": confidence,
            "days": days_out,
            "honestNote": "Multi-model weather consensus lowers forecast surprise, but real atmosphere cannot be 100% deterministic — check radar/local updates before spray or harvest.",
        }
    except Exception as exc:
        return {
            "source": "ensemble-unavailable",
            "models": ["ECMWF", "GFS", "ICON"],
            "avgTempSpreadC": None,
            "overallAgreementPct": 0,
            "confidenceLevel": "Offline",
            "days": [],
            "honestNote": f"Multi-model live fetch unavailable right now ({exc}).",
        }


class WeatherPrefIn(BaseModel):
    channel: str = "voice"
    enabled: bool = True
    frostThresholdC: float = 6.0
    heatThresholdC: float = 38.0
    rainAlertMm: float = 15.0


@router.get("/preferences")
def get_weather_prefs(user: sqlite3.Row = Depends(get_current_user)):
    c = _conn()
    r = c.execute("SELECT * FROM weather_preferences WHERE user_id = ?", (user["id"],)).fetchone()
    c.close()
    if not r:
        return {"channel": "voice", "enabled": True, "frostThresholdC": 6.0, "heatThresholdC": 38.0, "rainAlertMm": 15.0}
    return {
        "channel": r["channel"],
        "enabled": bool(r["enabled"]),
        "frostThresholdC": r["frost_threshold_c"],
        "heatThresholdC": r["heat_threshold_c"],
        "rainAlertMm": r["rain_alert_mm"],
    }


@router.post("/preferences")
def save_weather_prefs(payload: WeatherPrefIn, user: sqlite3.Row = Depends(get_current_user)):
    now = datetime.now(timezone.utc).isoformat()
    c = _conn()
    c.execute(
        """
        INSERT INTO weather_preferences (user_id, channel, enabled, frost_threshold_c, heat_threshold_c, rain_alert_mm, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          channel=excluded.channel, enabled=excluded.enabled,
          frost_threshold_c=excluded.frost_threshold_c, heat_threshold_c=excluded.heat_threshold_c,
          rain_alert_mm=excluded.rain_alert_mm, updated_at=excluded.updated_at
        """,
        (user["id"], payload.channel, 1 if payload.enabled else 0, payload.frostThresholdC, payload.heatThresholdC, payload.rainAlertMm, now),
    )
    c.commit()
    c.close()
    return {"status": "saved"}
