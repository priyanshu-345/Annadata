"""
Live Farmer-to-Vendor Connectivity API (SQLite + Real-Time SSE Broadcast)
-------------------------------------------------------------------------
ZERO hardcoded/seeded fake vendors! Every vendor, invite, acceptance,
counter-offer, and live chat message is strictly user-created in real time.

Routes under `/api/vendor-connect`:
- GET    /vendors                           List real registered vendors (empty until vendors register)
- POST   /vendors/register                  Vendor self-registration
- POST   /vendors/{vendor_id}/heartbeat     Update live online presence
- DELETE /vendors/{vendor_id}               Remove vendor record
- POST   /invites                           Farmer fills full details & sends live invite (with shareable code)
- GET    /invites                           Query live invites (farmerPhone, vendorId, vendorPhone, inviteCode, status)
- GET    /invites/{invite_id}               Get single invite by ID or inviteCode
- POST   /invites/{invite_id}/respond       Vendor accepts / declines (with optional counter rate & note)
- POST   /invites/{invite_id}/cancel        Farmer cancels pending invite
- DELETE /invites/{invite_id}               Delete invite + its chat messages
- GET    /invites/{invite_id}/messages      Get live messages for an invite
- POST   /invites/{invite_id}/messages      Send live message (only when ACCEPTED)
- GET    /stream                            Real-time Server-Sent Events (SSE) notifications
"""

from __future__ import annotations

import asyncio
import json
import secrets
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from backend.module_a_api import DB_PATH

router = APIRouter(prefix="/api/vendor-connect", tags=["Live Farmer-to-Vendor Connect"])

# In-memory SSE subscriber queues for instant real-time UI updates
_subscribers: List[asyncio.Queue] = []


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(str(DB_PATH))
    c.row_factory = sqlite3.Row
    return c


def _broadcast(event_type: str, payload: Dict[str, Any]) -> None:
    msg = f"data: {json.dumps({'type': event_type, 'payload': payload, 'ts': _now_iso()})}\n\n"
    dead: List[asyncio.Queue] = []
    for q in _subscribers:
        try:
            q.put_nowait(msg)
        except Exception:
            dead.append(q)
    for d in dead:
        if d in _subscribers:
            _subscribers.remove(d)


def init_vendor_connect_db() -> None:
    c = _conn()
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS vc_vendors (
            id TEXT PRIMARY KEY,
            vendor_name TEXT NOT NULL,
            business_name TEXT NOT NULL,
            category TEXT NOT NULL,
            phone TEXT NOT NULL,
            email TEXT DEFAULT '',
            village_market TEXT DEFAULT '',
            district TEXT DEFAULT '',
            state TEXT DEFAULT '',
            license_no TEXT DEFAULT '',
            specialties TEXT DEFAULT '',
            delivery_available INTEGER DEFAULT 1,
            is_online INTEGER DEFAULT 1,
            last_seen_at TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS vc_invites (
            id TEXT PRIMARY KEY,
            invite_code TEXT UNIQUE NOT NULL,
            vendor_id TEXT,
            target_vendor_name TEXT DEFAULT '',
            target_vendor_phone TEXT DEFAULT '',
            target_vendor_email TEXT DEFAULT '',
            category TEXT NOT NULL,
            invite_type TEXT DEFAULT 'buy_inputs',
            farmer_name TEXT NOT NULL,
            farmer_phone TEXT NOT NULL,
            farmer_email TEXT DEFAULT '',
            village TEXT DEFAULT '',
            district TEXT DEFAULT '',
            state TEXT DEFAULT '',
            field_bigha REAL DEFAULT 0,
            gps_lat REAL,
            gps_lng REAL,
            crop_or_item TEXT NOT NULL,
            quantity_label TEXT DEFAULT '',
            expected_rate_inr REAL DEFAULT 0,
            preferred_date TEXT DEFAULT '',
            message TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'PENDING',
            vendor_response_note TEXT DEFAULT '',
            vendor_counter_rate_inr REAL,
            accepted_by_vendor_name TEXT DEFAULT '',
            accepted_by_vendor_phone TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS vc_messages (
            id TEXT PRIMARY KEY,
            invite_id TEXT NOT NULL,
            sender_role TEXT NOT NULL,
            sender_name TEXT NOT NULL,
            body TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    c.commit()
    c.close()


init_vendor_connect_db()


def _row_to_vendor(r: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": r["id"],
        "vendorName": r["vendor_name"],
        "businessName": r["business_name"],
        "category": r["category"],
        "phone": r["phone"],
        "email": r["email"],
        "villageMarket": r["village_market"],
        "district": r["district"],
        "state": r["state"],
        "licenseNo": r["license_no"],
        "specialties": [s.strip() for s in (r["specialties"] or "").split(",") if s.strip()],
        "deliveryAvailable": bool(r["delivery_available"]),
        "isOnline": bool(r["is_online"]),
        "lastSeenAt": r["last_seen_at"],
        "createdAt": r["created_at"],
    }


def _row_to_invite(r: sqlite3.Row, msg_count: int = 0) -> Dict[str, Any]:
    return {
        "id": r["id"],
        "inviteCode": r["invite_code"],
        "vendorId": r["vendor_id"],
        "targetVendorName": r["target_vendor_name"],
        "targetVendorPhone": r["target_vendor_phone"],
        "targetVendorEmail": r["target_vendor_email"],
        "category": r["category"],
        "inviteType": r["invite_type"],
        "farmerName": r["farmer_name"],
        "farmerPhone": r["farmer_phone"],
        "farmerEmail": r["farmer_email"],
        "village": r["village"],
        "district": r["district"],
        "state": r["state"],
        "fieldBigha": r["field_bigha"],
        "gpsLat": r["gps_lat"],
        "gpsLng": r["gps_lng"],
        "cropOrItem": r["crop_or_item"],
        "quantityLabel": r["quantity_label"],
        "expectedRateInr": r["expected_rate_inr"],
        "preferredDate": r["preferred_date"],
        "message": r["message"],
        "status": r["status"],
        "vendorResponseNote": r["vendor_response_note"],
        "vendorCounterRateInr": r["vendor_counter_rate_inr"],
        "acceptedByVendorName": r["accepted_by_vendor_name"],
        "acceptedByVendorPhone": r["accepted_by_vendor_phone"],
        "messageCount": msg_count,
        "createdAt": r["created_at"],
        "updatedAt": r["updated_at"],
    }


class VendorRegisterIn(BaseModel):
    vendorName: str
    businessName: str
    category: str = "Khad & Fertilizer"
    phone: str
    email: str = ""
    villageMarket: str = ""
    district: str = ""
    state: str = ""
    licenseNo: str = ""
    specialties: str = ""
    deliveryAvailable: bool = True


class HeartbeatIn(BaseModel):
    isOnline: bool = True


class InviteCreateIn(BaseModel):
    vendorId: Optional[str] = None
    targetVendorName: str = ""
    targetVendorPhone: str = ""
    targetVendorEmail: str = ""
    category: str = "Crop Buyer"
    inviteType: str = "sell_crop"
    farmerName: str
    farmerPhone: str
    farmerEmail: str = ""
    village: str = ""
    district: str = ""
    state: str = ""
    fieldBigha: float = 0
    gpsLat: Optional[float] = None
    gpsLng: Optional[float] = None
    cropOrItem: str
    quantityLabel: str = ""
    expectedRateInr: float = 0
    preferredDate: str = ""
    message: str = ""


class InviteRespondIn(BaseModel):
    action: str  # 'accept' | 'decline'
    vendorId: Optional[str] = None
    vendorName: str = ""
    vendorPhone: str = ""
    counterRateInr: Optional[float] = None
    responseNote: str = ""


class MessageIn(BaseModel):
    senderRole: str  # 'farmer' | 'vendor'
    senderName: str
    body: str


@router.get("/stream")
async def live_stream():
    q: asyncio.Queue = asyncio.Queue(maxsize=50)
    _subscribers.append(q)

    async def event_gen():
        yield f"data: {json.dumps({'type': 'connected', 'ts': _now_iso()})}\n\n"
        try:
            while True:
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=20.0)
                    yield msg
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            if q in _subscribers:
                _subscribers.remove(q)

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/vendors")
def list_vendors(category: Optional[str] = None, q: Optional[str] = None):
    c = _conn()
    sql = "SELECT * FROM vc_vendors WHERE 1=1"
    params: List[Any] = []
    if category and category != "All":
        sql += " AND category = ?"
        params.append(category)
    if q and q.strip():
        like = f"%{q.strip()}%"
        sql += " AND (business_name LIKE ? OR vendor_name LIKE ? OR district LIKE ? OR phone LIKE ? OR specialties LIKE ?)"
        params.extend([like, like, like, like, like])
    sql += " ORDER BY is_online DESC, created_at DESC"
    rows = c.execute(sql, params).fetchall()
    c.close()
    return {"vendors": [_row_to_vendor(r) for r in rows], "count": len(rows)}


@router.post("/vendors/register")
def register_vendor(payload: VendorRegisterIn):
    if not payload.vendorName.strip() or not payload.businessName.strip() or not payload.phone.strip():
        raise HTTPException(status_code=400, detail="Vendor name, business/shop name, and phone are required.")
    now = _now_iso()
    phone_clean = "".join(ch for ch in payload.phone if ch.isdigit())[-10:] or payload.phone.strip()

    c = _conn()
    existing = c.execute("SELECT * FROM vc_vendors WHERE phone = ?", (phone_clean,)).fetchone()
    if existing:
        c.execute(
            """
            UPDATE vc_vendors
            SET vendor_name=?, business_name=?, category=?, email=?, village_market=?,
                district=?, state=?, license_no=?, specialties=?, delivery_available=?,
                is_online=1, last_seen_at=?
            WHERE id=?
            """,
            (
                payload.vendorName.strip(), payload.businessName.strip(), payload.category,
                payload.email.strip(), payload.villageMarket.strip(), payload.district.strip(),
                payload.state.strip(), payload.licenseNo.strip(), payload.specialties.strip(),
                1 if payload.deliveryAvailable else 0, now, existing["id"],
            ),
        )
        c.commit()
        row = c.execute("SELECT * FROM vc_vendors WHERE id=?", (existing["id"],)).fetchone()
        c.close()
        out = _row_to_vendor(row)
        _broadcast("vendor_updated", out)
        return {"vendor": out, "updated": True}

    vid = f"VND-{secrets.token_hex(3).upper()}"
    c.execute(
        """
        INSERT INTO vc_vendors (
            id, vendor_name, business_name, category, phone, email, village_market,
            district, state, license_no, specialties, delivery_available, is_online, last_seen_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        """,
        (
            vid, payload.vendorName.strip(), payload.businessName.strip(), payload.category,
            phone_clean, payload.email.strip(), payload.villageMarket.strip(),
            payload.district.strip(), payload.state.strip(), payload.licenseNo.strip(),
            payload.specialties.strip(), 1 if payload.deliveryAvailable else 0, now, now,
        ),
    )
    c.commit()
    row = c.execute("SELECT * FROM vc_vendors WHERE id=?", (vid,)).fetchone()
    c.close()
    out = _row_to_vendor(row)
    _broadcast("vendor_registered", out)
    return {"vendor": out, "updated": False}


@router.post("/vendors/{vendor_id}/heartbeat")
def vendor_heartbeat(vendor_id: str, payload: HeartbeatIn):
    c = _conn()
    now = _now_iso()
    cur = c.execute(
        "UPDATE vc_vendors SET is_online=?, last_seen_at=? WHERE id=?",
        (1 if payload.isOnline else 0, now, vendor_id),
    )
    if cur.rowcount == 0:
        c.close()
        raise HTTPException(status_code=404, detail="Vendor not found.")
    c.commit()
    row = c.execute("SELECT * FROM vc_vendors WHERE id=?", (vendor_id,)).fetchone()
    c.close()
    out = _row_to_vendor(row)
    _broadcast("vendor_presence", {"id": vendor_id, "isOnline": out["isOnline"]})
    return {"vendor": out}


@router.delete("/vendors/{vendor_id}")
def delete_vendor(vendor_id: str):
    c = _conn()
    c.execute("DELETE FROM vc_vendors WHERE id=?", (vendor_id,))
    c.commit()
    c.close()
    _broadcast("vendor_deleted", {"id": vendor_id})
    return {"deleted": True, "id": vendor_id}


@router.post("/invites")
def create_invite(payload: InviteCreateIn):
    if not payload.farmerName.strip() or not payload.farmerPhone.strip() or not payload.cropOrItem.strip():
        raise HTTPException(status_code=400, detail="Farmer name, phone, and crop/item requirement are required.")
    now = _now_iso()
    inv_id = f"INV-{secrets.token_hex(3).upper()}"
    invite_code = f"ANX-{secrets.token_hex(2).upper()}"
    farmer_phone = "".join(ch for ch in payload.farmerPhone if ch.isdigit())[-10:] or payload.farmerPhone.strip()
    target_phone = "".join(ch for ch in payload.targetVendorPhone if ch.isdigit())[-10:] if payload.targetVendorPhone.strip() else ""

    c = _conn()
    t_name = payload.targetVendorName.strip()
    t_email = payload.targetVendorEmail.strip()
    if payload.vendorId:
        vrow = c.execute("SELECT * FROM vc_vendors WHERE id=?", (payload.vendorId,)).fetchone()
        if vrow:
            if not t_name:
                t_name = f"{vrow['business_name']} ({vrow['vendor_name']})"
            if not target_phone:
                target_phone = vrow["phone"]
            if not t_email:
                t_email = vrow["email"]

    c.execute(
        """
        INSERT INTO vc_invites (
            id, invite_code, vendor_id, target_vendor_name, target_vendor_phone, target_vendor_email,
            category, invite_type, farmer_name, farmer_phone, farmer_email,
            village, district, state, field_bigha, gps_lat, gps_lng,
            crop_or_item, quantity_label, expected_rate_inr, preferred_date, message,
            status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
        """,
        (
            inv_id, invite_code, payload.vendorId or None, t_name, target_phone, t_email,
            payload.category, payload.inviteType,
            payload.farmerName.strip(), farmer_phone, payload.farmerEmail.strip(),
            payload.village.strip(), payload.district.strip(), payload.state.strip(),
            float(payload.fieldBigha or 0), payload.gpsLat, payload.gpsLng,
            payload.cropOrItem.strip(), payload.quantityLabel.strip(),
            float(payload.expectedRateInr or 0), payload.preferredDate.strip(),
            payload.message.strip(), now, now,
        ),
    )
    c.commit()
    row = c.execute("SELECT * FROM vc_invites WHERE id=?", (inv_id,)).fetchone()
    c.close()
    out = _row_to_invite(row, 0)
    _broadcast("invite_created", out)
    return {"invite": out}


@router.get("/invites")
def list_invites(
    farmerPhone: Optional[str] = None,
    vendorId: Optional[str] = None,
    vendorPhone: Optional[str] = None,
    inviteCode: Optional[str] = None,
    status: Optional[str] = None,
):
    c = _conn()
    sql = "SELECT * FROM vc_invites WHERE 1=1"
    params: List[Any] = []
    if farmerPhone and farmerPhone.strip():
        fp = "".join(ch for ch in farmerPhone if ch.isdigit())[-10:] or farmerPhone.strip()
        sql += " AND farmer_phone LIKE ?"
        params.append(f"%{fp}%")
    if vendorId and vendorId.strip():
        sql += " AND (vendor_id = ? OR vendor_id IS NULL)"
        params.append(vendorId.strip())
    if vendorPhone and vendorPhone.strip():
        vp = "".join(ch for ch in vendorPhone if ch.isdigit())[-10:] or vendorPhone.strip()
        sql += " AND (target_vendor_phone LIKE ? OR accepted_by_vendor_phone LIKE ? OR target_vendor_phone = '')"
        params.extend([f"%{vp}%", f"%{vp}%"])
    if inviteCode and inviteCode.strip():
        sql += " AND UPPER(invite_code) = UPPER(?)"
        params.append(inviteCode.strip())
    if status and status != "ALL":
        sql += " AND status = ?"
        params.append(status.upper())
    sql += " ORDER BY updated_at DESC"
    rows = c.execute(sql, params).fetchall()

    result = []
    for r in rows:
        cnt = c.execute("SELECT COUNT(*) FROM vc_messages WHERE invite_id=?", (r["id"],)).fetchone()[0]
        result.append(_row_to_invite(r, cnt))
    c.close()
    return {"invites": result, "count": len(result)}


@router.get("/invites/{key}")
def get_invite(key: str):
    c = _conn()
    row = c.execute("SELECT * FROM vc_invites WHERE id=? OR UPPER(invite_code)=UPPER(?)", (key, key)).fetchone()
    if not row:
        c.close()
        raise HTTPException(status_code=404, detail="Invite not found.")
    cnt = c.execute("SELECT COUNT(*) FROM vc_messages WHERE invite_id=?", (row["id"],)).fetchone()[0]
    c.close()
    return {"invite": _row_to_invite(row, cnt)}


@router.post("/invites/{invite_id}/respond")
def respond_invite(invite_id: str, payload: InviteRespondIn):
    action = payload.action.strip().lower()
    if action not in ("accept", "decline"):
        raise HTTPException(status_code=400, detail="Action must be 'accept' or 'decline'.")
    c = _conn()
    row = c.execute("SELECT * FROM vc_invites WHERE id=? OR UPPER(invite_code)=UPPER(?)", (invite_id, invite_id)).fetchone()
    if not row:
        c.close()
        raise HTTPException(status_code=404, detail="Invite not found.")

    new_status = "ACCEPTED" if action == "accept" else "DECLINED"
    now = _now_iso()
    v_name = payload.vendorName.strip() or row["target_vendor_name"] or "Verified Vendor"
    v_phone = "".join(ch for ch in payload.vendorPhone if ch.isdigit())[-10:] if payload.vendorPhone.strip() else row["target_vendor_phone"]

    c.execute(
        """
        UPDATE vc_invites
        SET status=?, vendor_id=COALESCE(?, vendor_id),
            vendor_response_note=?, vendor_counter_rate_inr=?,
            accepted_by_vendor_name=?, accepted_by_vendor_phone=?,
            updated_at=?
        WHERE id=?
        """,
        (
            new_status, payload.vendorId or None,
            payload.responseNote.strip(), payload.counterRateInr,
            v_name, v_phone, now, row["id"],
        ),
    )

    # Seed an automatic system confirmation message inside chat on accept (real event, not fake demo data)
    if new_status == "ACCEPTED":
        mid = f"MSG-{secrets.token_hex(3).upper()}"
        summary = f"Invite ACCEPTED by {v_name}."
        if payload.counterRateInr:
            summary += f" Counter rate: ₹{payload.counterRateInr:,.0f}."
        if payload.responseNote.strip():
            summary += f" Note: {payload.responseNote.strip()}"
        c.execute(
            "INSERT INTO vc_messages (id, invite_id, sender_role, sender_name, body, created_at) VALUES (?, ?, 'vendor', ?, ?, ?)",
            (mid, row["id"], v_name, summary, now),
        )

    c.commit()
    updated = c.execute("SELECT * FROM vc_invites WHERE id=?", (row["id"],)).fetchone()
    cnt = c.execute("SELECT COUNT(*) FROM vc_messages WHERE invite_id=?", (row["id"],)).fetchone()[0]
    c.close()
    out = _row_to_invite(updated, cnt)
    _broadcast("invite_responded", out)
    return {"invite": out}


@router.post("/invites/{invite_id}/cancel")
def cancel_invite(invite_id: str):
    c = _conn()
    now = _now_iso()
    cur = c.execute("UPDATE vc_invites SET status='CANCELLED', updated_at=? WHERE id=? AND status='PENDING'", (now, invite_id))
    if cur.rowcount == 0:
        c.close()
        raise HTTPException(status_code=404, detail="Pending invite not found.")
    c.commit()
    row = c.execute("SELECT * FROM vc_invites WHERE id=?", (invite_id,)).fetchone()
    c.close()
    out = _row_to_invite(row, 0)
    _broadcast("invite_cancelled", out)
    return {"invite": out}


@router.delete("/invites/{invite_id}")
def delete_invite(invite_id: str):
    c = _conn()
    c.execute("DELETE FROM vc_messages WHERE invite_id=?", (invite_id,))
    c.execute("DELETE FROM vc_invites WHERE id=?", (invite_id,))
    c.commit()
    c.close()
    _broadcast("invite_deleted", {"id": invite_id})
    return {"deleted": True, "id": invite_id}


@router.get("/invites/{invite_id}/messages")
def list_messages(invite_id: str):
    c = _conn()
    rows = c.execute(
        "SELECT * FROM vc_messages WHERE invite_id=? ORDER BY created_at ASC",
        (invite_id,),
    ).fetchall()
    c.close()
    return {
        "messages": [
            {
                "id": r["id"],
                "inviteId": r["invite_id"],
                "senderRole": r["sender_role"],
                "senderName": r["sender_name"],
                "body": r["body"],
                "createdAt": r["created_at"],
            }
            for r in rows
        ]
    }


@router.post("/invites/{invite_id}/messages")
def send_message(invite_id: str, payload: MessageIn):
    if not payload.body.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")
    c = _conn()
    inv = c.execute("SELECT * FROM vc_invites WHERE id=?", (invite_id,)).fetchone()
    if not inv:
        c.close()
        raise HTTPException(status_code=404, detail="Invite not found.")
    if inv["status"] != "ACCEPTED":
        c.close()
        raise HTTPException(status_code=400, detail="Live chat opens only after the vendor accepts the invite.")
    mid = f"MSG-{secrets.token_hex(3).upper()}"
    now = _now_iso()
    c.execute(
        "INSERT INTO vc_messages (id, invite_id, sender_role, sender_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (mid, invite_id, payload.senderRole, payload.senderName.strip() or payload.senderRole, payload.body.strip(), now),
    )
    c.execute("UPDATE vc_invites SET updated_at=? WHERE id=?", (now, invite_id))
    c.commit()
    c.close()
    msg_out = {
        "id": mid,
        "inviteId": invite_id,
        "senderRole": payload.senderRole,
        "senderName": payload.senderName.strip() or payload.senderRole,
        "body": payload.body.strip(),
        "createdAt": now,
    }
    _broadcast("message_sent", msg_out)
    return {"message": msg_out}
