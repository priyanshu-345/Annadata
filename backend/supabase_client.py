"""
Supabase REST & Storage Client for Annadata AI (zero hard-crash fallback!).

Reads credentials from backend/.env:
  - SUPABASE_URL               (default: https://cmbcwsmttwdfvajqrbtw.supabase.co)
  - SUPABASE_SERVICE_ROLE_KEY  (REQUIRED for server-side writes bypassing RLS)
  - SUPABASE_ANON_KEY          (optional read-only fallback check)
  - DATABASE_URL               (optional direct Postgres URI for bulk migration)

Uses `httpx` directly against PostgREST (/rest/v1) and Storage (/storage/v1),
so it works immediately with ZERO extra package installs and exposes clean
helpers for every Annadata module.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parent / ".env"
if ENV_PATH.is_file():
    load_dotenv(ENV_PATH, override=False)

DEFAULT_SUPABASE_URL = "https://cmbcwsmttwdfvajqrbtw.supabase.co"
DEFAULT_JWKS_URL = "https://cmbcwsmttwdfvajqrbtw.supabase.co/auth/v1/.well-known/jwks.json"


def get_supabase_url() -> str:
    return (os.getenv("SUPABASE_URL") or DEFAULT_SUPABASE_URL).rstrip("/")


def get_jwks_url() -> str:
    return (os.getenv("SUPABASE_JWKS_URL") or DEFAULT_JWKS_URL).strip()


def get_service_key() -> str:
    # Supports both new sb_secret_... and legacy SUPABASE_SERVICE_ROLE_KEY
    raw = (os.getenv("SUPABASE_SECRET_KEY") or os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
    if "•" in raw or "your_" in raw.lower():
        return ""
    return raw


def get_anon_key() -> str:
    # Supports both new sb_publishable_... and legacy SUPABASE_ANON_KEY
    raw = (os.getenv("SUPABASE_PUBLISHABLE_KEY") or os.getenv("SUPABASE_ANON_KEY") or "").strip()
    if "•" in raw or "your_" in raw.lower():
        return ""
    return raw


def is_supabase_configured() -> bool:
    return bool(get_supabase_url() and get_service_key())


def _headers(extra: Optional[Dict[str, str]] = None, prefer: Optional[str] = None) -> Dict[str, str]:
    key = get_service_key() or get_anon_key()
    h = {
        "apikey": key,
        "Content-Type": "application/json",
    }
    # Legacy JWT keys (eyJ...) work in Authorization Bearer; new sb_publishable_/sb_secret_ keys work via apikey
    if key.startswith("eyJ") or key.startswith("sb_secret_"):
        h["Authorization"] = f"Bearer {key}"
    elif key:
        h["Authorization"] = f"Bearer {key}"
    if prefer:
        h["Prefer"] = prefer
    if extra:
        h.update(extra)
    return h


def supabase_select(
    table: str,
    params: Optional[Dict[str, str]] = None,
    timeout: float = 10.0,
) -> Optional[List[Dict[str, Any]]]:
    if not (get_service_key() or get_anon_key()):
        return None
    url = f"{get_supabase_url()}/rest/v1/{table}"
    try:
        r = httpx.get(url, headers=_headers(), params=params or {"select": "*"}, timeout=timeout)
        if r.status_code == 200:
            return r.json()
    except Exception:
        pass
    return None


def supabase_upsert(
    table: str,
    rows: List[Dict[str, Any]] | Dict[str, Any],
    on_conflict: Optional[str] = None,
    timeout: float = 15.0,
) -> bool:
    if not is_supabase_configured():
        return False
    payload = rows if isinstance(rows, list) else [rows]
    if not payload:
        return True
    url = f"{get_supabase_url()}/rest/v1/{table}"
    params = {"on_conflict": on_conflict} if on_conflict else None
    try:
        r = httpx.post(
            url,
            headers=_headers(prefer="resolution=merge-duplicates,return=minimal"),
            params=params,
            json=payload,
            timeout=timeout,
        )
        return r.status_code in (200, 201, 204)
    except Exception:
        return False


def supabase_delete(
    table: str,
    match_col: str,
    match_val: Any,
    timeout: float = 10.0,
) -> bool:
    if not is_supabase_configured():
        return False
    url = f"{get_supabase_url()}/rest/v1/{table}"
    try:
        r = httpx.delete(
            url,
            headers=_headers(),
            params={match_col: f"eq.{match_val}"},
            timeout=timeout,
        )
        return r.status_code in (200, 204)
    except Exception:
        return False


def upload_storage_object(
    bucket: str,
    object_path: str,
    data: bytes,
    content_type: str = "image/jpeg",
    upsert: bool = True,
    timeout: float = 20.0,
) -> Optional[str]:
    if not is_supabase_configured():
        return None
    url = f"{get_supabase_url()}/storage/v1/object/{bucket}/{object_path.lstrip('/')}"
    key = get_service_key()
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": content_type,
        "x-upsert": "true" if upsert else "false",
    }
    try:
        r = httpx.post(url, headers=headers, content=data, timeout=timeout)
        if r.status_code in (200, 201):
            return f"{get_supabase_url()}/storage/v1/object/public/{bucket}/{object_path.lstrip('/')}"
    except Exception:
        pass
    return None


def get_supabase_health() -> Dict[str, Any]:
    url = get_supabase_url()
    has_service = bool(get_service_key())
    has_anon = bool(get_anon_key())
    status: Dict[str, Any] = {
        "projectUrl": url,
        "jwksUrl": get_jwks_url(),
        "serviceKeyConfigured": has_service,
        "anonKeyConfigured": has_anon,
        "databaseUrlConfigured": bool(os.getenv("DATABASE_URL")),
        "mode": "supabase-live" if has_service else "sqlite-fallback-awaiting-secret-key",
        "reachable": False,
        "schemaReady": False,
    }
    if not (has_service or has_anon):
        status["nextStep"] = (
            "Paste SUPABASE_SERVICE_ROLE_KEY & SUPABASE_ANON_KEY into backend/.env, "
            "run supabase/schema.sql in Supabase SQL Editor, then restart backend."
        )
        return status
    try:
        r = httpx.get(
            f"{url}/rest/v1/farms",
            headers=_headers(),
            params={"select": "id", "limit": "1"},
            timeout=6.0,
        )
        status["reachable"] = r.status_code in (200, 401, 403, 404)
        status["schemaReady"] = r.status_code == 200
        status["httpStatus"] = r.status_code
        if r.status_code == 404:
            status["nextStep"] = "Tables not created yet. Run supabase/schema.sql in Supabase Dashboard -> SQL Editor."
        elif r.status_code in (401, 403):
            status["nextStep"] = "Check SUPABASE_SERVICE_ROLE_KEY in backend/.env."
    except Exception as exc:
        status["error"] = str(exc)
    return status
