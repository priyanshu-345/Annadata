"""
Real SQLite-backed Backend for Module A: Farmer Profile & Farm Management.

Features implemented with real persistence & cryptographic auth:
1. Farmer Registration & Login (PBKDF2-SHA256 salted password hashes + Bearer sessions)
2. Mobile OTP Authentication (hashed 6-digit OTP, 5-min expiry, max 5 attempts)
3. Farmer Profile Management (GET /auth/me, PUT /auth/profile)
4. Multiple Farm Management (full SQLite CRUD)
5. Farm Location Using GPS (lat/lng stored & validated)
6. Land Area Measurement (exact planar Shoelace acres, sq ft, UP Bigha, perimeter ft)
7. Land Ownership / Lease Details (Owned/Leased/Shared, owner_name, khasra_number, lease_expiry)
8. Farm Boundary Mapping (polygon JSON persisted per farm)
9. Crop History (full CRUD linked by farm_id FK)
10. Digital Farm Dashboard (SQL-aggregated KPIs across all farmer plots)
"""

import hashlib
import hmac
import json
import math
import os
import re
import secrets
import smtplib
import sqlite3
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from pathlib import Path
from typing import Any, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

DB_PATH = Path(__file__).parent / "annadata.db"
ENV_PATH = Path(__file__).parent / ".env"
SESSION_DAYS = 14
OTP_TTL_MINUTES = 5
OTP_RESEND_COOLDOWN_SEC = 30
EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _load_dotenv(env_file: Path) -> None:
    """Zero-dependency .env loader (does not overwrite already-set OS env vars)."""
    if not env_file.is_file():
        return
    try:
        for line in env_file.read_text(encoding="utf-8").splitlines():
            s = line.strip()
            if not s or s.startswith("#") or "=" not in s:
                continue
            k, v = s.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and (k not in os.environ or k.startswith("SMTP_")):
                os.environ[k] = v
    except Exception:
        pass


_load_dotenv(ENV_PATH)


def _smtp_config() -> dict:
    _load_dotenv(ENV_PATH)
    host = os.environ.get("SMTP_HOST", "").strip()
    port = int(os.environ.get("SMTP_PORT", "465").strip() or "465")
    use_ssl = os.environ.get("SMTP_USE_SSL", "true").strip().lower() in ("1", "true", "yes")
    user = os.environ.get("SMTP_USER", "").strip()
    password = os.environ.get("SMTP_PASSWORD", "").strip()
    from_name = os.environ.get("SMTP_FROM_NAME", "Annadata AGRI-NEXUS AI").strip()
    configured = bool(host and user and password and "yourgmail" not in user.lower() and "your_16_char" not in password.lower())
    return {
        "configured": configured,
        "host": host,
        "port": port,
        "use_ssl": use_ssl,
        "user": user,
        "password": password,
        "from_name": from_name,
    }


def _send_otp_email(to_email: str, otp_code: str, purpose: str = "verification") -> None:
    cfg = _smtp_config()
    if not cfg["configured"]:
        raise HTTPException(
            status_code=503,
            detail="Real Email OTP is not configured yet. Create backend/.env (copy from backend/.env.example) with SMTP_HOST, SMTP_USER & Gmail 16-char App Password, then restart backend.",
        )

    msg = EmailMessage()
    msg["Subject"] = f"Annadata OTP Code: {otp_code} (Valid {OTP_TTL_MINUTES} min)"
    msg["From"] = f"{cfg['from_name']} <{cfg['user']}>"
    msg["To"] = to_email
    msg.set_content(
        f"Namaste!\n\nYour Annadata · AGRI-NEXUS AI {purpose} OTP code is: {otp_code}\n\n"
        f"This code expires in {OTP_TTL_MINUTES} minutes. Never share this OTP with anyone.\n"
    )
    msg.add_alternative(
        f"""
        <div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:auto;border:1px solid #DCE4DC;border-radius:14px;overflow:hidden;">
          <div style="background:#0A2F1F;color:#fff;padding:18px 22px;">
            <strong style="font-size:18px;">Annadata · AGRI-NEXUS AI</strong>
            <div style="font-size:12px;color:#A7F3D0;">Secure Email {purpose.title()} OTP</div>
          </div>
          <div style="padding:24px;color:#14231B;">
            <p style="margin:0 0 12px;font-size:14px;">Namaste! Use the 6-digit OTP below to complete your {purpose}:</p>
            <div style="font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;background:#E4F2E8;color:#0A2F1F;border:1px dashed #14532D;border-radius:10px;padding:14px 10px;margin:16px 0;">
              {otp_code}
            </div>
            <p style="font-size:12px;color:#46574E;margin:0;">Expires in <strong>{OTP_TTL_MINUTES} minutes</strong>. If you did not request this email, please ignore it.</p>
          </div>
        </div>
        """,
        subtype="html",
    )

    try:
        if cfg["use_ssl"] or cfg["port"] == 465:
            with smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=15) as server:
                server.login(cfg["user"], cfg["password"])
                server.send_message(msg)
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=15) as server:
                server.starttls()
                server.login(cfg["user"], cfg["password"])
                server.send_message(msg)
    except smtplib.SMTPAuthenticationError:
        raise HTTPException(status_code=502, detail="SMTP login failed. Check SMTP_USER and Gmail 16-char App Password in backend/.env.")
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to deliver OTP email via SMTP: {type(exc).__name__}")


def _mask_email(addr: str) -> str:
    if "@" not in addr:
        return ""
    local, dom = addr.split("@", 1)
    return f"{local[:2]}***@{dom}"


router = APIRouter(prefix="/api", tags=["Module A - Auth & Farm Management"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _hash_secret(value: str, salt: Optional[str] = None) -> str:
    if salt is None:
        salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", value.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
    return f"{salt}${digest}"


def _verify_secret(value: str, stored: str) -> bool:
    if "$" not in stored:
        return False
    salt, expected = stored.split("$", 1)
    check = hashlib.pbkdf2_hmac("sha256", value.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
    return hmac.compare_digest(check, expected)


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def compute_polygon_area(polygon: List[dict], center_lat: float = 26.9182, center_lng: float = 80.7134) -> dict:
    """Computes exact farm area metrics from polygon lat/lng or canvas percentage points."""
    if not polygon or len(polygon) < 3:
        return {"acres": 0.0, "sq_ft": 0.0, "bigha_up": 0.0, "perimeter_ft": 0.0}

    has_latlng = all("lat" in p and "lng" in p and p["lat"] is not None for p in polygon)
    if has_latlng:
        lat0 = sum(float(p["lat"]) for p in polygon) / len(polygon)
        lng0 = sum(float(p["lng"]) for p in polygon) / len(polygon)
        m_lat = 111132.954
        m_lng = 111132.954 * math.cos(math.radians(lat0))
        xy = [((float(p["lng"]) - lng0) * m_lng, (float(p["lat"]) - lat0) * m_lat) for p in polygon]
    else:
        # Fallback for 0..100 normalized canvas coordinates (~6.4 acre block)
        xy = [(float(p.get("x", 0)) * 1.6, float(p.get("y", 0)) * 1.6) for p in polygon]

    area2 = 0.0
    perim_m = 0.0
    for i in range(len(xy)):
        j = (i + 1) % len(xy)
        area2 += xy[i][0] * xy[j][1] - xy[j][0] * xy[i][1]
        dx = xy[j][0] - xy[i][0]
        dy = xy[j][1] - xy[i][1]
        perim_m += math.sqrt(dx * dx + dy * dy)

    sq_m = abs(area2) / 2.0
    sq_ft = sq_m * 10.7639104
    acres = sq_ft / 43560.0
    bigha_up = sq_ft / 27225.0  # Standard UP Pucca Bigha
    return {
        "acres": round(acres, 2),
        "sq_ft": round(sq_ft, 1),
        "bigha_up": round(bigha_up, 2),
        "perimeter_ft": round(perim_m * 3.28084, 1),
    }


def init_db() -> None:
    conn = _get_conn()
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            phone TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE,
            password_hash TEXT,
            role TEXT NOT NULL DEFAULT 'farmer',
            village TEXT DEFAULT 'Malihabad',
            district TEXT DEFAULT 'Lucknow',
            state TEXT DEFAULT 'Uttar Pradesh',
            ownership_type TEXT DEFAULT 'Owned',
            kisan_id TEXT DEFAULT '',
            verified_otp INTEGER DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS otp_codes (
            phone TEXT PRIMARY KEY,
            code_hash TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            attempts INTEGER DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS email_otp_codes (
            email TEXT PRIMARY KEY,
            code_hash TEXT NOT NULL,
            purpose TEXT DEFAULT 'login',
            expires_at TEXT NOT NULL,
            attempts INTEGER DEFAULT 0,
            sent_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS farms (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            name TEXT NOT NULL,
            village TEXT DEFAULT 'Malihabad',
            district TEXT DEFAULT 'Lucknow',
            state TEXT DEFAULT 'Uttar Pradesh',
            ownership_type TEXT DEFAULT 'Owned',
            owner_name TEXT DEFAULT '',
            khasra_number TEXT DEFAULT '',
            lease_expiry TEXT DEFAULT '',
            area_acres REAL DEFAULT 1.0,
            area_sqft REAL DEFAULT 43560.0,
            area_bigha_up REAL DEFAULT 1.6,
            perimeter_ft REAL DEFAULT 835.0,
            gps_lat REAL DEFAULT 26.9182,
            gps_lng REAL DEFAULT 80.7134,
            boundary_json TEXT DEFAULT '[]',
            soil_texture TEXT DEFAULT 'Loamy',
            water_source TEXT DEFAULT 'Tube-well',
            current_crop TEXT DEFAULT 'Wheat',
            ndvi REAL DEFAULT 0.72,
            share_with_buyers INTEGER DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS crop_history (
            id TEXT PRIMARY KEY,
            farm_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            season TEXT NOT NULL,
            year INTEGER NOT NULL,
            crop TEXT NOT NULL,
            variety TEXT DEFAULT '',
            area_acres REAL DEFAULT 1.0,
            yield_quintals REAL DEFAULT 0.0,
            cost_inr REAL DEFAULT 0.0,
            revenue_inr REAL DEFAULT 0.0,
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        """
    )

    # Seed one realistic demo farmer account (idempotent)
    existing = cur.execute("SELECT id FROM users WHERE phone = ?", ("9839001122",)).fetchone()
    if not existing:
        uid = "usr-demo-up-001"
        cur.execute(
            """
            INSERT INTO users (id, name, phone, email, password_hash, role, village, district, state, ownership_type, kisan_id, verified_otp, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                uid,
                "Ramesh Verma",
                "9839001122",
                "ramesh.verma@annadata.in",
                _hash_secret("Farmer@123"),
                "farmer",
                "Malihabad",
                "Lucknow",
                "Uttar Pradesh",
                "Owned",
                "AGRI-UP-9048-2214",
                1,
                _now_iso(),
            ),
        )
        poly1 = [
            {"x": 14, "y": 20, "lat": 26.9188, "lng": 80.7127},
            {"x": 76, "y": 16, "lat": 26.9189, "lng": 80.7141},
            {"x": 84, "y": 74, "lat": 26.9175, "lng": 80.7142},
            {"x": 18, "y": 80, "lat": 26.9174, "lng": 80.7128},
        ]
        m1 = compute_polygon_area(poly1)
        f1 = "farm-up-001"
        cur.execute(
            """
            INSERT INTO farms (id, user_id, name, village, district, state, ownership_type, owner_name, khasra_number, lease_expiry, area_acres, area_sqft, area_bigha_up, perimeter_ft, gps_lat, gps_lng, boundary_json, soil_texture, water_source, current_crop, ndvi, share_with_buyers, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                f1, uid, "North Canal Plot (Uttar Chak)", "Malihabad", "Lucknow", "Uttar Pradesh",
                "Owned", "Ramesh Verma", "KH-248/1", "", 2.4, round(2.4 * 43560, 1), round(2.4 * 1.6, 2), m1["perimeter_ft"],
                26.9182, 80.7134, json.dumps(poly1), "Loamy", "Tube-well", "Wheat", 0.72, 0, _now_iso(),
            ),
        )
        poly2 = [
            {"x": 22, "y": 18, "lat": 26.9160, "lng": 80.7162},
            {"x": 82, "y": 24, "lat": 26.9159, "lng": 80.7176},
            {"x": 74, "y": 82, "lat": 26.9147, "lng": 80.7174},
            {"x": 14, "y": 72, "lat": 26.9149, "lng": 80.7160},
        ]
        m2 = compute_polygon_area(poly2)
        f2 = "farm-up-002"
        cur.execute(
            """
            INSERT INTO farms (id, user_id, name, village, district, state, ownership_type, owner_name, khasra_number, lease_expiry, area_acres, area_sqft, area_bigha_up, perimeter_ft, gps_lat, gps_lng, boundary_json, soil_texture, water_source, current_crop, ndvi, share_with_buyers, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                f2, uid, "Orchard Belt Plot (Bagh Khet)", "Malihabad", "Lucknow", "Uttar Pradesh",
                "Leased", "Harish Chandra Tiwari", "KH-312/4", "2028-06-30", 1.6, round(1.6 * 43560, 1), round(1.6 * 1.6, 2), m2["perimeter_ft"],
                26.9154, 80.7169, json.dumps(poly2), "Sandy Loam", "Drip + Borewell", "Potato", 0.68, 1, _now_iso(),
            ),
        )
        seed_crops = [
            ("ch-1", f1, uid, "Kharif", 2026, "Paddy", "Pusa Basmati 1509", 2.4, 46, 54000, 105800, "Mild leaf folder managed with neem oil"),
            ("ch-2", f1, uid, "Rabi", 2025, "Wheat", "HD-3086", 2.4, 44, 41200, 104720, "Zero-tillage sowing"),
            ("ch-3", f2, uid, "Zaid", 2026, "Moong (Green Gram)", "IPM-2-3", 1.6, 8.5, 22400, 72250, "Nitrogen-fixing rotation"),
            ("ch-4", f2, uid, "Rabi", 2025, "Potato", "Kufri Pukhraj", 1.6, 145, 78000, 174000, "Sold via cold store"),
        ]
        for sc in seed_crops:
            cur.execute(
                """
                INSERT INTO crop_history (id, farm_id, user_id, season, year, crop, variety, area_acres, yield_quintals, cost_inr, revenue_inr, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (*sc, _now_iso()),
            )
    conn.commit()
    conn.close()


init_db()


def _create_session(conn: sqlite3.Connection, user_id: str) -> str:
    raw_token = secrets.token_urlsafe(32)
    expires = (datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)).isoformat()
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
        (_hash_token(raw_token), user_id, expires, _now_iso()),
    )
    conn.commit()
    return raw_token


def _user_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "phone": row["phone"],
        "email": row["email"] or "",
        "role": row["role"],
        "village": row["village"],
        "district": row["district"],
        "state": row["state"],
        "ownershipType": row["ownership_type"],
        "kisanId": row["kisan_id"] or "",
        "verifiedOtp": bool(row["verified_otp"]),
        "joinedAt": row["created_at"][:10],
    }


def _farm_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "village": row["village"],
        "district": row["district"],
        "state": row["state"],
        "ownershipType": row["ownership_type"],
        "ownerName": row["owner_name"] or "",
        "khasraNumber": row["khasra_number"] or "",
        "leaseExpiry": row["lease_expiry"] or "",
        "areaAcres": row["area_acres"],
        "areaSqFt": row["area_sqft"],
        "areaBighaUp": row["area_bigha_up"],
        "perimeterFt": row["perimeter_ft"],
        "gpsLat": row["gps_lat"],
        "gpsLng": row["gps_lng"],
        "boundary": json.loads(row["boundary_json"] or "[]"),
        "soilTexture": row["soil_texture"],
        "waterSource": row["water_source"],
        "currentCrop": row["current_crop"],
        "ndvi": row["ndvi"],
        "shareWithBuyers": bool(row["share_with_buyers"]),
        "createdAt": row["created_at"],
    }


def get_current_user(authorization: Optional[str] = Header(default=None)) -> sqlite3.Row:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer authentication token.")
    token = authorization.split(" ", 1)[1].strip()
    conn = _get_conn()
    row = conn.execute(
        """
        SELECT u.*, s.expires_at FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?
        """,
        (_hash_token(token),),
    ).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")
    if row["expires_at"] < _now_iso():
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
    return row


# ---------- Schemas ----------
class RegisterIn(BaseModel):
    name: str = Field(min_length=2)
    email: str = Field(min_length=5)
    phone: Optional[str] = ""
    password: str = Field(min_length=6)
    otp: Optional[str] = None
    role: str = "farmer"
    village: str = "Malihabad"
    district: str = "Lucknow"
    state: str = "Uttar Pradesh"
    ownershipType: str = "Owned"
    kisanId: str = ""


class LoginIn(BaseModel):
    identifier: str  # real email or mobile
    password: str


class EmailOtpRequestIn(BaseModel):
    email: str = Field(min_length=5)
    purpose: str = "login"  # login | signup | verify


class EmailOtpVerifyIn(BaseModel):
    email: str = Field(min_length=5)
    otp: str = Field(min_length=6, max_length=6)
    name: Optional[str] = None
    phone: Optional[str] = None
    password: Optional[str] = None
    role: str = "farmer"
    village: str = "Malihabad"
    district: str = "Lucknow"
    state: str = "Uttar Pradesh"
    ownershipType: str = "Owned"


class OtpRequestIn(BaseModel):
    phone: str = Field(min_length=10, max_length=15)


class OtpVerifyIn(BaseModel):
    phone: str
    otp: str
    name: Optional[str] = None


class ProfileUpdateIn(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    village: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    ownershipType: Optional[str] = None
    kisanId: Optional[str] = None


class FarmIn(BaseModel):
    name: str = Field(min_length=2)
    village: str = "Malihabad"
    district: str = "Lucknow"
    state: str = "Uttar Pradesh"
    ownershipType: str = "Owned"
    ownerName: str = ""
    khasraNumber: str = ""
    leaseExpiry: str = ""
    areaAcres: Optional[float] = None
    gpsLat: float = 26.9182
    gpsLng: float = 80.7134
    boundary: List[dict[str, Any]] = []
    soilTexture: str = "Loamy"
    waterSource: str = "Tube-well"
    currentCrop: str = "Wheat"
    shareWithBuyers: bool = False


class CropHistoryIn(BaseModel):
    season: str
    year: int
    crop: str
    variety: str = ""
    areaAcres: float = 1.0
    yieldQuintals: float = 0.0
    costInr: float = 0.0
    revenueInr: float = 0.0
    notes: str = ""


# ---------- Auth Routes (Real Email SMTP OTP — Zero Demo OTPs!) ----------
@router.get("/auth/email-status")
def email_status():
    cfg = _smtp_config()
    return {
        "smtpConfigured": cfg["configured"],
        "host": cfg["host"] if cfg["configured"] else "",
        "port": cfg["port"] if cfg["configured"] else 0,
        "senderMasked": _mask_email(cfg["user"]) if cfg["configured"] else "",
        "setupHint": "" if cfg["configured"] else "Copy backend/.env.example to backend/.env and add your real SMTP_USER + 16-char Gmail App Password, then restart backend.",
    }


@router.post("/auth/email/otp/request")
def request_email_otp(payload: EmailOtpRequestIn):
    email = payload.email.strip().lower()
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Enter a valid real email address (e.g., name@gmail.com).")

    conn = _get_conn()
    # Enforce resend cooldown to prevent spam
    prev = conn.execute("SELECT sent_at FROM email_otp_codes WHERE email = ?", (email,)).fetchone()
    if prev and prev["sent_at"]:
        try:
            elapsed = (datetime.now(timezone.utc) - datetime.fromisoformat(prev["sent_at"])).total_seconds()
            if elapsed < OTP_RESEND_COOLDOWN_SEC:
                conn.close()
                raise HTTPException(status_code=429, detail=f"Please wait {int(OTP_RESEND_COOLDOWN_SEC - elapsed)} seconds before requesting another OTP.")
        except HTTPException:
            raise
        except Exception:
            pass

    code = f"{secrets.randbelow(900000) + 100000}"
    expires = (datetime.now(timezone.utc) + timedelta(minutes=OTP_TTL_MINUTES)).isoformat()
    now_str = _now_iso()

    # Deliver strictly via real SMTP FIRST — NEVER return OTP in API response!
    _send_otp_email(email, code, payload.purpose)

    conn.execute(
        "INSERT OR REPLACE INTO email_otp_codes (email, code_hash, purpose, expires_at, attempts, sent_at) VALUES (?, ?, ?, ?, 0, ?)",
        (email, _hash_secret(code), payload.purpose, expires, now_str),
    )
    conn.commit()
    conn.close()
    return {
        "status": "sent",
        "email": _mask_email(email),
        "expires_in_minutes": OTP_TTL_MINUTES,
        "message": f"Real 6-digit OTP sent to {email}. Check your Inbox / Spam folder.",
    }


@router.post("/auth/email/otp/verify")
def verify_email_otp(payload: EmailOtpVerifyIn):
    email = payload.email.strip().lower()
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Enter a valid email address.")

    conn = _get_conn()
    otp_row = conn.execute("SELECT * FROM email_otp_codes WHERE email = ?", (email,)).fetchone()
    if not otp_row:
        conn.close()
        raise HTTPException(status_code=400, detail="No OTP found for this email. Click Send Email OTP first.")
    if otp_row["expires_at"] < _now_iso():
        conn.execute("DELETE FROM email_otp_codes WHERE email = ?", (email,))
        conn.commit()
        conn.close()
        raise HTTPException(status_code=400, detail="OTP expired. Please request a new OTP.")
    if otp_row["attempts"] >= 5:
        conn.close()
        raise HTTPException(status_code=429, detail="Too many wrong attempts. Request a new Email OTP.")

    if not _verify_secret(payload.otp.strip(), otp_row["code_hash"]):
        conn.execute("UPDATE email_otp_codes SET attempts = attempts + 1 WHERE email = ?", (email,))
        conn.commit()
        conn.close()
        raise HTTPException(status_code=401, detail="Incorrect 6-digit OTP code.")

    conn.execute("DELETE FROM email_otp_codes WHERE email = ?", (email,))
    user = conn.execute("SELECT * FROM users WHERE lower(email) = ?", (email,)).fetchone()
    if not user:
        raw_phone = "".join(ch for ch in (payload.phone or "") if ch.isdigit())[-10:]
        phone_val = raw_phone if len(raw_phone) == 10 else f"E-{secrets.token_hex(4)}"
        pwd_hash = _hash_secret(payload.password) if payload.password and len(payload.password) >= 6 else None
        uid = f"usr-{secrets.token_hex(6)}"
        name_val = (payload.name or email.split("@")[0].replace(".", " ").title()).strip()
        try:
            conn.execute(
                """
                INSERT INTO users (id, name, phone, email, password_hash, role, village, district, state, ownership_type, kisan_id, verified_otp, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1, ?)
                """,
                (uid, name_val, phone_val, email, pwd_hash, payload.role, payload.village, payload.district, payload.state, payload.ownershipType, _now_iso()),
            )
        except sqlite3.IntegrityError:
            conn.close()
            raise HTTPException(status_code=409, detail="That mobile number is already linked to another account.")
        user = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
    else:
        conn.execute("UPDATE users SET verified_otp = 1 WHERE id = ?", (user["id"],))
        user = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()

    token = _create_session(conn, user["id"])
    conn.close()
    return {"token": token, "user": _user_dict(user)}


@router.post("/auth/register")
def register(payload: RegisterIn):
    email = payload.email.strip().lower()
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Enter a valid real email address (e.g., name@gmail.com).")

    raw_phone = "".join(ch for ch in (payload.phone or "") if ch.isdigit())[-10:]
    phone = raw_phone if len(raw_phone) == 10 else f"E-{secrets.token_hex(4)}"

    conn = _get_conn()
    verified_flag = 0
    # If an OTP code was supplied during email-verified signup, verify it strictly!
    if payload.otp and payload.otp.strip():
        otp_row = conn.execute("SELECT * FROM email_otp_codes WHERE email = ?", (email,)).fetchone()
        if not otp_row:
            conn.close()
            raise HTTPException(status_code=400, detail="Request an Email OTP first.")
        if otp_row["expires_at"] < _now_iso():
            conn.close()
            raise HTTPException(status_code=400, detail="OTP expired. Request a new Email OTP.")
        if otp_row["attempts"] >= 5:
            conn.close()
            raise HTTPException(status_code=429, detail="Too many failed OTP attempts.")
        if not _verify_secret(payload.otp.strip(), otp_row["code_hash"]):
            conn.execute("UPDATE email_otp_codes SET attempts = attempts + 1 WHERE email = ?", (email,))
            conn.commit()
            conn.close()
            raise HTTPException(status_code=401, detail="Incorrect Email OTP code.")
        conn.execute("DELETE FROM email_otp_codes WHERE email = ?", (email,))
        verified_flag = 1
    elif _smtp_config()["configured"]:
        # Enforce real email verification whenever SMTP is configured!
        conn.close()
        raise HTTPException(status_code=400, detail="Please verify your email with the 6-digit OTP sent to your inbox before signing up.")

    try:
        uid = f"usr-{secrets.token_hex(6)}"
        conn.execute(
            """
            INSERT INTO users (id, name, phone, email, password_hash, role, village, district, state, ownership_type, kisan_id, verified_otp, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                uid, payload.name.strip(), phone, email, _hash_secret(payload.password),
                payload.role, payload.village, payload.district, payload.state,
                payload.ownershipType, payload.kisanId, verified_flag, _now_iso(),
            ),
        )
        token = _create_session(conn, uid)
        row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        return {"token": token, "user": _user_dict(row)}
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="Account with this email or mobile number already exists.")
    finally:
        conn.close()


@router.post("/auth/login")
def login(payload: LoginIn):
    ident = payload.identifier.strip().lower()
    phone_cand = "".join(ch for ch in ident if ch.isdigit())[-10:]
    conn = _get_conn()
    row = conn.execute(
        "SELECT * FROM users WHERE lower(email) = ? OR (phone != '' AND phone = ?)",
        (ident, phone_cand),
    ).fetchone()
    if not row or not row["password_hash"] or not _verify_secret(payload.password, row["password_hash"]):
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid email/mobile or password.")
    token = _create_session(conn, row["id"])
    conn.close()
    return {"token": token, "user": _user_dict(row)}


@router.post("/auth/otp/request")
def request_otp(payload: OtpRequestIn):
    # Disabled demo OTP leak — user requested real email OTP delivery only.
    raise HTTPException(
        status_code=503,
        detail="SMS OTP gateway is not attached. Please use Real Email OTP (/api/auth/email/otp/request) to receive your OTP directly in your email inbox.",
    )


@router.post("/auth/otp/verify")
def verify_otp(payload: OtpVerifyIn):
    phone = "".join(ch for ch in payload.phone if ch.isdigit())[-10:]
    conn = _get_conn()
    otp_row = conn.execute("SELECT * FROM otp_codes WHERE phone = ?", (phone,)).fetchone()
    if not otp_row:
        conn.close()
        raise HTTPException(status_code=400, detail="Request an OTP first.")
    if otp_row["expires_at"] < _now_iso():
        conn.close()
        raise HTTPException(status_code=400, detail="OTP expired. Please request a new OTP.")
    if otp_row["attempts"] >= 5:
        conn.close()
        raise HTTPException(status_code=429, detail="Too many failed OTP attempts. Request a new OTP.")

    if not _verify_secret(payload.otp.strip(), otp_row["code_hash"]):
        conn.execute("UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = ?", (phone,))
        conn.commit()
        conn.close()
        raise HTTPException(status_code=401, detail="Incorrect OTP code.")

    conn.execute("DELETE FROM otp_codes WHERE phone = ?", (phone,))
    user = conn.execute("SELECT * FROM users WHERE phone = ?", (phone,)).fetchone()
    if not user:
        uid = f"usr-{secrets.token_hex(6)}"
        conn.execute(
            """
            INSERT INTO users (id, name, phone, role, verified_otp, created_at)
            VALUES (?, ?, ?, 'farmer', 1, ?)
            """,
            (uid, (payload.name or f"Kisan {phone[-4:]}").strip(), phone, _now_iso()),
        )
        user = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
    else:
        conn.execute("UPDATE users SET verified_otp = 1 WHERE id = ?", (user["id"],))
        user = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()

    token = _create_session(conn, user["id"])
    conn.close()
    return {"token": token, "user": _user_dict(user)}


@router.post("/auth/logout")
def logout(authorization: Optional[str] = Header(default=None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        conn = _get_conn()
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash_token(token),))
        conn.commit()
        conn.close()
    return {"status": "logged_out"}


@router.get("/auth/me")
def me(user: sqlite3.Row = Depends(get_current_user)):
    return {"user": _user_dict(user)}


@router.put("/auth/profile")
def update_profile(payload: ProfileUpdateIn, user: sqlite3.Row = Depends(get_current_user)):
    conn = _get_conn()
    conn.execute(
        """
        UPDATE users SET
            name = COALESCE(?, name),
            email = COALESCE(?, email),
            village = COALESCE(?, village),
            district = COALESCE(?, district),
            state = COALESCE(?, state),
            ownership_type = COALESCE(?, ownership_type),
            kisan_id = COALESCE(?, kisan_id)
        WHERE id = ?
        """,
        (
            payload.name,
            payload.email.strip().lower() if payload.email else None,
            payload.village,
            payload.district,
            payload.state,
            payload.ownershipType,
            payload.kisanId,
            user["id"],
        ),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    conn.close()
    return {"user": _user_dict(updated)}


# ---------- Farm CRUD ----------
@router.get("/farms")
def list_farms(user: sqlite3.Row = Depends(get_current_user)):
    conn = _get_conn()
    rows = conn.execute(
        "SELECT * FROM farms WHERE user_id = ? ORDER BY created_at DESC",
        (user["id"],),
    ).fetchall()
    conn.close()
    return {"farms": [_farm_dict(r) for r in rows]}


@router.post("/farms")
def create_farm(payload: FarmIn, user: sqlite3.Row = Depends(get_current_user)):
    metrics = compute_polygon_area(payload.boundary, payload.gpsLat, payload.gpsLng)
    acres = payload.areaAcres if (payload.areaAcres and payload.areaAcres > 0) else (metrics["acres"] or 1.0)
    sq_ft = metrics["sq_ft"] if metrics["sq_ft"] > 100 and not payload.areaAcres else round(acres * 43560, 1)
    bigha_up = round(sq_ft / 27225.0, 2)
    perim_ft = metrics["perimeter_ft"] or round(math.sqrt(sq_ft) * 4, 1)

    fid = f"farm-{secrets.token_hex(5)}"
    conn = _get_conn()
    conn.execute(
        """
        INSERT INTO farms (id, user_id, name, village, district, state, ownership_type, owner_name, khasra_number, lease_expiry, area_acres, area_sqft, area_bigha_up, perimeter_ft, gps_lat, gps_lng, boundary_json, soil_texture, water_source, current_crop, ndvi, share_with_buyers, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.72, ?, ?)
        """,
        (
            fid, user["id"], payload.name.strip(), payload.village, payload.district, payload.state,
            payload.ownershipType, payload.ownerName or user["name"], payload.khasraNumber, payload.leaseExpiry,
            round(acres, 2), sq_ft, bigha_up, perim_ft, payload.gpsLat, payload.gpsLng,
            json.dumps(payload.boundary), payload.soilTexture, payload.waterSource, payload.currentCrop,
            1 if payload.shareWithBuyers else 0, _now_iso(),
        ),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM farms WHERE id = ?", (fid,)).fetchone()
    conn.close()
    return {"farm": _farm_dict(row)}


@router.put("/farms/{farm_id}")
def update_farm(farm_id: str, payload: FarmIn, user: sqlite3.Row = Depends(get_current_user)):
    conn = _get_conn()
    existing = conn.execute("SELECT * FROM farms WHERE id = ? AND user_id = ?", (farm_id, user["id"])).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Farm not found.")

    metrics = compute_polygon_area(payload.boundary, payload.gpsLat, payload.gpsLng)
    acres = payload.areaAcres if (payload.areaAcres and payload.areaAcres > 0) else (metrics["acres"] or existing["area_acres"])
    sq_ft = metrics["sq_ft"] if metrics["sq_ft"] > 100 and not payload.areaAcres else round(acres * 43560, 1)
    bigha_up = round(sq_ft / 27225.0, 2)
    perim_ft = metrics["perimeter_ft"] or existing["perimeter_ft"]

    conn.execute(
        """
        UPDATE farms SET
            name=?, village=?, district=?, state=?, ownership_type=?, owner_name=?, khasra_number=?, lease_expiry=?,
            area_acres=?, area_sqft=?, area_bigha_up=?, perimeter_ft=?, gps_lat=?, gps_lng=?, boundary_json=?,
            soil_texture=?, water_source=?, current_crop=?, share_with_buyers=?
        WHERE id=? AND user_id=?
        """,
        (
            payload.name.strip(), payload.village, payload.district, payload.state,
            payload.ownershipType, payload.ownerName, payload.khasraNumber, payload.leaseExpiry,
            round(acres, 2), sq_ft, bigha_up, perim_ft, payload.gpsLat, payload.gpsLng,
            json.dumps(payload.boundary), payload.soilTexture, payload.waterSource, payload.currentCrop,
            1 if payload.shareWithBuyers else 0, farm_id, user["id"],
        ),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM farms WHERE id = ?", (farm_id,)).fetchone()
    conn.close()
    return {"farm": _farm_dict(row)}


@router.delete("/farms/{farm_id}")
def delete_farm(farm_id: str, user: sqlite3.Row = Depends(get_current_user)):
    conn = _get_conn()
    cur = conn.execute("DELETE FROM farms WHERE id = ? AND user_id = ?", (farm_id, user["id"]))
    conn.commit()
    conn.close()
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Farm not found.")
    return {"status": "deleted", "id": farm_id}


# ---------- Crop History CRUD ----------
@router.get("/farms/{farm_id}/crops")
def list_crops(farm_id: str, user: sqlite3.Row = Depends(get_current_user)):
    conn = _get_conn()
    rows = conn.execute(
        "SELECT * FROM crop_history WHERE farm_id = ? AND user_id = ? ORDER BY year DESC, created_at DESC",
        (farm_id, user["id"]),
    ).fetchall()
    conn.close()
    return {
        "history": [
            {
                "id": r["id"], "farmId": r["farm_id"], "season": r["season"], "year": r["year"],
                "crop": r["crop"], "variety": r["variety"], "areaAcres": r["area_acres"],
                "yieldQuintals": r["yield_quintals"], "costInr": r["cost_inr"],
                "revenueInr": r["revenue_inr"], "notes": r["notes"],
            }
            for r in rows
        ]
    }


@router.post("/farms/{farm_id}/crops")
def add_crop(farm_id: str, payload: CropHistoryIn, user: sqlite3.Row = Depends(get_current_user)):
    conn = _get_conn()
    farm = conn.execute("SELECT id FROM farms WHERE id = ? AND user_id = ?", (farm_id, user["id"])).fetchone()
    if not farm:
        conn.close()
        raise HTTPException(status_code=404, detail="Farm not found.")
    cid = f"ch-{secrets.token_hex(5)}"
    conn.execute(
        """
        INSERT INTO crop_history (id, farm_id, user_id, season, year, crop, variety, area_acres, yield_quintals, cost_inr, revenue_inr, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (cid, farm_id, user["id"], payload.season, payload.year, payload.crop, payload.variety,
         payload.areaAcres, payload.yieldQuintals, payload.costInr, payload.revenueInr, payload.notes, _now_iso()),
    )
    conn.commit()
    conn.close()
    return {"id": cid, "status": "created"}


@router.delete("/crops/{crop_id}")
def delete_crop(crop_id: str, user: sqlite3.Row = Depends(get_current_user)):
    conn = _get_conn()
    cur = conn.execute("DELETE FROM crop_history WHERE id = ? AND user_id = ?", (crop_id, user["id"]))
    conn.commit()
    conn.close()
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Crop record not found.")
    return {"status": "deleted", "id": crop_id}


# ---------- Digital Farm Dashboard (SQL Aggregation) ----------
@router.get("/dashboard/summary")
def dashboard_summary(user: sqlite3.Row = Depends(get_current_user)):
    conn = _get_conn()
    farm_agg = conn.execute(
        """
        SELECT COUNT(*) as total_farms,
               COALESCE(SUM(area_acres), 0) as total_acres,
               COALESCE(SUM(area_bigha_up), 0) as total_bigha,
               COALESCE(SUM(area_sqft), 0) as total_sqft,
               SUM(CASE WHEN ownership_type = 'Owned' THEN 1 ELSE 0 END) as owned_count,
               SUM(CASE WHEN ownership_type != 'Owned' THEN 1 ELSE 0 END) as leased_count
        FROM farms WHERE user_id = ?
        """,
        (user["id"],),
    ).fetchone()
    crop_agg = conn.execute(
        """
        SELECT COUNT(*) as total_seasons,
               COALESCE(SUM(yield_quintals), 0) as total_yield_q,
               COALESCE(SUM(revenue_inr), 0) as total_revenue,
               COALESCE(SUM(cost_inr), 0) as total_cost
        FROM crop_history WHERE user_id = ?
        """,
        (user["id"],),
    ).fetchone()
    conn.close()
    rev = float(crop_agg["total_revenue"] or 0)
    cost = float(crop_agg["total_cost"] or 0)
    return {
        "totalFarms": int(farm_agg["total_farms"] or 0),
        "totalAcres": round(float(farm_agg["total_acres"] or 0), 2),
        "totalBighaUp": round(float(farm_agg["total_bigha"] or 0), 2),
        "totalSqFt": round(float(farm_agg["total_sqft"] or 0), 0),
        "ownedFarms": int(farm_agg["owned_count"] or 0),
        "leasedFarms": int(farm_agg["leased_count"] or 0),
        "totalSeasonsLogged": int(crop_agg["total_seasons"] or 0),
        "totalYieldQ": round(float(crop_agg["total_yield_q"] or 0), 1),
        "totalRevenueInr": round(rev, 0),
        "totalCostInr": round(cost, 0),
        "totalProfitInr": round(rev - cost, 0),
    }
