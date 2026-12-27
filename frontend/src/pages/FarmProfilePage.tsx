import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Compass,
  Download,
  Lock,
  MapPin,
  Navigation,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ApiCropHistory,
  ApiDashboardSummary,
  ApiFarm,
  apiRequest,
} from '../services/api';
import { formatInr, PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';

export const FarmProfilePage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [farms, setFarms] = useState<ApiFarm[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<ApiCropHistory[]>([]);
  const [summary, setSummary] = useState<ApiDashboardSummary | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [draftPoly, setDraftPoly] = useState<ApiFarm['boundary']>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Add Farm Modal/Form state
  const [newFarm, setNewFarm] = useState({
    name: '',
    ownershipType: 'Owned' as ApiFarm['ownershipType'],
    ownerName: '',
    khasraNumber: '',
    leaseExpiry: '',
    areaAcres: '1.8',
    soilTexture: 'Loamy',
    waterSource: 'Tube-well',
    currentCrop: 'Wheat',
    gpsLat: 26.9182,
    gpsLng: 80.7134,
  });

  // Add Crop History state
  const [newCrop, setNewCrop] = useState({
    season: 'Rabi',
    year: 2026,
    crop: 'Wheat',
    variety: 'HD-3086',
    yieldQuintals: 34,
    costInr: 28000,
    revenueInr: 84000,
    notes: '',
  });

  const activeFarm = farms.find((f) => f.id === selectedId) || farms[0] || null;

  const loadAll = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [fRes, sRes] = await Promise.all([
        apiRequest<{ farms: ApiFarm[] }>('/farms'),
        apiRequest<ApiDashboardSummary>('/dashboard/summary'),
      ]);
      setFarms(fRes.farms);
      setSummary(sRes);
      if (fRes.farms.length > 0 && !fRes.farms.some((f) => f.id === selectedId)) {
        setSelectedId(fRes.farms[0].id);
        setDraftPoly(fRes.farms[0].boundary);
      }
    } catch (ex) {
      setErr((ex as Error).message);
    }
  }, [isAuthenticated, selectedId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!activeFarm || !isAuthenticated) return;
    setDraftPoly(activeFarm.boundary);
    apiRequest<{ history: ApiCropHistory[] }>(`/farms/${activeFarm.id}/crops`)
      .then((r) => setHistory(r.history))
      .catch(() => setHistory([]));
  }, [activeFarm?.id, isAuthenticated]);

  const fetchMyGps = () => {
    if (!navigator.geolocation) {
      setErr('GPS geolocation unavailable in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setNewFarm((p) => ({ ...p, gpsLat: lat, gpsLng: lng }));
        if (activeFarm) {
          await apiRequest(`/farms/${activeFarm.id}`, {
            method: 'PUT',
            body: JSON.stringify({
              name: activeFarm.name,
              village: activeFarm.village,
              district: activeFarm.district,
              state: activeFarm.state,
              ownershipType: activeFarm.ownershipType,
              ownerName: activeFarm.ownerName,
              khasraNumber: activeFarm.khasraNumber,
              leaseExpiry: activeFarm.leaseExpiry,
              areaAcres: activeFarm.areaAcres,
              gpsLat: lat,
              gpsLng: lng,
              boundary: activeFarm.boundary,
              soilTexture: activeFarm.soilTexture,
              waterSource: activeFarm.waterSource,
              currentCrop: activeFarm.currentCrop,
              shareWithBuyers: activeFarm.shareWithBuyers,
            }),
          });
          setMsg(`Updated "${activeFarm.name}" live GPS coordinates to ${lat}°N, ${lng}°E!`);
          loadAll();
        }
      },
      (e) => setErr(`GPS error: ${e.message}`)
    );
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!drawMode || !activeFarm) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    const lat = Number((activeFarm.gpsLat + (50 - y) * 0.000025).toFixed(6));
    const lng = Number((activeFarm.gpsLng + (x - 50) * 0.000028).toFixed(6));
    setDraftPoly((prev) => [...prev, { x, y, lat, lng }]);
  };

  const saveBoundary = async () => {
    if (!activeFarm || draftPoly.length < 3) return;
    try {
      await apiRequest(`/farms/${activeFarm.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...activeFarm,
          areaAcres: null, // let backend compute exact area from polygon!
          boundary: draftPoly,
        }),
      });
      setDrawMode(false);
      setMsg('Boundary saved! Exact Acres, Sq Ft, UP Bigha & Perimeter recalculated on backend.');
      loadAll();
    } catch (ex) {
      setErr((ex as Error).message);
    }
  };

  const handleCreateFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFarm.name.trim()) return;
    setErr(null);
    try {
      const res = await apiRequest<{ farm: ApiFarm }>('/farms', {
        method: 'POST',
        body: JSON.stringify({
          ...newFarm,
          areaAcres: Number(newFarm.areaAcres) || 1.0,
          village: user?.village || 'Malihabad',
          district: user?.district || 'Lucknow',
          state: user?.state || 'Uttar Pradesh',
          boundary: [
            { x: 20, y: 22, lat: newFarm.gpsLat + 0.0005, lng: newFarm.gpsLng - 0.0006 },
            { x: 80, y: 20, lat: newFarm.gpsLat + 0.0005, lng: newFarm.gpsLng + 0.0006 },
            { x: 76, y: 78, lat: newFarm.gpsLat - 0.0005, lng: newFarm.gpsLng + 0.0005 },
            { x: 18, y: 76, lat: newFarm.gpsLat - 0.0005, lng: newFarm.gpsLng - 0.0005 },
          ],
        }),
      });
      setNewFarm({ ...newFarm, name: '', ownerName: '', khasraNumber: '', leaseExpiry: '' });
      setSelectedId(res.farm.id);
      setMsg(`Created farm "${res.farm.name}" in SQLite database!`);
      loadAll();
    } catch (ex) {
      setErr((ex as Error).message);
    }
  };

  const handleDeleteFarm = async (id: string) => {
    try {
      await apiRequest(`/farms/${id}`, { method: 'DELETE' });
      setMsg('Farm removed from database.');
      setSelectedId(null);
      loadAll();
    } catch (ex) {
      setErr((ex as Error).message);
    }
  };

  const handleToggleShare = async () => {
    if (!activeFarm) return;
    await apiRequest(`/farms/${activeFarm.id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...activeFarm, shareWithBuyers: !activeFarm.shareWithBuyers }),
    });
    loadAll();
  };

  const handleAddCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFarm) return;
    try {
      await apiRequest(`/farms/${activeFarm.id}/crops`, {
        method: 'POST',
        body: JSON.stringify({ ...newCrop, areaAcres: activeFarm.areaAcres }),
      });
      setMsg(`Logged ${newCrop.season} ${newCrop.year} ${newCrop.crop} to database!`);
      const r = await apiRequest<{ history: ApiCropHistory[] }>(`/farms/${activeFarm.id}/crops`);
      setHistory(r.history);
      loadAll();
    } catch (ex) {
      setErr((ex as Error).message);
    }
  };

  const handleDeleteCrop = async (cid: string) => {
    await apiRequest(`/crops/${cid}`, { method: 'DELETE' });
    setHistory((h) => h.filter((x) => x.id !== cid));
    loadAll();
  };

  const exportPassport = () => {
    const blob = new Blob([JSON.stringify({ user, summary, farms, selectedCropHistory: history }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `annadata-digital-farm-passport.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <div className="card-surface p-8 space-y-4">
          <Lock className="h-10 w-10 text-[#0A2F1F] mx-auto" />
          <h1 className="text-2xl font-extrabold text-[#0A2F1F]">Sign In to Access Module A</h1>
          <p className="text-sm text-[#46574E]">
            Your farms, GPS coordinates, ownership/lease records, boundaries, and crop histories are protected by real Bearer-token authentication backed by SQLite.
          </p>
          <Link to="/auth" className="inline-flex items-center gap-2 rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] px-6 py-3 text-sm font-bold text-white shadow">
            Go to Login / Mobile OTP / Sign Up
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module A · Features 4–10 · SQLite Multi-Farm Backend"
        title="Digital Farm Dashboard & Multi-Farm Management"
        subtitle="Manage multiple farms, live GPS location, land ownership/lease deeds, boundary mapping, exact land area (Acres / Sq Ft / UP Bigha) & crop history — all persisted in SQLite."
        actions={
          <div className="flex flex-wrap gap-2">
            <button onClick={fetchMyGps} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] px-3.5 py-2 text-xs font-bold text-white shadow">
              <Navigation className="h-3.5 w-3.5" /> Update GPS
            </button>
            <Link to="/land-measurer" className="inline-flex items-center gap-1.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] px-3.5 py-2 text-xs font-bold text-white shadow">
              <Compass className="h-3.5 w-3.5" /> Walk Perimeter (AR)
            </Link>
            <button onClick={exportPassport} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] px-3.5 py-2 text-xs font-bold text-white shadow">
              <Download className="h-3.5 w-3.5" /> Export Passport
            </button>
          </div>
        }
      />

      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-bold text-red-700">{err}</div>}
      {msg && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-bold text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}

      {/* Feature 10: SQL-Aggregated Digital Farm Dashboard */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Registered Farms" value={`${summary.totalFarms} plots`} hint={`${summary.ownedFarms} Owned · ${summary.leasedFarms} Leased`} tone="green" />
          <StatCard label="Total Land Area" value={`${summary.totalAcres} ac`} hint={`${summary.totalBighaUp} UP Bigha · ${Math.round(summary.totalSqFt).toLocaleString('en-IN')} ft²`} tone="sky" />
          <StatCard label="Historical Yield" value={`${summary.totalYieldQ} q`} hint={`${summary.totalSeasonsLogged} crop seasons logged`} tone="amber" />
          <StatCard label="Cumulative Net Profit" value={formatInr(summary.totalProfitInr)} hint={`Rev ${formatInr(summary.totalRevenueInr)} · Cost ${formatInr(summary.totalCostInr)}`} tone={summary.totalProfitInr >= 0 ? 'green' : 'red'} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Features 5, 6, 8: GPS Location + Boundary Mapping + Area Measurement */}
        <SectionCard
          title={activeFarm ? `Boundary Map — ${activeFarm.name}` : 'Select or Add a Farm'}
          subtitle={drawMode ? 'Click canvas to drop polygon corners (min 3). Backend recalculates exact Acres, Sq Ft & UP Bigha.' : 'Click Redraw Boundary to edit plot geometry.'}
          right={
            activeFarm && (
              <div className="flex gap-2">
                {!drawMode ? (
                  <button onClick={() => { setDraftPoly([]); setDrawMode(true); }} className="rounded-lg bg-[#0A2F1F] px-3 py-1.5 text-xs font-bold text-white">
                    Redraw Boundary
                  </button>
                ) : (
                  <>
                    <button onClick={() => { setDraftPoly(activeFarm.boundary); setDrawMode(false); }} className="inline-flex items-center gap-1 rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 text-xs font-bold">
                      <RotateCcw className="h-3.5 w-3.5" /> Cancel
                    </button>
                    <button onClick={saveBoundary} disabled={draftPoly.length < 3} className="inline-flex items-center gap-1 rounded-lg bg-[#F59E0B] disabled:opacity-40 px-3 py-1.5 text-xs font-bold text-white">
                      <Save className="h-3.5 w-3.5" /> Save ({draftPoly.length} pts)
                    </button>
                  </>
                )}
              </div>
            )
          }
          className="lg:col-span-7"
        >
          {activeFarm ? (
            <>
              <div className="relative rounded-xl overflow-hidden border border-[#C2CDC2] bg-[#163020]">
                <svg viewBox="0 0 100 100" onClick={handleSvgClick} className={`w-full h-[320px] ${drawMode ? 'cursor-crosshair' : 'cursor-default'}`} preserveAspectRatio="none">
                  <defs>
                    <pattern id="gGrid" width="10" height="10" patternUnits="userSpaceOnUse">
                      <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.3" />
                    </pattern>
                  </defs>
                  <rect width="100" height="100" fill="#183825" />
                  <rect width="100" height="100" fill="url(#gGrid)" />
                  {draftPoly.length >= 2 && (
                    <polygon points={draftPoly.map((p) => `${p.x},${p.y}`).join(' ')} fill="rgba(16,185,129,0.28)" stroke="#34D399" strokeWidth="0.9" />
                  )}
                  {draftPoly.map((p, i) => (
                    <g key={i}>
                      <circle cx={p.x} cy={p.y} r="1.9" fill="#FBBF24" stroke="#0A2F1F" strokeWidth="0.5" />
                      <text x={p.x + 2} y={p.y - 1.5} fill="#FFF" fontSize="2.7" fontWeight="700">P{i + 1}</text>
                    </g>
                  ))}
                </svg>
                <div className="absolute bottom-3 left-3 rounded-lg bg-black/75 px-3 py-1.5 text-[11px] text-white tabular-nums flex flex-wrap gap-3">
                  <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-[#FBBF24]" /> {activeFarm.gpsLat.toFixed(5)}°N, {activeFarm.gpsLng.toFixed(5)}°E</span>
                  <span className="text-emerald-300 font-bold">{activeFarm.areaAcres} ac · {activeFarm.areaBighaUp} Bigha</span>
                </div>
              </div>

              {/* Feature 7: Ownership / Lease Details */}
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-2.5">
                  <div className="text-[#5B6D62]">Ownership</div>
                  <strong className="text-[#0A2F1F]">{activeFarm.ownershipType}</strong>
                </div>
                <div className="rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-2.5">
                  <div className="text-[#5B6D62]">Khasra No.</div>
                  <strong className="font-mono text-[#0A2F1F]">{activeFarm.khasraNumber || '—'}</strong>
                </div>
                <div className="rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-2.5">
                  <div className="text-[#5B6D62]">Owner / Lessor</div>
                  <strong className="text-[#0A2F1F] truncate block">{activeFarm.ownerName || '—'}</strong>
                </div>
                <div className="rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-2.5">
                  <div className="text-[#5B6D62]">Perimeter / Lease</div>
                  <strong className="tabular-nums text-[#0A2F1F]">{activeFarm.leaseExpiry || `${Math.round(activeFarm.perimeterFt)} ft`}</strong>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-xl border border-[#DCE4DC] bg-white px-3.5 py-2.5 text-xs">
                <span className="font-bold text-[#0A2F1F] flex items-center gap-1.5">
                  {activeFarm.shareWithBuyers ? <Unlock className="h-4 w-4 text-[#F59E0B]" /> : <Lock className="h-4 w-4 text-[#059669]" />}
                  Consent: Share GPS Plot with Verified Buyers
                </span>
                <button onClick={handleToggleShare} className={`rounded-full px-3 py-1 font-bold text-white ${activeFarm.shareWithBuyers ? 'bg-[#F59E0B]' : 'bg-[#0A2F1F]'}`}>
                  {activeFarm.shareWithBuyers ? 'ON' : 'OFF'}
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-[#5B6D62] py-12 text-center">Add your first farm on the right to map GPS boundaries.</p>
          )}
        </SectionCard>

        {/* Feature 4: Multiple Farm Management (SQLite CRUD) */}
        <SectionCard title="Multiple Farms (SQLite CRUD)" subtitle="Select, create or delete farm plots" className="lg:col-span-5">
          <div className="space-y-2 mb-4 max-h-[210px] overflow-y-auto pr-1">
            {farms.map((f) => (
              <div
                key={f.id}
                onClick={() => setSelectedId(f.id)}
                className={`rounded-xl border p-3 flex items-center justify-between gap-2 cursor-pointer transition-all ${
                  f.id === activeFarm?.id ? 'border-[#059669] bg-[#E6F7F0]' : 'border-[#DCE4DC] bg-[#F4F7F4]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#0A2F1F] truncate">{f.name}</div>
                  <div className="text-[11px] text-[#46574E] tabular-nums">
                    {f.currentCrop} · {f.areaAcres} ac ({f.areaBighaUp} Bigha) · {f.ownershipType}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteFarm(f.id);
                  }}
                  className="text-[#76887E] hover:text-red-600 p-1"
                  title="Delete farm"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateFarm} className="space-y-2 pt-3 border-t border-[#E7ECE5] text-xs">
            <div className="font-bold uppercase tracking-wider text-[#0A2F1F]">Add New Farm Plot</div>
            <input required value={newFarm.name} onChange={(e) => setNewFarm({ ...newFarm, name: e.target.value })} placeholder="Plot Name (e.g., East Borewell Field)" className="w-full rounded-lg border border-[#D4DCD2] bg-white px-3 py-2 font-semibold" />
            <div className="grid grid-cols-2 gap-2">
              <select value={newFarm.ownershipType} onChange={(e) => setNewFarm({ ...newFarm, ownershipType: e.target.value as ApiFarm['ownershipType'] })} className="rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2 font-bold">
                <option>Owned</option><option>Leased</option><option>Shared / Batai</option>
              </select>
              <input type="number" step="0.1" value={newFarm.areaAcres} onChange={(e) => setNewFarm({ ...newFarm, areaAcres: e.target.value })} placeholder="Acres" className="rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2 font-bold" />
              <input value={newFarm.khasraNumber} onChange={(e) => setNewFarm({ ...newFarm, khasraNumber: e.target.value })} placeholder="Khasra / Khatauni" className="rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2" />
              <input value={newFarm.ownerName} onChange={(e) => setNewFarm({ ...newFarm, ownerName: e.target.value })} placeholder="Owner / Lessor Name" className="rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2" />
              <input value={newFarm.currentCrop} onChange={(e) => setNewFarm({ ...newFarm, currentCrop: e.target.value })} placeholder="Crop" className="rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2" />
              <input type="date" value={newFarm.leaseExpiry} onChange={(e) => setNewFarm({ ...newFarm, leaseExpiry: e.target.value })} className="rounded-lg border border-[#D4DCD2] bg-white px-2 py-2" title="Lease Expiry (if leased)" />
            </div>
            <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] py-2.5 font-bold text-white">
              <Plus className="h-4 w-4" /> Save Farm to Database
            </button>
          </form>
        </SectionCard>
      </div>

      {/* Feature 9: Crop History CRUD (SQLite) */}
      {activeFarm && (
        <SectionCard title={`Crop History — ${activeFarm.name}`} subtitle="Full SQLite CRUD linked directly to this farm plot">
          <form onSubmit={handleAddCrop} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-4 pb-4 border-b border-[#E7ECE5] text-xs">
            <select value={newCrop.season} onChange={(e) => setNewCrop({ ...newCrop, season: e.target.value })} className="rounded-lg border border-[#D4DCD2] bg-[#F4F7F4] px-2.5 py-2 font-bold">
              <option>Rabi</option><option>Kharif</option><option>Zaid</option>
            </select>
            <input type="number" value={newCrop.year} onChange={(e) => setNewCrop({ ...newCrop, year: Number(e.target.value) })} placeholder="Year" className="rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2 font-bold" />
            <input required value={newCrop.crop} onChange={(e) => setNewCrop({ ...newCrop, crop: e.target.value })} placeholder="Crop" className="rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2 font-semibold" />
            <input type="number" value={newCrop.yieldQuintals} onChange={(e) => setNewCrop({ ...newCrop, yieldQuintals: Number(e.target.value) })} placeholder="Yield (q)" className="rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2" />
            <input type="number" value={newCrop.costInr} onChange={(e) => setNewCrop({ ...newCrop, costInr: Number(e.target.value) })} placeholder="Cost ₹" className="rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2" />
            <input type="number" value={newCrop.revenueInr} onChange={(e) => setNewCrop({ ...newCrop, revenueInr: Number(e.target.value) })} placeholder="Revenue ₹" className="rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2" />
            <button type="submit" className="col-span-2 sm:col-span-1 rounded-lg bg-[#059669] hover:bg-[#047857] text-white font-bold px-3 py-2">+ Log Crop</button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead className="bg-[#ECF1EC] text-[#3F5146]">
                <tr>
                  <th className="p-2.5 text-left">Season</th>
                  <th className="p-2.5 text-left">Crop</th>
                  <th className="p-2.5 text-right">Yield</th>
                  <th className="p-2.5 text-right">Cost</th>
                  <th className="p-2.5 text-right">Revenue</th>
                  <th className="p-2.5 text-right">Profit</th>
                  <th className="p-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECF1EC]">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="p-2.5 font-bold">{h.season} {h.year}</td>
                    <td className="p-2.5">{h.crop} <span className="text-[#6B7E72]">{h.variety}</span></td>
                    <td className="p-2.5 text-right">{h.yieldQuintals} q</td>
                    <td className="p-2.5 text-right text-red-700">{formatInr(h.costInr)}</td>
                    <td className="p-2.5 text-right">{formatInr(h.revenueInr)}</td>
                    <td className="p-2.5 text-right font-extrabold text-[#059669]">{formatInr(h.revenueInr - h.costInr)}</td>
                    <td className="p-2.5 text-right">
                      <button onClick={() => handleDeleteCrop(h.id)} className="text-[#76887E] hover:text-red-600"><Trash2 className="h-3.5 w-3.5 inline" /></button>
                    </td>
                  </tr>
                ))}
                {history.length === 0 && (
                  <tr><td colSpan={7} className="p-4 text-center text-[#5B6D62]">No crop history logged for this farm yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
};
