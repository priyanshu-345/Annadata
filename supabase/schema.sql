-- =============================================================================
-- Annadata AI (AGRI-NEXUS) — Complete Supabase / PostgreSQL Schema
-- Project: https://cmbcwsmttwdfvajqrbtw.supabase.co
-- Run this entire file in: Supabase Dashboard -> SQL Editor -> New Query -> Run
--
-- Includes:
--   1. All 33 active Annadata tables (exact column parity with annadata.db)
--   2. Helpful indexes for fast farmer/vendor/batch lookups
--   3. Row Level Security (RLS) enabled on every table
--   4. 5 Supabase Storage buckets for camera/photo scans
--   5. Supabase Realtime enabled for live Farmer <-> Vendor chat (vc_messages, vc_invites)
-- =============================================================================

-- ---------- 1. USERS, AUTH & SESSIONS ----------
CREATE TABLE IF NOT EXISTS public.users (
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

CREATE TABLE IF NOT EXISTS public.sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.otp_codes (
    phone TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    attempts INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.email_otp_codes (
    email TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL,
    purpose TEXT DEFAULT 'login',
    expires_at TEXT NOT NULL,
    attempts INTEGER DEFAULT 0,
    sent_at TEXT NOT NULL
);

-- ---------- 2. FARMS, LAND & CROP HISTORY ----------
CREATE TABLE IF NOT EXISTS public.farms (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    village TEXT DEFAULT 'Malihabad',
    district TEXT DEFAULT 'Lucknow',
    state TEXT DEFAULT 'Uttar Pradesh',
    ownership_type TEXT DEFAULT 'Owned',
    owner_name TEXT DEFAULT '',
    khasra_number TEXT DEFAULT '',
    lease_expiry TEXT DEFAULT '',
    area_acres DOUBLE PRECISION DEFAULT 1.0,
    area_sqft DOUBLE PRECISION DEFAULT 43560.0,
    area_bigha_up DOUBLE PRECISION DEFAULT 1.6,
    perimeter_ft DOUBLE PRECISION DEFAULT 835.0,
    gps_lat DOUBLE PRECISION DEFAULT 26.9182,
    gps_lng DOUBLE PRECISION DEFAULT 80.7134,
    boundary_json TEXT DEFAULT '[]',
    soil_texture TEXT DEFAULT 'Loamy',
    water_source TEXT DEFAULT 'Tube-well',
    current_crop TEXT DEFAULT 'Wheat',
    ndvi DOUBLE PRECISION DEFAULT 0.72,
    share_with_buyers INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.crop_history (
    id TEXT PRIMARY KEY,
    farm_id TEXT NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    season TEXT NOT NULL,
    year INTEGER NOT NULL,
    crop TEXT NOT NULL,
    variety TEXT DEFAULT '',
    area_acres DOUBLE PRECISION DEFAULT 1.0,
    yield_quintals DOUBLE PRECISION DEFAULT 0.0,
    cost_inr DOUBLE PRECISION DEFAULT 0.0,
    revenue_inr DOUBLE PRECISION DEFAULT 0.0,
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.plot_sowing (
    plot_id TEXT PRIMARY KEY,
    crop TEXT NOT NULL DEFAULT 'Wheat',
    sown_bigha DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    total_bigha DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.measured_fields (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    standard TEXT NOT NULL,
    sq_meters DOUBLE PRECISION NOT NULL,
    sq_feet DOUBLE PRECISION NOT NULL,
    acres DOUBLE PRECISION NOT NULL,
    hectares DOUBLE PRECISION NOT NULL,
    bigha_value DOUBLE PRECISION NOT NULL,
    perimeter_m DOUBLE PRECISION NOT NULL,
    ratio_label TEXT NOT NULL,
    point_count INTEGER NOT NULL,
    sides_json TEXT NOT NULL,
    points_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- ---------- 3. 3D FARM LAYOUT & IRRIGATION/FERTILIZER LOGS ----------
CREATE TABLE IF NOT EXISTS public.farm_layouts (
    id TEXT PRIMARY KEY,
    plot_name TEXT NOT NULL DEFAULT 'My Planned Khet',
    input_value DOUBLE PRECISION NOT NULL,
    input_unit TEXT NOT NULL,
    sq_meters DOUBLE PRECISION NOT NULL,
    area_bigha DOUBLE PRECISION NOT NULL,
    area_acres DOUBLE PRECISION NOT NULL,
    length_m DOUBLE PRECISION NOT NULL,
    width_m DOUBLE PRECISION NOT NULL,
    pump_hp DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    pump_lph DOUBLE PRECISION NOT NULL DEFAULT 45000.0,
    water_depth_mm DOUBLE PRECISION NOT NULL DEFAULT 50.0,
    plant_spacing_cm DOUBLE PRECISION NOT NULL DEFAULT 22.0,
    row_spacing_cm DOUBLE PRECISION NOT NULL DEFAULT 30.0,
    zones_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    electricity_rate_inr DOUBLE PRECISION NOT NULL DEFAULT 7.0,
    labour_rate_per_irr DOUBLE PRECISION NOT NULL DEFAULT 350.0
);

CREATE TABLE IF NOT EXISTS public.farm_water_fert_logs (
    id TEXT PRIMARY KEY,
    layout_id TEXT NOT NULL,
    log_type TEXT NOT NULL,
    date_str TEXT NOT NULL,
    time_str TEXT NOT NULL,
    liters DOUBLE PRECISION DEFAULT 0.0,
    duration_hrs DOUBLE PRECISION DEFAULT 0.0,
    fertilizer_name TEXT DEFAULT '',
    fertilizer_kg DOUBLE PRECISION DEFAULT 0.0,
    zone_name TEXT DEFAULT 'Full Field',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    cost_inr DOUBLE PRECISION DEFAULT 0.0,
    labour_cost_inr DOUBLE PRECISION DEFAULT 0.0,
    electricity_cost_inr DOUBLE PRECISION DEFAULT 0.0
);

-- ---------- 4. SOIL, CROP PLAN, SEEDS, WEATHER & IRRIGATION ----------
CREATE TABLE IF NOT EXISTS public.soil_cards (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    farm_id TEXT,
    card_label TEXT NOT NULL,
    lab_name TEXT DEFAULT 'Soil Health Card (Lab)',
    tested_date TEXT NOT NULL,
    crop_target TEXT DEFAULT 'Wheat',
    soil_type TEXT DEFAULT 'Loamy',
    ph DOUBLE PRECISION NOT NULL,
    nitrogen DOUBLE PRECISION NOT NULL,
    phosphorus DOUBLE PRECISION NOT NULL,
    potassium DOUBLE PRECISION NOT NULL,
    organic_carbon DOUBLE PRECISION NOT NULL,
    ec DOUBLE PRECISION NOT NULL,
    moisture DOUBLE PRECISION DEFAULT 38.0,
    zinc DOUBLE PRECISION DEFAULT 0.6,
    iron DOUBLE PRECISION DEFAULT 4.5,
    boron DOUBLE PRECISION DEFAULT 0.5,
    sulphur DOUBLE PRECISION DEFAULT 10.0,
    health_score INTEGER NOT NULL,
    fertility_class TEXT NOT NULL,
    deficiencies_json TEXT DEFAULT '[]',
    recommendations_json TEXT DEFAULT '[]',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.soil_moisture_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    farm_id TEXT,
    reading_pct DOUBLE PRECISION NOT NULL,
    depth_cm INTEGER DEFAULT 15,
    source TEXT DEFAULT 'Sensor / Manual',
    status TEXT NOT NULL,
    recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.crop_plans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    farm_name TEXT NOT NULL,
    state TEXT NOT NULL,
    district TEXT NOT NULL,
    season TEXT NOT NULL,
    area_acres DOUBLE PRECISION NOT NULL,
    gps_lat DOUBLE PRECISION NOT NULL,
    gps_lng DOUBLE PRECISION NOT NULL,
    recommended_crop TEXT NOT NULL,
    suitability_score DOUBLE PRECISION NOT NULL,
    est_profit_inr DOUBLE PRECISION NOT NULL,
    inputs_json TEXT DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.input_plans (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    crop TEXT NOT NULL,
    variety TEXT NOT NULL,
    area_acres DOUBLE PRECISION NOT NULL,
    strategy TEXT NOT NULL,
    total_cost_inr DOUBLE PRECISION NOT NULL,
    cost_per_acre DOUBLE PRECISION NOT NULL,
    breakdown_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.irrigation_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    farm_name TEXT DEFAULT 'Primary Plot',
    method TEXT DEFAULT 'Drip',
    duration_mins INTEGER DEFAULT 60,
    water_liters DOUBLE PRECISION DEFAULT 1200,
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.weather_preferences (
    user_id TEXT PRIMARY KEY,
    channel TEXT DEFAULT 'voice',
    enabled INTEGER DEFAULT 1,
    frost_threshold_c DOUBLE PRECISION DEFAULT 6.0,
    heat_threshold_c DOUBLE PRECISION DEFAULT 38.0,
    rain_alert_mm DOUBLE PRECISION DEFAULT 15.0,
    updated_at TEXT NOT NULL
);

-- ---------- 5. AI DISEASE, PEST, WEED & VISION SCANS ----------
CREATE TABLE IF NOT EXISTS public.disease_reports (
    id TEXT PRIMARY KEY,
    crop TEXT NOT NULL,
    source_label TEXT DEFAULT 'Upload',
    engine TEXT NOT NULL,
    status TEXT NOT NULL,
    disease_name TEXT NOT NULL,
    hindi_name TEXT DEFAULT '',
    confidence_pct DOUBLE PRECISION NOT NULL,
    severity TEXT NOT NULL,
    affected_area_pct DOUBLE PRECISION DEFAULT 0,
    metrics_json TEXT NOT NULL,
    candidates_json TEXT NOT NULL,
    details_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.pest_weed_scans (
    id TEXT PRIMARY KEY,
    mode TEXT NOT NULL,
    crop TEXT NOT NULL,
    source_label TEXT DEFAULT 'Upload',
    detected_label TEXT NOT NULL,
    confidence_pct DOUBLE PRECISION NOT NULL,
    severity TEXT NOT NULL,
    damage_or_cover_pct DOUBLE PRECISION DEFAULT 0,
    organic_control TEXT NOT NULL,
    chemical_control TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.vision_scans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    scan_type TEXT NOT NULL,
    crop TEXT NOT NULL,
    top_label TEXT NOT NULL,
    confidence DOUBLE PRECISION NOT NULL,
    severity TEXT DEFAULT 'Moderate',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

-- ---------- 6. GEOPULSE LOCATION TIMELINE ----------
CREATE TABLE IF NOT EXISTS public.geopulse_fields (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    village TEXT DEFAULT '',
    crop TEXT DEFAULT '',
    method TEXT DEFAULT 'map_draw',
    bigha_standard TEXT DEFAULT 'UP Pucca Bigha',
    sq_meters DOUBLE PRECISION NOT NULL,
    acres DOUBLE PRECISION NOT NULL,
    hectares DOUBLE PRECISION NOT NULL,
    bigha DOUBLE PRECISION NOT NULL,
    perimeter_m DOUBLE PRECISION NOT NULL,
    plots_division INTEGER DEFAULT 1,
    centroid_lat DOUBLE PRECISION NOT NULL,
    centroid_lng DOUBLE PRECISION NOT NULL,
    points_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.geopulse_points (
    id TEXT PRIMARY KEY,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    accuracy_m DOUBLE PRECISION,
    label TEXT DEFAULT '',
    category TEXT DEFAULT 'field_visit',
    source TEXT DEFAULT 'browser_gps',
    temp_c DOUBLE PRECISION,
    weather_note TEXT DEFAULT '',
    recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.geopulse_shares (
    token TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    created_at TEXT NOT NULL,
    active INTEGER DEFAULT 1
);

-- ---------- 7. MANDI, STORE, HARVEST & LIVE VENDOR CONNECT ----------
CREATE TABLE IF NOT EXISTS public.mandi_auctions (
    id TEXT PRIMARY KEY,
    seller_name TEXT NOT NULL,
    crop TEXT NOT NULL,
    variety TEXT DEFAULT '',
    quantity_q DOUBLE PRECISION NOT NULL,
    grade TEXT DEFAULT 'A',
    reserve_price DOUBLE PRECISION NOT NULL,
    highest_bid DOUBLE PRECISION NOT NULL,
    highest_bidder TEXT DEFAULT 'Opening Reserve',
    bid_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'Open',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.material_orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    items_summary TEXT NOT NULL,
    total_inr DOUBLE PRECISION NOT NULL,
    payment_mode TEXT NOT NULL,
    delivery_slot TEXT NOT NULL,
    address TEXT DEFAULT '',
    status TEXT DEFAULT 'Confirmed',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.harvest_batches (
    batch_id TEXT PRIMARY KEY,
    user_id TEXT,
    crop TEXT NOT NULL,
    variety TEXT DEFAULT '',
    farmer_name TEXT DEFAULT 'Ramesh Verma',
    fpo_name TEXT DEFAULT 'Awadh Kisan FPO',
    district TEXT DEFAULT 'Lucknow, UP',
    quantity_q DOUBLE PRECISION NOT NULL,
    grade TEXT DEFAULT 'A',
    moisture_pct DOUBLE PRECISION DEFAULT 11.4,
    destination TEXT DEFAULT 'Local Mandi',
    status TEXT DEFAULT 'Graded',
    created_at TEXT NOT NULL,
    farmer_phone TEXT DEFAULT '',
    origin_gps TEXT DEFAULT '',
    bigha DOUBLE PRECISION DEFAULT 0,
    yield_per_bigha DOUBLE PRECISION DEFAULT 0,
    price_per_q DOUBLE PRECISION DEFAULT 0,
    total_value_inr DOUBLE PRECISION DEFAULT 0,
    harvest_date TEXT DEFAULT '',
    pesticide_note TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.vendor_rfqs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    vendor_name TEXT NOT NULL,
    category TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT DEFAULT 'Sent',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.vc_vendors (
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
);

CREATE TABLE IF NOT EXISTS public.vc_invites (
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
    field_bigha DOUBLE PRECISION DEFAULT 0,
    gps_lat DOUBLE PRECISION,
    gps_lng DOUBLE PRECISION,
    crop_or_item TEXT NOT NULL,
    quantity_label TEXT DEFAULT '',
    expected_rate_inr DOUBLE PRECISION DEFAULT 0,
    preferred_date TEXT DEFAULT '',
    message TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'PENDING',
    vendor_response_note TEXT DEFAULT '',
    vendor_counter_rate_inr DOUBLE PRECISION,
    accepted_by_vendor_name TEXT DEFAULT '',
    accepted_by_vendor_phone TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.vc_messages (
    id TEXT PRIMARY KEY,
    invite_id TEXT NOT NULL,
    sender_role TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- ---------- 8. VERIDIAN TRACE & ANUMAAN ----------
CREATE TABLE IF NOT EXISTS public.vt_batches (
    id TEXT PRIMARY KEY,
    gs1_id TEXT NOT NULL,
    gtin TEXT NOT NULL,
    batch_number TEXT NOT NULL,
    species TEXT NOT NULL,
    variety TEXT DEFAULT '',
    quantity_kg DOUBLE PRECISION NOT NULL,
    harvest_date TEXT NOT NULL,
    expiry_date TEXT NOT NULL,
    origin_label TEXT DEFAULT '',
    lat DOUBLE PRECISION DEFAULT 18.60,
    lng DOUBLE PRECISION DEFAULT 73.90,
    geohash TEXT NOT NULL,
    zk_inside_zone INTEGER DEFAULT 1,
    created_by_role TEXT DEFAULT 'farmer',
    created_by_name TEXT DEFAULT '',
    compliance_ids_json TEXT DEFAULT '["H001","H002","H003","H004","D001"]',
    root_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    photo_data_url TEXT DEFAULT '',
    gps_accuracy_m DOUBLE PRECISION DEFAULT 0,
    farmer_phone TEXT DEFAULT '',
    village TEXT DEFAULT '',
    tehsil TEXT DEFAULT '',
    district TEXT DEFAULT '',
    state TEXT DEFAULT '',
    pincode TEXT DEFAULT '',
    fpo_name TEXT DEFAULT '',
    bigha_standard TEXT DEFAULT 'UP Pucca Bigha',
    field_bigha DOUBLE PRECISION DEFAULT 0,
    field_biswa DOUBLE PRECISION DEFAULT 0,
    field_acres DOUBLE PRECISION DEFAULT 0,
    block_index INTEGER DEFAULT 0,
    block_hash TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.vt_blockchain_blocks (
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

CREATE TABLE IF NOT EXISTS public.vt_custody_events (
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

CREATE TABLE IF NOT EXISTS public.anumaan_sessions (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    activity_type TEXT NOT NULL,
    source_repo TEXT DEFAULT 'OpenWorkoutTracker',
    steps INTEGER DEFAULT 0,
    cadence_spm INTEGER DEFAULT 0,
    distance_m DOUBLE PRECISION DEFAULT 0,
    duration_sec INTEGER DEFAULT 0,
    avg_speed_kmh DOUBLE PRECISION DEFAULT 0,
    area_sqm DOUBLE PRECISION DEFAULT 0,
    bigha DOUBLE PRECISION DEFAULT 0,
    biswa DOUBLE PRECISION DEFAULT 0,
    route_json TEXT DEFAULT '[]',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

-- ---------- INDEXES ----------
CREATE INDEX IF NOT EXISTS idx_farms_user_id ON public.farms(user_id);
CREATE INDEX IF NOT EXISTS idx_crop_history_farm_id ON public.crop_history(farm_id);
CREATE INDEX IF NOT EXISTS idx_soil_cards_user_id ON public.soil_cards(user_id);
CREATE INDEX IF NOT EXISTS idx_vc_messages_invite_id ON public.vc_messages(invite_id);
CREATE INDEX IF NOT EXISTS idx_vc_invites_code ON public.vc_invites(invite_code);
CREATE INDEX IF NOT EXISTS idx_vt_custody_batch ON public.vt_custody_events(batch_id);
CREATE INDEX IF NOT EXISTS idx_disease_reports_created ON public.disease_reports(created_at DESC);

-- ---------- ROW LEVEL SECURITY (RLS) ----------
-- Backend uses SUPABASE_SERVICE_ROLE_KEY (bypasses RLS safely on server).
-- Enable RLS everywhere so anon key never leaks private farmer/OTP/session rows!
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crop_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plot_sowing ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.measured_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farm_layouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farm_water_fert_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soil_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soil_moisture_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crop_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.input_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.irrigation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weather_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disease_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pest_weed_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vision_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geopulse_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geopulse_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geopulse_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandi_auctions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.harvest_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_rfqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vc_vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vc_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vc_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vt_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vt_blockchain_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vt_custody_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anumaan_sessions ENABLE ROW LEVEL SECURITY;

-- Public read policies ONLY for public QR / marketplace verification data
DROP POLICY IF EXISTS "public_read_mandi_auctions" ON public.mandi_auctions;
CREATE POLICY "public_read_mandi_auctions" ON public.mandi_auctions FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_vt_batches" ON public.vt_batches;
CREATE POLICY "public_read_vt_batches" ON public.vt_batches FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_vt_blocks" ON public.vt_blockchain_blocks;
CREATE POLICY "public_read_vt_blocks" ON public.vt_blockchain_blocks FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_vt_custody" ON public.vt_custody_events;
CREATE POLICY "public_read_vt_custody" ON public.vt_custody_events FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_harvest_batches" ON public.harvest_batches;
CREATE POLICY "public_read_harvest_batches" ON public.harvest_batches FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_online_vendors" ON public.vc_vendors;
CREATE POLICY "public_read_online_vendors" ON public.vc_vendors FOR SELECT USING (true);

-- ---------- ROLE GRANTS (required for new Supabase sb_secret_/sb_publishable_ keys) ----------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;

-- Public read-only access ONLY on public QR/marketplace verification tables
GRANT SELECT ON
    public.mandi_auctions,
    public.vt_batches,
    public.vt_blockchain_blocks,
    public.vt_custody_events,
    public.harvest_batches,
    public.vc_vendors
TO anon, authenticated;

-- ---------- STORAGE BUCKETS ----------
INSERT INTO storage.buckets (id, name, public)
VALUES
    ('crop-leaf-images', 'crop-leaf-images', false),
    ('soil-photos', 'soil-photos', false),
    ('bori-scans', 'bori-scans', false),
    ('veridian-herbs', 'veridian-herbs', true),
    ('fruit-scans', 'fruit-scans', false)
ON CONFLICT (id) DO NOTHING;

-- ---------- REALTIME PUBLICATION (Live Vendor Chat & Invites) ----------
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.vc_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.vc_invites;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
