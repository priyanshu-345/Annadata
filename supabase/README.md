# Supabase Setup Guide — Annadata AI

**Project URL:** `https://cmbcwsmttwdfvajqrbtw.supabase.co`  
**Region:** `eu-central-1` (Active)

## 1. Run Schema (1 Minute)
1. Open **Supabase Dashboard → SQL Editor → New query**.
2. Paste the full contents of [`supabase/schema.sql`](./schema.sql).
3. Click **Run** — this creates all **33 active tables**, indexes, **Row Level Security (RLS)** policies, **5 Storage buckets**, and **Realtime** for live Vendor Chat (`vc_messages`, `vc_invites`).

## 2. Add Your API Keys (Never Commit `.env`!)
From **Supabase Dashboard → Project Settings → API**:

### `backend/.env`
```env
SUPABASE_URL=https://cmbcwsmttwdfvajqrbtw.supabase.co
SUPABASE_ANON_KEY=your_anon_public_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_secret_key
DATABASE_URL=your_optional_postgres_connection_string
```

### `frontend/.env`
```env
VITE_SUPABASE_URL=https://cmbcwsmttwdfvajqrbtw.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_public_key
```
*(Never put `SUPABASE_SERVICE_ROLE_KEY` in `frontend/.env`!)*

## 3. Migrate Existing SQLite Data (`backend/annadata.db`)
```powershell
python -m backend.migrate_sqlite_to_supabase
```
Safe to run multiple times (idempotent upsert).

## 4. Verify Live Connection
Restart the FastAPI backend and check:
```text
http://localhost:8010/api/supabase/status
```
Expected once keys are pasted & `schema.sql` is executed:
- `"mode": "supabase-live"`
- `"reachable": true`
- `"schemaReady": true`
