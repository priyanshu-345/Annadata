"""
Idempotent Migration Script: Local SQLite (`backend/annadata.db`) -> Supabase Postgres.

Usage (after pasting keys into backend/.env and running supabase/schema.sql in SQL Editor):
    python -m backend.migrate_sqlite_to_supabase

Safe to run multiple times — uses ON CONFLICT / merge-duplicates upsert so zero rows duplicate.
"""

from __future__ import annotations

import sqlite3
import sys
from pathlib import Path
from typing import Dict, List

from backend.supabase_client import (
    get_supabase_url,
    is_supabase_configured,
    supabase_upsert,
)

DB_PATH = Path(__file__).resolve().parent / "annadata.db"

# Ordered so FK parent tables migrate before child tables
ACTIVE_TABLES: List[tuple[str, str]] = [
    ("users", "id"),
    ("farms", "id"),
    ("crop_history", "id"),
    ("plot_sowing", "plot_id"),
    ("measured_fields", "id"),
    ("farm_layouts", "id"),
    ("farm_water_fert_logs", "id"),
    ("soil_cards", "id"),
    ("soil_moisture_logs", "id"),
    ("crop_plans", "id"),
    ("input_plans", "id"),
    ("irrigation_logs", "id"),
    ("weather_preferences", "user_id"),
    ("disease_reports", "id"),
    ("pest_weed_scans", "id"),
    ("vision_scans", "id"),
    ("geopulse_fields", "id"),
    ("geopulse_points", "id"),
    ("geopulse_shares", "token"),
    ("mandi_auctions", "id"),
    ("material_orders", "id"),
    ("harvest_batches", "batch_id"),
    ("vendor_rfqs", "id"),
    ("vc_vendors", "id"),
    ("vc_invites", "id"),
    ("vc_messages", "id"),
    ("vt_batches", "id"),
    ("vt_blockchain_blocks", "block_index"),
    ("vt_custody_events", "id"),
    ("anumaan_sessions", "id"),
]


def main() -> int:
    if not DB_PATH.is_file():
        print(f"[ERROR] SQLite DB not found: {DB_PATH}")
        return 1
    if not is_supabase_configured():
        print("=" * 68)
        print("SUPABASE_SERVICE_ROLE_KEY is not set in backend/.env yet.")
        print(f"Project URL: {get_supabase_url()}")
        print("Steps:")
        print("  1. Run supabase/schema.sql inside Supabase Dashboard -> SQL Editor.")
        print("  2. Copy SUPABASE_SERVICE_ROLE_KEY & SUPABASE_ANON_KEY into backend/.env.")
        print("  3. Re-run: python -m backend.migrate_sqlite_to_supabase")
        print("=" * 68)
        return 1

    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    existing = {
        r[0]
        for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
    }

    migrated = 0
    failed: List[str] = []
    for table, pk in ACTIVE_TABLES:
        if table not in existing:
            continue
        rows = [dict(r) for r in conn.execute(f'SELECT * FROM "{table}"').fetchall()]
        if not rows:
            print(f"  [skip] {table}: 0 rows")
            continue
        ok = True
        # Batch upsert in chunks of 100
        for i in range(0, len(rows), 100):
            chunk = rows[i : i + 100]
            if not supabase_upsert(table, chunk, on_conflict=pk):
                ok = False
                break
        if ok:
            print(f"  [OK]   {table}: {len(rows)} rows migrated")
            migrated += len(rows)
        else:
            print(f"  [FAIL] {table}: {len(rows)} rows failed (verify table exists in schema.sql & key is service_role)")
            failed.append(table)

    conn.close()
    print(f"\nDONE! Total rows migrated: {migrated} | Failed tables: {failed or 'none'}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
