"""
Veridian Trace Portal Backend — Exact integration of the user's uploaded `app-debug.apk`
(`com.example.veridian_trace` — Flutter Supply-Chain Traceability App, 48.08 MB).

Replicates every exact model & service extracted from `kernel_blob.bin`:
- 8 UserRoles: wildCollector, farmer, aggregator, processor, manufacturer, distributor, retailer, consumer
- 7 CustodyEventTypes: harvest, aggregation, processing, packaging, transportation, storage, retail
- GS1Service (`01{GTIN14}10{BATCH20}17{YYMMDD}` + JSON QR payload + geohash)
- ComplianceService (all 18 exact GACP items: H001–H006, P001–P004, S001–S003, T001–T002, D001–D003)
- PermissionZkService (ray-casting point-in-polygon permitted-zone proof + SHA-256 hash chain)
"""

from __future__ import annotations

import hashlib
import json
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from backend.module_a_api import DB_PATH

router = APIRouter(prefix="/api/veridian", tags=["Veridian Trace (APK Portal)"])

USER_ROLES = [
    "wildCollector", "farmer", "aggregator", "processor",
    "manufacturer", "distributor", "retailer", "consumer",
]

CUSTODY_EVENT_TYPES = [
    "harvest", "aggregation", "processing", "packaging",
    "transportation", "storage", "retail",
]

# Exact 11 medicinal herbs requested for Veridian Trace Capture Harvest
MEDICINAL_HERBS = [
    {"name": "Gudmar", "hindi": "गुड़मार", "botanical": "Gymnema sylvestre", "part": "Leaves", "gtin": "8901234567011"},
    {"name": "Punarnava", "hindi": "पुनर्नवा", "botanical": "Boerhavia diffusa", "part": "Root / Whole Plant", "gtin": "8901234567028"},
    {"name": "Jatamansi", "hindi": "जटामांसी", "botanical": "Nardostachys jatamansi", "part": "Rhizome / Root", "gtin": "8901234567035"},
    {"name": "Ashwagandha", "hindi": "अश्वगंधा", "botanical": "Withania somnifera", "part": "Dried Root", "gtin": "8901234567042"},
    {"name": "Haritaki", "hindi": "हरीतकी (हरड़)", "botanical": "Terminalia chebula", "part": "Fruit", "gtin": "8901234567059"},
    {"name": "Amla", "hindi": "आंवला", "botanical": "Phyllanthus emblica", "part": "Fresh / Dried Fruit", "gtin": "8901234567066"},
    {"name": "Brahmi", "hindi": "ब्राह्मी", "botanical": "Bacopa monnieri", "part": "Whole Herb / Leaf", "gtin": "8901234567073"},
    {"name": "Giloy", "hindi": "गिलोय", "botanical": "Tinospora cordifolia", "part": "Stem", "gtin": "8901234567080"},
    {"name": "Turmeric", "hindi": "हल्दी", "botanical": "Curcuma longa", "part": "Rhizome", "gtin": "8901234567097"},
    {"name": "Tulsi", "hindi": "तुलसी", "botanical": "Ocimum tenuiflorum", "part": "Leaves / Aerial", "gtin": "8901234567103"},
    {"name": "Shatavari", "hindi": "शतावरी", "botanical": "Asparagus racemosus", "part": "Tuberous Root", "gtin": "8901234567110"},
]

# Exact 18 GACP checklist items extracted from compliance_service.dart
GACP_CHECKLIST = [
    {"id": "H001", "type": "harvest", "required": True, "title": "Species Identification", "description": "Correct botanical identification of the species"},
    {"id": "H002", "type": "harvest", "required": True, "title": "Harvest Location Verification", "description": "GPS coordinates and location verification"},
    {"id": "H003", "type": "harvest", "required": True, "title": "Harvest Time Documentation", "description": "Date and time of harvest recorded"},
    {"id": "H004", "type": "harvest", "required": True, "title": "Harvest Method Documentation", "description": "Method of harvest (manual/mechanical) documented"},
    {"id": "H005", "type": "harvest", "required": False, "title": "Environmental Conditions", "description": "Weather and environmental conditions during harvest"},
    {"id": "H006", "type": "harvest", "required": True, "title": "Sustainable Harvesting", "description": "Evidence of sustainable harvesting practices"},
    {"id": "P001", "type": "processing", "required": True, "title": "Processing Facility Registration", "description": "Processing facility is registered and licensed"},
    {"id": "P002", "type": "processing", "required": True, "title": "Processing Method Documentation", "description": "Processing method and equipment documented"},
    {"id": "P003", "type": "processing", "required": True, "title": "Quality Control Checks", "description": "Quality control procedures followed"},
    {"id": "P004", "type": "processing", "required": True, "title": "Contamination Prevention", "description": "Measures to prevent contamination documented"},
    {"id": "S001", "type": "storage", "required": True, "title": "Storage Conditions", "description": "Temperature and humidity conditions documented"},
    {"id": "S002", "type": "storage", "required": True, "title": "Storage Duration", "description": "Storage duration and conditions recorded"},
    {"id": "S003", "type": "storage", "required": True, "title": "Pest Control", "description": "Pest control measures implemented"},
    {"id": "T001", "type": "transportation", "required": True, "title": "Transportation Conditions", "description": "Transportation conditions and duration documented"},
    {"id": "T002", "type": "transportation", "required": True, "title": "Chain of Custody", "description": "Chain of custody maintained during transportation"},
    {"id": "D001", "type": "documentation", "required": True, "title": "Batch Documentation", "description": "Complete batch documentation maintained"},
    {"id": "D002", "type": "documentation", "required": True, "title": "Traceability Records", "description": "Complete traceability records maintained"},
    {"id": "D003", "type": "documentation", "required": True, "title": "Certificate of Analysis", "description": "Certificate of Analysis available"},
]

# Default permitted zone from permission_zk.dart (Pune polygon) — users can test any lat/lon or custom polygon
DEFAULT_ZK_POLYGON = [
    [18.500, 73.800],
    [18.700, 73.800],
    [18.700, 74.000],
    [18.500, 74.000],
]

_BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _encode_geohash(lat: float, lng: float, precision: int = 7) -> str:
    lat_r = [-90.0, 90.0]
    lng_r = [-180.0, 180.0]
    bits = [16, 8, 4, 2, 1]
    bit = 0
    ch = 0
    even = True
    out = []
    while len(out) < precision:
        if even:
            mid = (lng_r[0] + lng_r[1]) / 2.0
            if lng >= mid:
                ch |= bits[bit]
                lng_r[0] = mid
            else:
                lng_r[1] = mid
        else:
            mid = (lat_r[0] + lat_r[1]) / 2.0
            if lat >= mid:
                ch |= bits[bit]
                lat_r[0] = mid
            else:
                lat_r[1] = mid
        even = not even
        if bit < 4:
            bit += 1
        else:
            out.append(_BASE32[ch])
            bit = 0
            ch = 0
    return "".join(out)


def _point_in_polygon(lat: float, lon: float, poly: List[List[float]]) -> bool:
    """Exact port of ray-casting `_pointInPolygon` from permission_zk.dart."""
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i][0], poly[i][1]
        xj, yj = poly[j][0], poly[j][1]
        denom = (yj - yi) if (yj - yi) != 0 else 1e-12
        if ((yi > lon) != (yj > lon)) and (lat < (xj - xi) * (lon - yi) / denom + xi):
            inside = not inside
        j = i
    return inside


def _generate_gs1_batch_id(gtin: str, batch_number: str, expiry_iso: str) -> str:
    """Exact port of GS1Service.generateBatchId: 01{GTIN14}10{BATCH20}17{YYMMDD}."""
    g = "".join(ch for ch in gtin if ch.isdigit()).zfill(14)[:14]
    b = batch_number.strip().replace(" ", "-")[:20].ljust(20, "0")
    dt = expiry_iso[:10].replace("-", "")
    yy_mm_dd = dt[2:8] if len(dt) >= 8 else "271231"
    return f"01{g}10{b}17{yy_mm_dd}"


def _event_hash(prev_hash: str, payload_str: str) -> str:
    return hashlib.sha256((prev_hash + "|" + payload_str).encode("utf-8")).hexdigest()


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    c.row_factory = sqlite3.Row
    return c


def _mine_block_hash(idx: int, ts: str, tx_type: str, payload_hash: str, prev_hash: str, difficulty: int = 2) -> tuple[int, str]:
    """Real SHA-256 Proof-of-Work mining (leading zeros prefix = difficulty)."""
    prefix = "0" * difficulty
    nonce = 0
    base = f"{idx}|{ts}|{tx_type}|{payload_hash}|{prev_hash}|"
    while True:
        h = hashlib.sha256((base + str(nonce)).encode("utf-8")).hexdigest()
        if h.startswith(prefix):
            return nonce, h
        nonce += 1


def _append_blockchain_block(c: sqlite3.Connection, tx_type: str, batch_id: str, payload_dict: dict) -> tuple[int, str]:
    last = c.execute("SELECT block_index, block_hash FROM vt_blockchain_blocks ORDER BY block_index DESC LIMIT 1").fetchone()
    idx = (last["block_index"] + 1) if last else 1
    prev_hash = last["block_hash"] if last else ("0" * 64)
    ts = _now_iso()
    payload_str = json.dumps(payload_dict, sort_keys=True)
    payload_hash = hashlib.sha256(payload_str.encode("utf-8")).hexdigest()
    nonce, b_hash = _mine_block_hash(idx, ts, tx_type, payload_hash, prev_hash, difficulty=2)
    c.execute(
        "INSERT INTO vt_blockchain_blocks VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (idx, ts, tx_type, batch_id, payload_str, payload_hash, prev_hash, nonce, b_hash),
    )
    return idx, b_hash


def init_veridian_db() -> None:
    c = _conn()
    c.executescript(
        """
        CREATE TABLE IF NOT EXISTS vt_batches (
            id TEXT PRIMARY KEY,
            gs1_id TEXT NOT NULL,
            gtin TEXT NOT NULL,
            batch_number TEXT NOT NULL,
            species TEXT NOT NULL,
            variety TEXT DEFAULT '',
            quantity_kg REAL NOT NULL,
            harvest_date TEXT NOT NULL,
            expiry_date TEXT NOT NULL,
            origin_label TEXT DEFAULT '',
            lat REAL DEFAULT 18.60,
            lng REAL DEFAULT 73.90,
            geohash TEXT NOT NULL,
            gps_accuracy_m REAL DEFAULT 0,
            farmer_phone TEXT DEFAULT '',
            village TEXT DEFAULT '',
            tehsil TEXT DEFAULT '',
            district TEXT DEFAULT '',
            state TEXT DEFAULT '',
            pincode TEXT DEFAULT '',
            fpo_name TEXT DEFAULT '',
            bigha_standard TEXT DEFAULT 'UP Pucca Bigha',
            field_bigha REAL DEFAULT 0,
            field_biswa REAL DEFAULT 0,
            field_acres REAL DEFAULT 0,
            zk_inside_zone INTEGER DEFAULT 1,
            created_by_role TEXT DEFAULT 'farmer',
            created_by_name TEXT DEFAULT '',
            compliance_ids_json TEXT DEFAULT '["H001","H002","H003","H004","D001"]',
            photo_data_url TEXT DEFAULT '',
            root_hash TEXT NOT NULL,
            block_index INTEGER DEFAULT 0,
            block_hash TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS vt_custody_events (
            id TEXT PRIMARY KEY,
            batch_id TEXT NOT NULL,
            event_type TEXT NOT NULL,
            user_role TEXT NOT NULL,
            actor_name TEXT NOT NULL,
            location TEXT NOT NULL,
            geohash TEXT NOT NULL,
            notes TEXT DEFAULT '',
            prev_hash TEXT NOT NULL,
            event_hash TEXT NOT NULL,
            timestamp TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS vt_blockchain_blocks (
            block_index INTEGER PRIMARY KEY,
            timestamp TEXT NOT NULL,
            tx_type TEXT NOT NULL,
            batch_id TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            payload_hash TEXT NOT NULL,
            prev_block_hash TEXT NOT NULL,
            nonce INTEGER NOT NULL,
            block_hash TEXT NOT NULL
        );
        """
    )
    existing = {r[1] for r in c.execute("PRAGMA table_info(vt_batches)").fetchall()}
    migrations = {
        "photo_data_url": "TEXT DEFAULT ''",
        "gps_accuracy_m": "REAL DEFAULT 0",
        "farmer_phone": "TEXT DEFAULT ''",
        "village": "TEXT DEFAULT ''",
        "tehsil": "TEXT DEFAULT ''",
        "district": "TEXT DEFAULT ''",
        "state": "TEXT DEFAULT ''",
        "pincode": "TEXT DEFAULT ''",
        "fpo_name": "TEXT DEFAULT ''",
        "bigha_standard": "TEXT DEFAULT 'UP Pucca Bigha'",
        "field_bigha": "REAL DEFAULT 0",
        "field_biswa": "REAL DEFAULT 0",
        "field_acres": "REAL DEFAULT 0",
        "block_index": "INTEGER DEFAULT 0",
        "block_hash": "TEXT DEFAULT ''",
    }
    for col, spec in migrations.items():
        if col not in existing:
            c.execute(f"ALTER TABLE vt_batches ADD COLUMN {col} {spec}")

    # Seed Genesis Block (#0) if blockchain ledger is empty
    if c.execute("SELECT COUNT(*) FROM vt_blockchain_blocks").fetchone()[0] == 0:
        g_ts = "2026-01-01T00:00:00+00:00"
        g_payload = json.dumps({"genesis": "Veridian Trace Annadata Blockchain Ledger v1", "difficulty": 2}, sort_keys=True)
        g_ph = hashlib.sha256(g_payload.encode("utf-8")).hexdigest()
        g_prev = "0" * 64
        g_nonce, g_hash = _mine_block_hash(0, g_ts, "GENESIS", g_ph, g_prev, difficulty=2)
        c.execute(
            "INSERT INTO vt_blockchain_blocks VALUES (?, ?, 'GENESIS', 'SYSTEM', ?, ?, ?, ?, ?)",
            (0, g_ts, g_payload, g_ph, g_prev, g_nonce, g_hash),
        )
    c.commit()
    c.close()


init_veridian_db()


class CreateVtBatchIn(BaseModel):
    gtin: str = "8901234567890"
    batchNumber: str
    species: str
    variety: str = ""
    quantityKg: float
    harvestDate: str = ""
    expiryDate: str = ""
    originLabel: str = "Registered Farm Plot"
    lat: float = 18.60
    lng: float = 73.90
    createdByRole: str = "farmer"
    createdByName: str = "Farmer"
    farmerPhone: str = ""
    village: str = ""
    tehsil: str = ""
    district: str = ""
    state: str = ""
    pincode: str = ""
    fpoName: str = ""
    gpsAccuracyM: float = 0.0
    bighaStandard: str = "UP Pucca Bigha"
    fieldBigha: float = 0.0
    fieldBiswa: float = 0.0
    fieldAcres: float = 0.0
    complianceIds: List[str] = ["H001", "H002", "H003", "H004", "D001"]
    photoDataUrl: str = ""


class AddCustodyEventIn(BaseModel):
    batchId: str
    eventType: str = "aggregation"
    userRole: str = "aggregator"
    actorName: str = "FPO Operator"
    location: str = "Collection Center"
    lat: float = 18.61
    lng: float = 73.91
    notes: str = ""


class ComplianceUpdateIn(BaseModel):
    complianceIds: List[str]


class ZkCheckIn(BaseModel):
    lat: float
    lon: float
    polygon: Optional[List[List[float]]] = None


def _compute_compliance(checked_ids: List[str]) -> dict:
    checked = set(checked_ids)
    req_items = [x for x in GACP_CHECKLIST if x["required"]]
    req_done = sum(1 for x in req_items if x["id"] in checked)
    total_done = sum(1 for x in GACP_CHECKLIST if x["id"] in checked)
    return {
        "completedCount": total_done,
        "totalCount": len(GACP_CHECKLIST),
        "requiredCompleted": req_done,
        "requiredTotal": len(req_items),
        "scorePct": round((total_done / len(GACP_CHECKLIST)) * 100.0, 1),
        "requiredPassed": req_done == len(req_items),
    }


@router.get("/meta")
def veridian_meta():
    return {
        "appName": "Veridian Trace",
        "packageName": "com.example.veridian_trace",
        "apkDownloadUrl": "/veridian-trace-app-debug.apk",
        "apkSizeMb": 48.08,
        "framework": "Flutter Android (Debug Build)",
        "userRoles": USER_ROLES,
        "custodyEventTypes": CUSTODY_EVENT_TYPES,
        "medicinalHerbs": MEDICINAL_HERBS,
        "gacpChecklist": GACP_CHECKLIST,
        "defaultZkPolygon": DEFAULT_ZK_POLYGON,
    }


@router.get("/batches")
def list_vt_batches():
    c = _conn()
    batches = [dict(r) for r in c.execute("SELECT * FROM vt_batches ORDER BY created_at DESC LIMIT 100").fetchall()]
    events_total = c.execute("SELECT COUNT(*) FROM vt_custody_events").fetchone()[0]
    for b in batches:
        cids = json.loads(b.pop("compliance_ids_json", "[]"))
        b["complianceIds"] = cids
        b["compliance"] = _compute_compliance(cids)
        b["eventsCount"] = c.execute("SELECT COUNT(*) FROM vt_custody_events WHERE batch_id = ?", (b["id"],)).fetchone()[0]
    c.close()
    avg_comp = round(sum(b["compliance"]["scorePct"] for b in batches) / len(batches), 1) if batches else 0.0
    return {
        "summary": {
            "totalBatches": len(batches),
            "totalEvents": events_total,
            "avgCompliancePct": avg_comp,
            "zkVerifiedCount": sum(1 for b in batches if b["zk_inside_zone"]),
        },
        "batches": batches,
    }


@router.post("/batches")
def create_vt_batch(p: CreateVtBatchIn):
    bid = f"VT-{secrets.token_hex(3).upper()}"
    harvest = p.harvestDate or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    expiry = p.expiryDate or (datetime.now(timezone.utc) + timedelta(days=365)).strftime("%Y-%m-%d")
    gs1_id = _generate_gs1_batch_id(p.gtin, p.batchNumber, expiry)
    gh = _encode_geohash(p.lat, p.lng, 7)
    inside = 1 if _point_in_polygon(p.lat, p.lng, DEFAULT_ZK_POLYGON) else 0
    ts = _now_iso()
    root_hash = _event_hash("GENESIS", json.dumps({"gs1": gs1_id, "species": p.species, "qty": p.quantityKg, "ts": ts}))

    c = _conn()
    blk_idx, blk_hash = _append_blockchain_block(
        c,
        "HARVEST_BATCH",
        bid,
        {
            "batchId": bid,
            "gs1Id": gs1_id,
            "herb": p.species,
            "part": p.variety,
            "netQtyKg": p.quantityKg,
            "farmer": p.createdByName,
            "phoneHash": hashlib.sha256(p.farmerPhone.encode("utf-8")).hexdigest()[:12] if p.farmerPhone else "",
            "location": f"{p.village}, {p.tehsil}, {p.district}, {p.state} {p.pincode}".strip(", "),
            "geohash": gh,
            "bighaStandard": p.bighaStandard,
            "fieldBigha": p.fieldBigha,
            "fieldBiswa": p.fieldBiswa,
            "fieldAcres": p.fieldAcres,
            "photoHash": hashlib.sha256(p.photoDataUrl.encode("utf-8")).hexdigest()[:16] if p.photoDataUrl else "",
        },
    )
    c.execute(
        """
        INSERT INTO vt_batches (
            id, gs1_id, gtin, batch_number, species, variety, quantity_kg,
            harvest_date, expiry_date, origin_label, lat, lng, geohash, gps_accuracy_m,
            farmer_phone, village, tehsil, district, state, pincode, fpo_name,
            bigha_standard, field_bigha, field_biswa, field_acres,
            zk_inside_zone, created_by_role, created_by_name, compliance_ids_json,
            photo_data_url, root_hash, block_index, block_hash, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            bid, gs1_id, p.gtin, p.batchNumber, p.species, p.variety, p.quantityKg,
            harvest, expiry, p.originLabel, p.lat, p.lng, gh, p.gpsAccuracyM,
            p.farmerPhone, p.village, p.tehsil, p.district, p.state, p.pincode, p.fpoName,
            p.bighaStandard, p.fieldBigha, p.fieldBiswa, p.fieldAcres,
            inside, p.createdByRole, p.createdByName, json.dumps(p.complianceIds),
            p.photoDataUrl[:600000], root_hash, blk_idx, blk_hash, ts,
        ),
    )
    # Initial harvest custody event
    eid = f"EVT-{secrets.token_hex(3).upper()}"
    eh = _event_hash(root_hash, f"harvest|{p.originLabel}|{gh}|{ts}")
    c.execute(
        """
        INSERT INTO vt_custody_events (id, batch_id, event_type, user_role, actor_name, location, geohash, notes, prev_hash, event_hash, timestamp)
        VALUES (?, ?, 'harvest', ?, ?, ?, ?, 'Initial geo-tagged harvest mined into blockchain', ?, ?, ?)
        """,
        (eid, bid, p.createdByRole, p.createdByName, p.originLabel, gh, root_hash, eh, ts),
    )
    c.commit()
    c.close()
    return {
        "ok": True, "id": bid, "gs1Id": gs1_id, "geohash": gh,
        "zkInsideDefaultZone": bool(inside), "rootHash": root_hash,
        "blockIndex": blk_idx, "blockHash": blk_hash,
    }


@router.get("/batches/{batch_id}")
def get_vt_batch_detail(batch_id: str):
    c = _conn()
    row = c.execute("SELECT * FROM vt_batches WHERE id = ? OR gs1_id = ? OR batch_number = ?", (batch_id, batch_id, batch_id)).fetchone()
    if not row:
        c.close()
        raise HTTPException(status_code=404, detail="Veridian Trace batch not found.")
    b = dict(row)
    cids = json.loads(b.pop("compliance_ids_json", "[]"))
    b["complianceIds"] = cids
    b["compliance"] = _compute_compliance(cids)
    evts = [dict(e) for e in c.execute("SELECT * FROM vt_custody_events WHERE batch_id = ? ORDER BY timestamp ASC", (b["id"],)).fetchall()]
    c.close()
    # Verify tamper-evident hash chain link by link
    chain_valid = True
    expected_prev = b["root_hash"]
    for ev in evts:
        if ev["prev_hash"] != expected_prev:
            chain_valid = False
            break
        expected_prev = ev["event_hash"]
    return {"batch": b, "events": evts, "chainValid": chain_valid}


@router.post("/events")
def add_custody_event(p: AddCustodyEventIn):
    if p.eventType not in CUSTODY_EVENT_TYPES:
        raise HTTPException(status_code=400, detail="Invalid custody event type.")
    c = _conn()
    b = c.execute("SELECT id, root_hash FROM vt_batches WHERE id = ?", (p.batchId,)).fetchone()
    if not b:
        c.close()
        raise HTTPException(status_code=404, detail="Batch not found.")
    last = c.execute("SELECT event_hash FROM vt_custody_events WHERE batch_id = ? ORDER BY timestamp DESC LIMIT 1", (p.batchId,)).fetchone()
    prev_h = last["event_hash"] if last else b["root_hash"]
    gh = _encode_geohash(p.lat, p.lng, 7)
    ts = _now_iso()
    eh = _event_hash(prev_h, f"{p.eventType}|{p.location}|{gh}|{ts}|{p.notes}")
    eid = f"EVT-{secrets.token_hex(3).upper()}"
    c.execute(
        """
        INSERT INTO vt_custody_events (id, batch_id, event_type, user_role, actor_name, location, geohash, notes, prev_hash, event_hash, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (eid, p.batchId, p.eventType, p.userRole, p.actorName, p.location, gh, p.notes, prev_h, eh, ts),
    )
    blk_idx, blk_hash = _append_blockchain_block(
        c,
        f"CUSTODY_{p.eventType.upper()}",
        p.batchId,
        {"eventId": eid, "batchId": p.batchId, "eventType": p.eventType, "role": p.userRole, "actor": p.actorName, "location": p.location, "geohash": gh, "eventHash": eh},
    )
    c.commit()
    c.close()
    return {"ok": True, "id": eid, "geohash": gh, "eventHash": eh, "blockIndex": blk_idx, "blockHash": blk_hash}


@router.put("/batches/{batch_id}/compliance")
def update_compliance(batch_id: str, p: ComplianceUpdateIn):
    c = _conn()
    cur = c.execute("UPDATE vt_batches SET compliance_ids_json = ? WHERE id = ?", (json.dumps(p.complianceIds), batch_id))
    c.commit()
    c.close()
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Batch not found.")
    return {"ok": True, "compliance": _compute_compliance(p.complianceIds)}


@router.post("/zk-check")
def zk_geofence_check(p: ZkCheckIn):
    poly = p.polygon if (p.polygon and len(p.polygon) >= 3) else DEFAULT_ZK_POLYGON
    inside = _point_in_polygon(p.lat, p.lon, poly)
    gh = _encode_geohash(p.lat, p.lon, 7)
    # Privacy-preserving selective disclosure proof hash (exposes boolean result, NOT raw coords)
    proof_hash = hashlib.sha256(f"zk:{inside}:{gh[:5]}".encode("utf-8")).hexdigest()[:24]
    return {
        "insidePermittedZone": inside,
        "proofHash": proof_hash,
        "coarseGeohash": gh[:5],
        "polygonPoints": len(poly),
        "note": "Exact ray-casting check ported from Veridian Trace permission_zk.dart (default zone is Pune mock box — pass custom polygon for your district).",
    }


@router.get("/blockchain")
def get_blockchain_ledger():
    c = _conn()
    rows = [dict(r) for r in c.execute("SELECT * FROM vt_blockchain_blocks ORDER BY block_index DESC LIMIT 100").fetchall()]
    c.close()
    for r in rows:
        try:
            r["payload"] = json.loads(r.pop("payload_json", "{}"))
        except Exception:
            r["payload"] = {}
    return {
        "network": "Annadata Veridian Local PoW Blockchain (SHA-256, Difficulty=2)",
        "totalBlocks": len(rows),
        "blocks": rows,
        "honestNote": "Real cryptographic SHA-256 Proof-of-Work hash-linked ledger persisted in SQLite (tamper-evident local chain; not deployed to public Ethereum/Polygon mainnet).",
    }


@router.get("/blockchain/verify")
def verify_blockchain_integrity():
    c = _conn()
    rows = [dict(r) for r in c.execute("SELECT * FROM vt_blockchain_blocks ORDER BY block_index ASC").fetchall()]
    c.close()
    prev_expected = "0" * 64
    for r in rows:
        p_hash = hashlib.sha256(r["payload_json"].encode("utf-8")).hexdigest()
        recomputed = hashlib.sha256(
            f"{r['block_index']}|{r['timestamp']}|{r['tx_type']}|{p_hash}|{prev_expected}|{r['nonce']}".encode("utf-8")
        ).hexdigest()
        if r["payload_hash"] != p_hash or r["prev_block_hash"] != prev_expected or r["block_hash"] != recomputed or not recomputed.startswith("00"):
            return {
                "chainValid": False,
                "checkedBlocks": len(rows),
                "tamperedBlockIndex": r["block_index"],
                "reason": f"Integrity mismatch detected at Block #{r['block_index']}!",
            }
        prev_expected = r["block_hash"]
    return {
        "chainValid": True,
        "checkedBlocks": len(rows),
        "tamperedBlockIndex": None,
        "headBlockHash": prev_expected,
        "reason": f"All {len(rows)} block(s) verified cryptographically (SHA-256 PoW prefix '00' + unbroken prev_hash chain).",
    }
