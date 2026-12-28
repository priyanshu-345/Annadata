import React, { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  Tooltip,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Droplets,
  FileText,
  FlaskConical,
  Info,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { CameraUploadCapture } from '../components/CameraUploadCapture';
import { AgroLensSoilPanel } from '../components/AgroLensSoilPanel';
import { formatInr, PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { API_BASE_URL } from '../config/apiBase';

interface AnalysisResp {
  healthScore: number;
  grade: string;
  fertilityClass: string;
  fertilityProbabilities: Array<{ label: string; confidence: number }>;
  fertilityEngine: string;
  diagnostics: Record<string, { label: string; status: 'good' | 'warn' | 'risk'; advice: string }>;
  deficiencies: Array<{ nutrient: string; severity: string; symptom: string; fix: string }>;
  improvements: string[];
  fertilizerMl: Array<{ label: string; confidence: number }>;
  dosagePerAcre: { ureaKg: number; dapKg: number; mopKg: number; compostTonnes: number; estimatedCostInr: number };
}

interface SoilCardRecord {
  id: string;
  cardLabel: string;
  labName: string;
  testedDate: string;
  cropTarget: string;
  soilType: string;
  ph: number;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  organicCarbon: number;
  ec: number;
  healthScore: number;
  fertilityClass: string;
}

interface MoistureLog {
  id: string;
  readingPct: number;
  depthCm: number;
  source: string;
  status: string;
  recordedAt: string;
}

export const SoilIntelligencePage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const [tab, setTab] = useState<'lab' | 'agrolens' | 'type' | 'moisture' | 'cards'>('lab');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [form, setForm] = useState({
    cardLabel: 'Rabi 2026 Plot Test',
    labName: 'KVK Lucknow Soil Health Lab',
    cropTarget: 'Wheat',
    soilType: 'Loamy',
    ph: 7.4,
    nitrogen: 195,
    phosphorus: 18,
    potassium: 268,
    organicCarbon: 0.44,
    ec: 0.62,
    moisture: 36,
    zinc: 0.55,
    iron: 4.8,
    boron: 0.42,
    sulphur: 11.0,
    temperature: 26,
    humidity: 54,
  });

  const [analysis, setAnalysis] = useState<AnalysisResp | null>(null);
  const [soilTypeRes, setSoilTypeRes] = useState<{ predictedSoilType: string; predictions: Array<{ label: string; confidence: number }>; note: string } | null>(null);
  const [soilPhotoUrl, setSoilPhotoUrl] = useState<string | null>(null);
  const [photoRes, setPhotoRes] = useState<{
    surfaceMoistureLabel: string;
    estimatedMoistureHintPct: number;
    whiteCrustPct: number;
    salinityCrustAlert: boolean;
    organicToneHint: string;
    disclaimer: string;
    soilType?: string;
    soilTypeHindi?: string;
    soilConfidencePct?: number;
    bestCrops?: string[];
  } | null>(null);
  const [bestFarmRes, setBestFarmRes] = useState<{
    isSoil?: boolean;
    analysisTrace?: Array<{ step: string; ok: boolean; detail: string }>;
    detectedSoilType: string;
    bestFarmingSummary: string;
    soilPreparation: string;
    whiteCrustPct: number;
    salinityAlert: boolean;
    topCrops: Array<{ crop: string; matchPct: number; idealPh?: number; idealRainMm?: number }>;
    modelInfo: string;
    disclaimer: string;
  } | null>(null);
  const [cards, setCards] = useState<SoilCardRecord[]>([]);
  const [moistureLogs, setMoistureLogs] = useState<MoistureLog[]>([]);
  const [newMoisture, setNewMoisture] = useState(41);
  const [newDepth, setNewDepth] = useState(15);
  const [modelStatus, setModelStatus] = useState<Record<string, { loaded: boolean; metrics?: { test_accuracy?: number; cv5_accuracy_mean?: number } }> | null>(null);

  const runAnalysis = useCallback(async () => {
    try {
      const res = await apiRequest<AnalysisResp>('/soil/analyze', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setAnalysis(res);
    } catch (ex) {
      setErr((ex as Error).message);
    }
  }, [form]);

  useEffect(() => {
    runAnalysis();
  }, [runAnalysis]);

  useEffect(() => {
    apiRequest<typeof modelStatus>('/soil/models/status').then(setModelStatus).catch(() => {});
  }, []);

  const loadProtectedData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [cRes, mRes] = await Promise.all([
        apiRequest<{ cards: SoilCardRecord[] }>('/soil/cards'),
        apiRequest<{ logs: MoistureLog[] }>('/soil/moisture'),
      ]);
      setCards(cRes.cards);
      setMoistureLogs(mRes.logs);
    } catch {}
  }, [isAuthenticated]);

  useEffect(() => {
    loadProtectedData();
  }, [loadProtectedData]);

  const handleSaveCard = async () => {
    if (!isAuthenticated) {
      setErr('Please log in on /auth to save Soil Health Cards to SQLite.');
      return;
    }
    setErr(null);
    try {
      await apiRequest('/soil/cards', { method: 'POST', body: JSON.stringify(form) });
      setMsg(`Saved Soil Health Card "${form.cardLabel}" to SQLite!`);
      loadProtectedData();
    } catch (ex) {
      setErr((ex as Error).message);
    }
  };

  const handleDeleteCard = async (id: string) => {
    await apiRequest(`/soil/cards/${id}`, { method: 'DELETE' });
    setCards((prev) => prev.filter((c) => c.id !== id));
  };

  const handleAddMoisture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setErr('Please log in on /auth to record soil moisture logs.');
      return;
    }
    await apiRequest('/soil/moisture', {
      method: 'POST',
      body: JSON.stringify({ readingPct: newMoisture, depthCm: newDepth, source: 'Sensor / Field Probe' }),
    });
    setMsg(`Logged ${newMoisture}% soil moisture at ${newDepth} cm depth.`);
    loadProtectedData();
  };

  const handleIdentifyType = async () => {
    try {
      const r = await apiRequest<NonNullable<typeof soilTypeRes>>('/soil/identify-type', {
        method: 'POST',
        body: JSON.stringify({
          temperature: form.temperature,
          humidity: form.humidity,
          moisture: form.moisture,
          nitrogen: Math.min(42, form.nitrogen / 12),
          potassium: Math.min(20, form.potassium / 20),
          phosphorous: Math.min(42, form.phosphorus),
        }),
      });
      setSoilTypeRes(r);
    } catch (ex) {
      setErr((ex as Error).message);
    }
  };

  const handlePhotoCapture = async (p: { blob: Blob; dataUrl: string }) => {
    setSoilPhotoUrl(p.dataUrl);
    try {
      const fd = new FormData();
      fd.append('file', p.blob, 'soil.jpg');
      const res = await fetch(`${API_BASE_URL}/predict/soil-photo`, { method: 'POST', body: fd });
      if (res.ok) setPhotoRes(await res.json());
      const fd2 = new FormData();
      fd2.append('file', p.blob, 'soil.jpg');
      fd2.append('tempC', String(form.temperature || 26));
      fd2.append('humidityPct', String(form.humidity || 60));
      const res2 = await fetch(`${API_BASE_URL}/api/soil/photo-best-farming`, { method: 'POST', body: fd2 });
      if (res2.ok) setBestFarmRes(await res2.json());
    } catch {
      setErr('OpenCV backend unreachable on port 8010.');
    }
  };

  const radarData = [
    { metric: 'pH', score: form.ph >= 6 && form.ph <= 7.8 ? 92 : 52 },
    { metric: 'N', score: Math.min(100, Math.round((form.nitrogen / 450) * 100)) },
    { metric: 'P', score: Math.min(100, Math.round((form.phosphorus / 32) * 100)) },
    { metric: 'K', score: Math.min(100, Math.round((form.potassium / 280) * 100)) },
    { metric: 'OC', score: Math.min(100, Math.round((form.organicCarbon / 0.9) * 100)) },
    { metric: 'EC Safe', score: Math.max(20, Math.round(100 - form.ec * 32)) },
  ];

  const moistureChart = moistureLogs
    .slice()
    .reverse()
    .map((m, idx) => ({ label: `#${idx + 1}`, pct: m.readingPct }));

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module B · Features 11–22 · Real ML + SQLite"
        title="Soil Intelligence, Fertility ML & Health Cards"
        subtitle="Soil Health Score, pH/N/P/K, Zn/Fe/B/S micronutrients, Moisture Monitoring, ML Soil Type & Fertility Assessment, Deficiency Detection & Saved Soil Health Cards."
        actions={
          <div className="flex flex-wrap rounded-xl bg-white p-1 border border-[#DCE4DC] shadow-sm">
            {[
              { id: 'lab', label: 'Health & NPK Lab' },
              { id: 'agrolens', label: 'AgroLens Satellite AI' },
              { id: 'type', label: 'Soil Type & Camera' },
              { id: 'moisture', label: 'Moisture Logs' },
              { id: 'cards', label: `SHC Cards (${cards.length})` },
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

      {/* Live ML Model Status Bar */}
      {modelStatus && (
        <div className="flex flex-wrap gap-2 text-[11px]">
          <StatusBadge variant={modelStatus.soil_fertility_model?.loaded ? 'good' : 'warn'}>
            <Cpu className="h-3 w-3" /> Fertility RF: {modelStatus.soil_fertility_model?.metrics?.test_accuracy ? `${(modelStatus.soil_fertility_model.metrics.test_accuracy * 100).toFixed(1)}% (ICAR-calibrated)` : 'OFF'}
          </StatusBadge>
          <StatusBadge variant={modelStatus.fertilizer_model?.loaded ? 'good' : 'warn'}>
            <Cpu className="h-3 w-3" /> Fertilizer RF: {modelStatus.fertilizer_model?.metrics?.test_accuracy ? `${(modelStatus.fertilizer_model.metrics.test_accuracy * 100).toFixed(1)}% (99 rows)` : 'OFF'}
          </StatusBadge>
          <StatusBadge variant={modelStatus.soil_type_model?.loaded ? 'info' : 'warn'}>
            <Cpu className="h-3 w-3" /> Soil Type RF: {modelStatus.soil_type_model?.metrics?.test_accuracy ? `${(modelStatus.soil_type_model.metrics.test_accuracy * 100).toFixed(1)}% (prototype)` : 'OFF'}
          </StatusBadge>
        </div>
      )}

      {analysis && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Soil Health Score (#11)" value={`${analysis.healthScore}/100`} hint={analysis.grade} icon={<FlaskConical className="h-4 w-4" />} tone={analysis.healthScore >= 70 ? 'green' : 'amber'} />
          <StatCard label="Fertility Assessment (#18)" value={analysis.fertilityClass} hint={`Engine: ${analysis.fertilityEngine}`} icon={<Cpu className="h-4 w-4" />} tone={analysis.fertilityClass === 'High' ? 'green' : analysis.fertilityClass === 'Medium' ? 'amber' : 'red'} />
          <StatCard label="Deficiencies Found (#22)" value={`${analysis.deficiencies.length} flags`} hint="Scanning N,P,K,OC,Zn,Fe,B,S" tone={analysis.deficiencies.length > 2 ? 'red' : 'amber'} />
          <StatCard label="Est. Dose Cost / Acre (#20)" value={formatInr(analysis.dosagePerAcre.estimatedCostInr)} hint={`Urea ${analysis.dosagePerAcre.ureaKg}kg · DAP ${analysis.dosagePerAcre.dapKg}kg`} tone="sky" />
        </div>
      )}

      {tab === 'lab' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Interactive Sliders */}
          <SectionCard
            title="Soil Lab Inputs (pH, N, P, K, OC, EC, Zn, Fe, B, S)"
            subtitle="Every change runs live backend analysis via POST /api/soil/analyze"
            right={
              <button onClick={handleSaveCard} className="inline-flex items-center gap-1 rounded-lg bg-[#0A2F1F] hover:bg-[#0F472F] px-3 py-1.5 text-xs font-bold text-white">
                <Plus className="h-3.5 w-3.5" /> Save Soil Health Card
              </button>
            }
            className="lg:col-span-5"
          >
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <input value={form.cardLabel} onChange={(e) => setForm({ ...form, cardLabel: e.target.value })} placeholder="Card label" className="rounded-lg border border-[#D4DCD2] bg-[#F4F7F4] px-2.5 py-1.5 font-semibold" />
                <select value={form.cropTarget} onChange={(e) => setForm({ ...form, cropTarget: e.target.value })} className="rounded-lg border border-[#D4DCD2] bg-[#F4F7F4] px-2.5 py-1.5 font-bold">
                  <option>Wheat</option><option>Maize</option><option>Paddy</option><option>Potato</option><option>Mustard</option><option>Cotton</option>
                </select>
              </div>
              {[
                { key: 'ph', label: 'pH (#12)', min: 4.5, max: 9.2, step: 0.1, unit: '' },
                { key: 'nitrogen', label: 'Nitrogen N (#13)', min: 70, max: 520, step: 5, unit: ' kg/ha' },
                { key: 'phosphorus', label: 'Phosphorus P (#14)', min: 4, max: 45, step: 1, unit: ' kg/ha' },
                { key: 'potassium', label: 'Potassium K (#15)', min: 60, max: 360, step: 5, unit: ' kg/ha' },
                { key: 'organicCarbon', label: 'Organic Carbon', min: 0.15, max: 1.2, step: 0.02, unit: '%' },
                { key: 'ec', label: 'Salinity (EC)', min: 0.1, max: 3.2, step: 0.05, unit: ' dS/m' },
                { key: 'zinc', label: 'Zinc (Zn)', min: 0.1, max: 2.0, step: 0.05, unit: ' ppm' },
                { key: 'iron', label: 'Iron (Fe)', min: 1.0, max: 11.0, step: 0.2, unit: ' ppm' },
                { key: 'boron', label: 'Boron (B)', min: 0.1, max: 1.5, step: 0.05, unit: ' ppm' },
                { key: 'sulphur', label: 'Sulphur (S)', min: 4.0, max: 24.0, step: 0.5, unit: ' ppm' },
              ].map((s) => (
                <div key={s.key}>
                  <div className="flex justify-between mb-0.5">
                    <span className="font-semibold text-[#0F1F18]">{s.label}</span>
                    <strong className="tabular-nums text-[#059669]">{form[s.key as keyof typeof form]}{s.unit}</strong>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={Number(form[s.key as keyof typeof form])}
                    onChange={(e) => setForm({ ...form, [s.key]: Number(e.target.value) })}
                    className="w-full accent-[#059669]"
                  />
                </div>
              ))}
            </div>
          </SectionCard>

          {/* Radar, Diagnostics, Deficiencies & Fertilizer ML */}
          <div className="lg:col-span-7 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <SectionCard title="Nutrient Balance Radar">
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData}>
                      <PolarGrid stroke="#DCE4DC" />
                      <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Radar dataKey="score" stroke="#0A2F1F" fill="#10B981" fillOpacity={0.35} strokeWidth={2} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </SectionCard>

              <SectionCard title="ML Fertilizer Recommendation (#20)">
                <div className="space-y-2 text-xs">
                  {analysis?.fertilizerMl.map((f, i) => (
                    <div key={f.label} className="rounded-lg bg-[#F4F7F4] border border-[#DCE4DC] px-3 py-2 flex justify-between items-center">
                      <span className="font-bold">#{i + 1} {f.label}</span>
                      <StatusBadge variant={i === 0 ? 'good' : 'neutral'}>{(f.confidence * 100).toFixed(1)}%</StatusBadge>
                    </div>
                  ))}
                  {analysis && (
                    <div className="rounded-xl bg-[#0A2F1F] text-white p-3 mt-2 tabular-nums space-y-1">
                      <div className="text-[10px] uppercase text-[#FCD34D] font-bold">Lab-Adjusted Dose / Acre</div>
                      <div>Urea: <strong>{analysis.dosagePerAcre.ureaKg} kg</strong> · DAP: <strong>{analysis.dosagePerAcre.dapKg} kg</strong></div>
                      <div>MOP: <strong>{analysis.dosagePerAcre.mopKg} kg</strong> · FYM: <strong>{analysis.dosagePerAcre.compostTonnes} t</strong></div>
                    </div>
                  )}
                </div>
              </SectionCard>
            </div>

            {analysis && (
              <SectionCard title="Deficiency Detection (#22) & Soil Improvement Plan (#21)">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs mb-4">
                  {analysis.deficiencies.map((d) => (
                    <div key={d.nutrient} className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7]/60 p-3">
                      <div className="flex justify-between font-bold text-[#92400E] mb-0.5">
                        <span>{d.nutrient}</span><span>{d.severity}</span>
                      </div>
                      <div className="text-[#46574E] text-[11px]">{d.symptom}</div>
                      <div className="text-[#0A2F1F] font-semibold text-[11px] mt-1">Fix: {d.fix}</div>
                    </div>
                  ))}
                  {analysis.deficiencies.length === 0 && (
                    <div className="col-span-2 rounded-xl bg-[#E6F7F0] p-3 text-[#065F46] font-bold">No major macro/micro deficiencies detected!</div>
                  )}
                </div>
                <div className="rounded-xl bg-[#0A2F1F] text-white p-4 text-xs space-y-1.5">
                  <div className="text-[10px] uppercase font-bold text-[#FCD34D]">Restoration Suggestions (#21)</div>
                  {analysis.improvements.map((imp, i) => (
                    <div key={i} className="flex items-start gap-2"><AlertCircle className="h-3.5 w-3.5 text-[#FCD34D] shrink-0 mt-0.5" /> {imp}</div>
                  ))}
                </div>
              </SectionCard>
            )}
          </div>
        </div>
      )}

      {tab === 'type' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Live Camera / Photo Soil Surface Check (OpenCV)" subtitle="Estimates surface moisture, darkness & white salt crust" className="lg:col-span-6">
            <CameraUploadCapture captureLabel="Snap & Check Soil Surface" previewUrl={soilPhotoUrl} heightClass="h-[220px]" onCapture={handlePhotoCapture} />
            {photoRes && (
              <div className="mt-3 rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-3 text-xs space-y-1.5">
                {photoRes.soilType && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#DCE4DC]">
                    <span className="font-extrabold text-[#0A2F1F]">
                      {photoRes.soilType} {photoRes.soilTypeHindi ? `· ${photoRes.soilTypeHindi}` : ''}
                    </span>
                    {photoRes.soilConfidencePct ? (
                      <span className="rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 text-[10px] font-bold text-[#065F46]">
                        {photoRes.soilConfidencePct}% match
                      </span>
                    ) : null}
                  </div>
                )}
                <div><strong>Surface Moisture Hint:</strong> {photoRes.surfaceMoistureLabel} (~{photoRes.estimatedMoistureHintPct}%)</div>
                <div><strong>White Salt Crust:</strong> {photoRes.whiteCrustPct}% {photoRes.salinityCrustAlert ? '⚠ Alert' : '(Normal)'}</div>
                <div className="text-[#059669] font-semibold">{photoRes.organicToneHint}</div>
                {photoRes.bestCrops && photoRes.bestCrops.length > 0 && (
                  <div className="pt-1 flex flex-wrap gap-1.5 items-center">
                    <span className="font-bold text-[#0A2F1F]">Best Crops:</span>
                    {photoRes.bestCrops.map((c) => (
                      <span key={c} className="rounded-full bg-white border border-[#A7F3D0] px-2.5 py-0.5 text-[10px] font-extrabold text-[#065F46] capitalize">
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
            {bestFarmRes && (
              <div className={`mt-3 rounded-xl border p-3.5 text-xs space-y-2 ${bestFarmRes.isSoil === false ? 'bg-[#FEF2F2] border-[#FECACA]' : 'bg-[#ECFDF5] border-[#A7F3D0]'}`}>
                <div className={`font-extrabold text-sm ${bestFarmRes.isSoil === false ? 'text-[#991B1B]' : 'text-[#065F46]'}`}>
                  {bestFarmRes.isSoil === false ? '✕ ' : '✓ '}
                  {bestFarmRes.detectedSoilType}
                </div>
                <div className="text-[#0A2F1F] font-semibold">{bestFarmRes.bestFarmingSummary}</div>
                <div className="text-[11px] text-[#46574E]">{bestFarmRes.soilPreparation}</div>
                {bestFarmRes.analysisTrace && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[10px] pt-1">
                    {bestFarmRes.analysisTrace.map((tr) => (
                      <div key={tr.step} className={`rounded-lg border px-2 py-1 ${tr.ok ? 'bg-white border-[#A7F3D0] text-[#065F46]' : 'bg-white border-[#FECACA] text-[#991B1B]'}`}>
                        <div className="font-extrabold truncate">{tr.ok ? '✓' : '✕'} {tr.step}</div>
                        <div className="opacity-85 truncate">{tr.detail}</div>
                      </div>
                    ))}
                  </div>
                )}
                {bestFarmRes.topCrops.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {bestFarmRes.topCrops.map((c) => (
                      <span key={c.crop} className="rounded-full bg-white border border-[#A7F3D0] px-2.5 py-1 text-[10px] font-extrabold text-[#065F46] tabular-nums">
                        {c.crop} ({c.matchPct}%)
                      </span>
                    ))}
                  </div>
                )}
                <div className="text-[10px] text-[#5B6D62]">{bestFarmRes.modelInfo} · {bestFarmRes.disclaimer}</div>
              </div>
            )}
            <div className="mt-3 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] p-2.5 text-[11px] text-[#075985] flex items-start gap-2">
              <Info className="h-4 w-4 shrink-0 mt-0.5" /> Exact N, P, K and pH MUST come from a Soil Health Card lab test or calibrated sensor.
            </div>
          </SectionCard>

          <SectionCard title="ML Soil Type Identification (#17)" subtitle="RandomForest prototype on fertilizer.csv (99 rows — confirm via texture test)" className="lg:col-span-6">
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div><label className="font-bold">Temp °C</label><input type="number" value={form.temperature} onChange={(e) => setForm({ ...form, temperature: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-[#D4DCD2] px-2.5 py-1.5 font-bold" /></div>
                <div><label className="font-bold">Humidity %</label><input type="number" value={form.humidity} onChange={(e) => setForm({ ...form, humidity: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-[#D4DCD2] px-2.5 py-1.5 font-bold" /></div>
                <div><label className="font-bold">Moisture %</label><input type="number" value={form.moisture} onChange={(e) => setForm({ ...form, moisture: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-[#D4DCD2] px-2.5 py-1.5 font-bold" /></div>
              </div>
              <button onClick={handleIdentifyType} className="w-full rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] py-2.5 font-bold text-white">
                Identify Soil Type via ML
              </button>
              {soilTypeRes && (
                <div className="space-y-2 pt-2">
                  <div className="rounded-xl bg-[#E6F7F0] border border-[#A7F3D0] p-3 text-sm font-extrabold text-[#0A2F1F]">
                    Top Predicted Type: {soilTypeRes.predictedSoilType}
                  </div>
                  {soilTypeRes.predictions.map((p) => (
                    <div key={p.label} className="flex justify-between rounded-lg bg-[#F4F7F4] border border-[#DCE4DC] px-3 py-1.5">
                      <span className="font-semibold">{p.label}</span>
                      <strong className="tabular-nums">{(p.confidence * 100).toFixed(1)}%</strong>
                    </div>
                  ))}
                  <p className="text-[11px] text-[#5B6D62]">{soilTypeRes.note}</p>
                </div>
              )}
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'moisture' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Log Soil Moisture Reading (#16)" subtitle="Stored in SQLite (soil_moisture_logs)" right={<Droplets className="h-5 w-5 text-[#0369A1]" />} className="lg:col-span-5">
            {!isAuthenticated && (
              <div className="mb-3 rounded-xl bg-[#FEF3C7] p-3 text-xs text-[#92400E]">
                <Link to="/auth" className="font-bold underline">Sign in</Link> to save persistent moisture readings.
              </div>
            )}
            <form onSubmit={handleAddMoisture} className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between mb-1"><span className="font-bold">Moisture (%)</span><strong>{newMoisture}%</strong></div>
                <input type="range" min="10" max="85" value={newMoisture} onChange={(e) => setNewMoisture(Number(e.target.value))} className="w-full accent-[#0369A1]" />
              </div>
              <div>
                <label className="font-bold">Depth (cm)</label>
                <select value={newDepth} onChange={(e) => setNewDepth(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#D4DCD2] bg-white px-3 py-2 font-bold">
                  <option value={15}>15 cm (Top root zone)</option>
                  <option value={30}>30 cm (Mid root zone)</option>
                  <option value={45}>45 cm (Deep reserve)</option>
                </select>
              </div>
              <button type="submit" className="w-full rounded-xl bg-[#0369A1] hover:bg-[#075985] py-2.5 font-bold text-white">
                Save Moisture Reading
              </button>
            </form>
          </SectionCard>

          <SectionCard title="Root-Zone Moisture Trend" className="lg:col-span-7">
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={moistureChart.length ? moistureChart : [{ label: 'Now', pct: form.moisture }]}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DCE4DC" />
                  <XAxis dataKey="label" />
                  <YAxis domain={[0, 90]} unit="%" />
                  <Tooltip />
                  <ReferenceLine y={35} stroke="#B91C1C" strokeDasharray="4 4" label="Dry Stress" />
                  <Area type="monotone" dataKey="pct" stroke="#0369A1" fill="#E0F2FE" strokeWidth={2.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'agrolens' && (
        <AgroLensSoilPanel
          soilInputs={{
            ph: form.ph,
            ec: form.ec,
            organicCarbon: form.organicCarbon,
            sulphur: form.sulphur,
            zinc: form.zinc,
            iron: form.iron,
            boron: form.boron,
          }}
        />
      )}

      {tab === 'cards' && (
        <SectionCard title="Saved Soil Health Cards (#19)" subtitle="SQLite-persisted Soil Health Card history" right={<FileText className="h-5 w-5 text-[#0A2F1F]" />}>
          {!isAuthenticated ? (
            <p className="text-xs text-[#5B6D62]">Please <Link to="/auth" className="font-bold text-[#059669] underline">sign in</Link> to manage saved Soil Health Cards.</p>
          ) : cards.length === 0 ? (
            <p className="text-xs text-[#5B6D62]">No cards saved yet. Click "Save Soil Health Card" inside the Health & NPK Lab tab!</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {cards.map((c) => (
                <div key={c.id} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-4 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-extrabold text-sm text-[#0A2F1F]">{c.cardLabel}</div>
                      <div className="text-[11px] text-[#5B6D62]">{c.labName} · {c.testedDate} · {c.cropTarget}</div>
                    </div>
                    <button onClick={() => handleDeleteCard(c.id)} className="text-[#76887E] hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 tabular-nums">
                    <div className="rounded-lg bg-white p-2 border border-[#DCE4DC]">Score <strong>{c.healthScore}/100</strong></div>
                    <div className="rounded-lg bg-white p-2 border border-[#DCE4DC]">Fertility <strong>{c.fertilityClass}</strong></div>
                    <div className="rounded-lg bg-white p-2 border border-[#DCE4DC]">pH <strong>{c.ph}</strong></div>
                  </div>
                  <div className="text-[11px] text-[#46574E] tabular-nums">N: {c.nitrogen} · P: {c.phosphorus} · K: {c.potassium} · OC: {c.organicCarbon}% · EC: {c.ec}</div>
                  <button onClick={() => window.print()} className="inline-flex items-center gap-1 text-[#059669] font-bold hover:underline">
                    <Printer className="h-3.5 w-3.5" /> Print Card
                  </button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
};
