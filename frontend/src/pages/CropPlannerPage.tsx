import React, { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  CheckCircle2,
  Cpu,
  ExternalLink,
  MapPin,
  Navigation,
  RefreshCw,
  Save,
  Sprout,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { formatInr, PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';

interface CropRecItem {
  cropKey: string;
  cropName: string;
  mlProbability: number;
  suitabilityScore: number;
  seasons: string[];
  waterNeed: string;
  waterMm: number;
  yieldQPerAcre: number;
  yieldSource: string;
  totalYieldQ: number;
  pricePerQ: number;
  totalCostInr: number;
  totalRevenueInr: number;
  netProfitInr: number;
  roiPct: number;
  budgetFit: boolean;
  rotationSuggestions: string[];
  intercropSuggestions: string[];
  reasons: string[];
  caveats: string[];
}

interface RecommendResp {
  engine: string;
  location: string;
  liveWeather?: {
    source: string;
    tempC: number;
    humidityPct: number;
    rain15dMm: number;
    effectiveRainfallMm: number;
    observedAt: string;
  };
  modelInputsUsed?: { N: number; P: number; K: number; ph: number; tempC: number; humidityPct: number; rainfallMm: number };
  npkClamped?: boolean;
  dataTransparencyNote?: string;
  topSuitability: CropRecItem[];
  bestForProfit: CropRecItem | null;
  profitRanking: CropRecItem[];
}

interface SavedCropPlan {
  id: string;
  farmName: string;
  state: string;
  district: string;
  season: string;
  areaAcres: number;
  gpsLat: number;
  gpsLng: number;
  recommendedCrop: string;
  suitabilityScore: number;
  estProfitInr: number;
  createdAt: string;
}

export const CropPlannerPage: React.FC = () => {
  const { activeFarm } = useApp();
  const { isAuthenticated } = useAuth();
  const [tab, setTab] = useState<'recommend' | 'profit' | 'geotag'>('recommend');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [inputs, setInputs] = useState({
    N: 90,
    P: 42,
    K: 43,
    ph: activeFarm.soil.ph,
    temperature: 23,
    humidity: 76,
    rainfall: 185,
    season: 'All',
    state: 'Uttar Pradesh',
    district: 'LUCKNOW',
    waterAvailability: 'Medium',
    areaAcres: activeFarm.areaAcres,
    budgetInr: 75000,
  });

  // Google Maps GPS Geo-Tag State
  const [gpsLat, setGpsLat] = useState(activeFarm.gpsCenter.lat);
  const [gpsLng, setGpsLng] = useState(activeFarm.gpsCenter.lng);
  const [mapType, setMapType] = useState<'k' | 'm' | 'h'>('h'); // h=hybrid satellite+labels, k=satellite, m=roadmap
  const [geoNote, setGeoNote] = useState('Showing active plot coordinates. Click "Fetch Live GPS" outdoors to geo-tag exact field.');

  const [statesList, setStatesList] = useState<string[]>(['Uttar Pradesh', 'Punjab', 'Maharashtra', 'Madhya Pradesh', 'Bihar', 'Rajasthan', 'Haryana', 'Gujarat']);
  const [districtsList, setDistrictsList] = useState<string[]>(['LUCKNOW', 'KANPUR NAGAR', 'VARANASI', 'BARABANKI', 'AGRA', 'PRAYAGRAJ']);
  const [autoLiveWeather, setAutoLiveWeather] = useState(true);
  const [resp, setResp] = useState<RecommendResp | null>(null);
  const [savedPlans, setSavedPlans] = useState<SavedCropPlan[]>([]);
  const [busy, setBusy] = useState(false);

  const runRecommend = useCallback(async (overrideInputs?: typeof inputs, overrideLat = gpsLat, overrideLng = gpsLng) => {
    setBusy(true);
    setErr(null);
    const active = overrideInputs || inputs;
    try {
      const r = await apiRequest<RecommendResp>('/crops/recommend', {
        method: 'POST',
        body: JSON.stringify({
          ...active,
          gpsLat: overrideLat,
          gpsLng: overrideLng,
          autoLiveWeather,
        }),
      });
      setResp(r);
      if (autoLiveWeather && r.liveWeather?.source === 'open-meteo-live') {
        setInputs((prev) => ({
          ...prev,
          temperature: r.liveWeather!.tempC,
          humidity: r.liveWeather!.humidityPct,
          rainfall: r.liveWeather!.effectiveRainfallMm,
        }));
      }
    } catch (ex) {
      setErr((ex as Error).message);
    } finally {
      setBusy(false);
    }
  }, [inputs, gpsLat, gpsLng, autoLiveWeather]);

  const pullLatestSoilCard = async () => {
    if (!isAuthenticated) {
      setErr('Sign in on /auth to pull your saved SQLite Soil Health Card.');
      return;
    }
    setErr(null);
    try {
      const s = await apiRequest<{ found: boolean; cardLabel?: string; N?: number; P?: number; K?: number; ph?: number }>('/crops/latest-soil');
      if (!s.found) {
        setErr('No saved Soil Health Card found yet. Save one in Module B (/soil) first!');
        return;
      }
      const next = { ...inputs, N: s.N!, P: s.P!, K: s.K!, ph: s.ph! };
      setInputs(next);
      setMsg(`Loaded real Soil Health Card "${s.cardLabel}" (N:${s.N}, P:${s.P}, K:${s.K}, pH:${s.ph}) — running live dual ML!`);
      runRecommend(next);
    } catch (ex) {
      setErr((ex as Error).message);
    }
  };

  useEffect(() => {
    runRecommend();
    apiRequest<{ states: string[] }>('/crops/models/status')
      .then((d) => {
        if (d.states?.length) setStatesList(d.states);
      })
      .catch(() => {});
    apiRequest<{ districts: string[] }>('/crops/districts')
      .then((d) => {
        if (d.districts?.length) setDistrictsList(d.districts);
      })
      .catch(() => {});
  }, []); // initial load

  const loadPlans = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const r = await apiRequest<{ plans: SavedCropPlan[] }>('/crops/plans');
      setSavedPlans(r.plans);
    } catch {}
  }, [isAuthenticated]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const fetchLiveGps = () => {
    if (!navigator.geolocation) {
      setGeoNote('GPS not available on this browser.');
      return;
    }
    setGeoNote('Fetching satellite GPS lock...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setGpsLat(lat);
        setGpsLng(lng);
        setGeoNote(`Live GPS locked (±${pos.coords.accuracy.toFixed(1)} m accuracy) at ${lat}°N, ${lng}°E.`);
      },
      (e) => setGeoNote(`GPS error: ${e.message}. You can manually enter lat/lng below.`),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSavePlan = async (crop: CropRecItem) => {
    if (!isAuthenticated) {
      setErr('Please sign in on /auth to save geo-tagged crop plans to SQLite.');
      return;
    }
    setErr(null);
    try {
      await apiRequest('/crops/plans', {
        method: 'POST',
        body: JSON.stringify({
          farmName: activeFarm.name,
          state: inputs.state,
          district: inputs.district,
          season: inputs.season === 'All' ? crop.seasons[0] || 'Rabi' : inputs.season,
          areaAcres: inputs.areaAcres,
          gpsLat,
          gpsLng,
          recommendedCrop: crop.cropName,
          suitabilityScore: crop.suitabilityScore,
          estProfitInr: crop.netProfitInr,
          inputs,
        }),
      });
      setMsg(`Geo-tagged plan saved: ${crop.cropName} at (${gpsLat.toFixed(5)}, ${gpsLng.toFixed(5)})!`);
      loadPlans();
    } catch (ex) {
      setErr((ex as Error).message);
    }
  };

  const handleDeletePlan = async (id: string) => {
    await apiRequest(`/crops/plans/${id}`, { method: 'DELETE' });
    setSavedPlans((p) => p.filter((x) => x.id !== id));
  };

  const profitChartData = (resp?.profitRanking || []).map((c) => ({
    name: c.cropName.split(' ')[0],
    profit: c.netProfitInr,
    cost: c.totalCostInr,
  }));

  const googleEmbedUrl = `https://maps.google.com/maps?q=${gpsLat},${gpsLng}&t=${mapType}&z=17&output=embed`;
  const googleDirectUrl = `https://www.google.com/maps/search/?api=1&query=${gpsLat},${gpsLng}`;

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module C · Features 23–31 · Dual Real ML + Google Maps GPS"
        title="AI Crop Recommendation, Profit Ranker & Satellite Geo-Tagging"
        subtitle="Powered by real trained RandomForest (2,200 rows, 99.55% acc) + India Crop Yield HistGradientBoosting (60k rows, R² 0.945) + Google Maps Satellite GPS Geo-Tagging."
        actions={
          <div className="flex flex-wrap rounded-xl bg-white p-1 border border-[#DCE4DC] shadow-sm">
            {[
              { id: 'recommend', label: 'AI Recommender' },
              { id: 'profit', label: 'Max Profit & Rotation' },
              { id: 'geotag', label: `Google GPS Map (${savedPlans.length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === t.id ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />

      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-bold text-red-700">{err}</div>}
      {msg && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-bold text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}

      {resp?.liveWeather && (
        <div className="rounded-xl border border-[#C6E6CE] bg-[#E4F2E8] px-4 py-3 text-xs text-[#14532D] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <strong>LIVE REAL-TIME FEED ({resp.liveWeather.source}):</strong>{' '}
            Temp <strong>{resp.liveWeather.tempC}°C</strong> · RH <strong>{resp.liveWeather.humidityPct}%</strong> · 15d Rain <strong>{resp.liveWeather.rain15dMm} mm</strong> (eff. <strong>{resp.liveWeather.effectiveRainfallMm} mm</strong>) at <code>{gpsLat.toFixed(4)}°N, {gpsLng.toFixed(4)}°E</code>
            {resp.npkClamped && <span className="ml-2 text-[#92400E] font-bold">· NPK clamped to RF domain (N≤140, P≤145, K≤205)</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
              <input type="checkbox" checked={autoLiveWeather} onChange={(e) => setAutoLiveWeather(e.target.checked)} className="accent-[#059669]" />
              Auto Live Weather
            </label>
            <button onClick={pullLatestSoilCard} className="rounded-lg bg-[#14532D] text-white px-2.5 py-1 font-bold">
              Pull SQLite Soil Card
            </button>
          </div>
        </div>
      )}

      {/* Top KPI Strip */}
      {resp && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Top AI Match (#23)" value={resp.topSuitability[0]?.cropName || '—'} hint={`Score ${resp.topSuitability[0]?.suitabilityScore}/100`} icon={<Sprout className="h-4 w-4" />} tone="green" />
          <StatCard label="Best for Max Profit (#31)" value={resp.bestForProfit?.cropName || '—'} hint={resp.bestForProfit ? `${formatInr(resp.bestForProfit.netProfitInr)} net · ROI ${resp.bestForProfit.roiPct}%` : ''} icon={<TrendingUp className="h-4 w-4" />} tone="amber" />
          <StatCard label="Location Yield ML (#27)" value={resp.location} hint={`Engine: ${resp.engine}`} icon={<Cpu className="h-4 w-4" />} tone="sky" />
          <StatCard label="Active Geo-Tag GPS" value={`${gpsLat.toFixed(3)}°N`} hint={`${gpsLng.toFixed(3)}°E · ${inputs.areaAcres} acres`} icon={<MapPin className="h-4 w-4" />} tone="default" />
        </div>
      )}

      {/* Input Parameter Bar (Features 24–28) */}
      <SectionCard title="Soil, Weather, Season, Location & Water Inputs (#24–#28)" subtitle="Adjust any field condition and run the dual-ML engine live">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
          <div>
            <label className="font-bold text-[#46574E]">State (#27)</label>
            <select value={inputs.state} onChange={(e) => setInputs({ ...inputs, state: e.target.value })} className="mt-1 w-full rounded-lg border border-[#D4DCD2] bg-[#F4F7F4] px-2 py-2 font-semibold">
              {statesList.map((st) => <option key={st}>{st}</option>)}
            </select>
          </div>
          <div>
            <label className="font-bold text-[#46574E]">District (Trained 645)</label>
            <input list="trained-districts" value={inputs.district} onChange={(e) => setInputs({ ...inputs, district: e.target.value })} className="mt-1 w-full rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2 font-semibold" />
            <datalist id="trained-districts">
              {districtsList.map((dt) => <option key={dt} value={dt} />)}
            </datalist>
          </div>
          <div>
            <label className="font-bold text-[#46574E]">Season (#26)</label>
            <select value={inputs.season} onChange={(e) => setInputs({ ...inputs, season: e.target.value })} className="mt-1 w-full rounded-lg border border-[#D4DCD2] bg-[#F4F7F4] px-2 py-2 font-bold">
              <option>All</option><option>Rabi</option><option>Kharif</option><option>Zaid</option><option>Whole Year</option>
            </select>
          </div>
          <div>
            <label className="font-bold text-[#46574E]">Water (#28)</label>
            <select value={inputs.waterAvailability} onChange={(e) => setInputs({ ...inputs, waterAvailability: e.target.value })} className="mt-1 w-full rounded-lg border border-[#D4DCD2] bg-[#F4F7F4] px-2 py-2 font-bold">
              <option>Low</option><option>Medium</option><option>High</option>
            </select>
          </div>
          <div>
            <label className="font-bold text-[#46574E]">Area (Acres)</label>
            <input type="number" step="0.2" value={inputs.areaAcres} onChange={(e) => setInputs({ ...inputs, areaAcres: Math.max(0.2, Number(e.target.value) || 1) })} className="mt-1 w-full rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2 font-bold tabular-nums" />
          </div>
          <div>
            <label className="font-bold text-[#46574E]">Budget (₹)</label>
            <input type="number" step="5000" value={inputs.budgetInr} onChange={(e) => setInputs({ ...inputs, budgetInr: Number(e.target.value) || 50000 })} className="mt-1 w-full rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-2 font-bold tabular-nums" />
          </div>
          <div className="flex items-end">
            <button onClick={() => runRecommend()} disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] py-2 font-bold text-white shadow">
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> Run Live AI
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mt-3 pt-3 border-t border-[#E7ECE5] text-xs">
          {[
            { k: 'N', l: 'N (kg/ha)' },
            { k: 'P', l: 'P (kg/ha)' },
            { k: 'K', l: 'K (kg/ha)' },
            { k: 'ph', l: 'Soil pH' },
            { k: 'temperature', l: 'Temp (°C)' },
            { k: 'humidity', l: 'Humidity (%)' },
            { k: 'rainfall', l: 'Rainfall (mm)' },
          ].map((f) => (
            <div key={f.k}>
              <label className="text-[10px] font-bold uppercase text-[#5B6D62]">{f.l}</label>
              <input
                type="number"
                step={f.k === 'ph' ? '0.1' : '1'}
                value={inputs[f.k as keyof typeof inputs]}
                onChange={(e) => setInputs({ ...inputs, [f.k]: Number(e.target.value) })}
                className="mt-0.5 w-full rounded-lg border border-[#D4DCD2] bg-[#F4F7F4] px-2.5 py-1.5 font-bold tabular-nums"
              />
            </div>
          ))}
        </div>
      </SectionCard>

      {tab === 'recommend' && resp && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {resp.topSuitability.map((c, idx) => (
            <div key={c.cropKey} className="card-surface p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#6B7E72]">Rank #{idx + 1} · {c.seasons.join('/')}</span>
                    <h3 className="text-base font-extrabold text-[#0A2F1F]">{c.cropName}</h3>
                  </div>
                  <div className="rounded-xl bg-[#E6F7F0] px-2.5 py-1 text-center shrink-0">
                    <div className="text-sm font-extrabold text-[#059669] tabular-nums leading-none">{c.suitabilityScore}</div>
                    <div className="text-[8px] font-bold uppercase text-[#065F46]">Score</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-3 text-[11px] tabular-nums">
                  <div className="rounded-lg bg-[#F4F7F4] p-2">ML Prob <strong>{(c.mlProbability * 100).toFixed(1)}%</strong></div>
                  <div className="rounded-lg bg-[#F4F7F4] p-2">Water <strong>{c.waterNeed}</strong></div>
                  <div className="rounded-lg bg-[#F4F7F4] p-2">Yield <strong>{c.yieldQPerAcre} q/ac</strong></div>
                  <div className="rounded-lg bg-[#E6F7F0] p-2 text-[#065F46]">Profit <strong>{formatInr(c.netProfitInr)}</strong></div>
                </div>

                <div className="mt-2.5 space-y-1 text-[11px] text-[#46574E]">
                  <div><strong>Rotate (#29):</strong> {c.rotationSuggestions.slice(0, 2).join(', ')}</div>
                  <div><strong>Intercrop (#30):</strong> {c.intercropSuggestions.slice(0, 2).join(', ')}</div>
                </div>
                {c.caveats.length > 0 && (
                  <div className="mt-1.5 text-[10px] text-[#B45309] font-semibold">⚠ {c.caveats[0]}</div>
                )}
              </div>

              <button
                onClick={() => handleSavePlan(c)}
                className="w-full inline-flex items-center justify-center gap-1 rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] py-2 text-xs font-bold text-white"
              >
                <Save className="h-3.5 w-3.5" /> Geo-Tag & Save Plan
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'profit' && resp && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Top Profit Ranking (#31)" subtitle={`Net Profit vs. Cultivation Cost across ${inputs.areaAcres} acres`} className="lg:col-span-7">
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={profitChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DCE4DC" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => formatInr(val)} />
                  <Bar dataKey="profit" name="Net Profit" fill="#059669" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="cost" name="Cost" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard title="Rotation (#29) & Intercropping (#30) Matrix" className="lg:col-span-5">
            <div className="space-y-2.5 text-xs">
              {resp.profitRanking.map((c) => (
                <div key={c.cropKey} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3">
                  <div className="flex items-center justify-between font-bold text-[#0A2F1F]">
                    <span>{c.cropName}</span>
                    <StatusBadge variant="good">ROI {c.roiPct}%</StatusBadge>
                  </div>
                  <div className="text-[11px] text-[#46574E] mt-1"><strong>Next Rotation:</strong> {c.rotationSuggestions.join(' → ')}</div>
                  <div className="text-[11px] text-[#059669] mt-0.5"><strong>Intercrop:</strong> {c.intercropSuggestions.join(' · ')}</div>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'geotag' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Live Google Maps Satellite View & Geo-Tagger */}
          <SectionCard
            title="Google Maps Satellite Geo-Tagging & Field Area"
            subtitle={geoNote}
            right={
              <div className="flex flex-wrap gap-1.5">
                <button onClick={fetchLiveGps} className="inline-flex items-center gap-1 rounded-lg bg-[#0369A1] text-white px-3 py-1.5 text-xs font-bold">
                  <Navigation className="h-3.5 w-3.5" /> Fetch Live GPS
                </button>
                <a href={googleDirectUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0A2F1F]">
                  Open Google Maps <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            }
            className="lg:col-span-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
              <div className="flex gap-2">
                <input type="number" step="0.0001" value={gpsLat} onChange={(e) => setGpsLat(Number(e.target.value))} className="w-32 rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-1.5 font-mono font-bold" />
                <input type="number" step="0.0001" value={gpsLng} onChange={(e) => setGpsLng(Number(e.target.value))} className="w-32 rounded-lg border border-[#D4DCD2] bg-white px-2.5 py-1.5 font-mono font-bold" />
              </div>
              <div className="flex rounded-lg bg-[#ECF1EC] p-0.5">
                {[
                  { id: 'h', l: 'Satellite+Labels' },
                  { id: 'k', l: 'Satellite' },
                  { id: 'm', l: 'Road Map' },
                ].map((m) => (
                  <button key={m.id} onClick={() => setMapType(m.id as typeof mapType)} className={`rounded px-2.5 py-1 text-[11px] font-bold ${mapType === m.id ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}>
                    {m.l}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl overflow-hidden border border-[#C2CDC2] bg-[#E5ECE6] h-[360px]">
              <iframe
                title="Google Maps Field Satellite"
                src={googleEmbedUrl}
                className="w-full h-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
            <div className="mt-2.5 text-[11px] text-[#5B6D62] flex items-center justify-between">
              <span>Area Analysis: <strong>{inputs.areaAcres} acres</strong> · <strong>{(inputs.areaAcres * 1.6).toFixed(2)} UP Bigha</strong> · <strong>{Math.round(inputs.areaAcres * 43560).toLocaleString('en-IN')} ft²</strong></span>
              <Link to="/land-measurer" className="font-bold text-[#059669] hover:underline">Walk Perimeter (AR) →</Link>
            </div>
          </SectionCard>

          {/* Saved Geo-Tagged Plans (SQLite) */}
          <SectionCard title="Saved Geo-Tagged Crop Plans" subtitle="Stored in SQLite (crop_plans table)" className="lg:col-span-5">
            {!isAuthenticated ? (
              <p className="text-xs text-[#5B6D62]">Please <Link to="/auth" className="font-bold text-[#059669] underline">sign in</Link> to save & view geo-tagged field plans.</p>
            ) : savedPlans.length === 0 ? (
              <p className="text-xs text-[#5B6D62]">No plans saved yet. Click "Geo-Tag & Save Plan" on any crop card in AI Recommender tab!</p>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1 text-xs">
                {savedPlans.map((p) => (
                  <div key={p.id} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-[#0A2F1F]">{p.recommendedCrop} <span className="font-normal text-[#5B6D62]">({p.season})</span></div>
                      <div className="text-[11px] text-[#46574E]">{p.farmName} · {p.areaAcres} ac · {p.district}</div>
                      <div className="font-mono text-[10px] text-[#0369A1] mt-0.5">{p.gpsLat.toFixed(5)}°N, {p.gpsLng.toFixed(5)}°E</div>
                      <div className="mt-1 flex gap-1.5">
                        <StatusBadge variant="good">Score {p.suitabilityScore}</StatusBadge>
                        <StatusBadge variant="warn">{formatInr(p.estProfitInr)}</StatusBadge>
                      </div>
                    </div>
                    <button onClick={() => handleDeletePlan(p.id)} className="text-[#76887E] hover:text-red-600 p-1">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      )}
    </div>
  );
};
