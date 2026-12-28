import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bug, CheckCircle2, History, ShieldAlert, Sprout } from 'lucide-react';
import { CameraUploadCapture } from '../components/CameraUploadCapture';
import { useApp } from '../context/AppContext';
import { PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';
import { API_BASE_URL } from '../config/apiBase';

interface PestItem {
  id: string;
  name: string;
  crops: string[];
  damage: string;
  etl: string;
  organic: string;
  chemical: string;
}

interface WeedItem {
  id: string;
  name: string;
  type: string;
  crops: string[];
  severity: string;
  organic: string;
  chemical: string;
}

interface ScanOut {
  scanId: string;
  engine: string;
  mode: string;
  crop: string;
  detectedLabel: string;
  confidencePct: number;
  severity: string;
  damageOrCoverPct: number;
  edgeTexturePct: number;
  organicControl: string;
  chemicalControl: string;
  disclaimer: string;
}

const API = `${API_BASE_URL}`;

export const PestWeedPage: React.FC = () => {
  const { activeFarm } = useApp();
  const [scanMode, setScanMode] = useState<'pest' | 'weed'>('pest');
  const [crop, setCrop] = useState(activeFarm.currentCrop || 'Wheat');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanOut | null>(null);
  const [pests, setPests] = useState<PestItem[]>([]);
  const [weeds, setWeeds] = useState<WeedItem[]>([]);
  const [history, setHistory] = useState<Array<{ id: string; mode: string; crop: string; detected_label: string; confidence_pct: number; severity: string; created_at: string }>>([]);
  const [outbreak, setOutbreak] = useState<{ source: string; tempC: number; humidityPct: number; highRhHours48h: number; alerts: Array<{ pest: string; level: string; variant: 'good' | 'warn' | 'risk'; trigger: string; action: string }> } | null>(null);
  const [trapCount, setTrapCount] = useState(5);

  const loadData = () => {
    fetch(`${API}/api/module-g/catalog`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setPests(d.pests || []);
          setWeeds(d.weeds || []);
        }
      })
      .catch(() => {});
    fetch(`${API}/api/module-g/history`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.scans) setHistory(d.scans);
      })
      .catch(() => {});
    fetch(`${API}/api/module-g/outbreak-alerts?lat=${activeFarm.gpsCenter.lat}&lng=${activeFarm.gpsCenter.lng}&crop=${encodeURIComponent(crop)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setOutbreak(d);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, [crop, activeFarm.gpsCenter.lat, activeFarm.gpsCenter.lng]);

  const handleCapture = async (payload: { blob: Blob; dataUrl: string; source: string }) => {
    setPhotoUrl(payload.dataUrl);
    try {
      const fd = new FormData();
      fd.append('file', payload.blob, 'pest_weed.jpg');
      fd.append('mode', scanMode);
      fd.append('crop', crop);
      fd.append('sourceLabel', payload.source);
      const res = await fetch(`${API}/api/module-g/scan`, { method: 'POST', body: fd });
      if (res.ok) {
        const d: ScanOut = await res.json();
        setScanResult(d);
        loadData();
      }
    } catch {}
  };

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module G · Features 73–82 · OpenCV Screening + Live Open-Meteo Outbreak Radar"
        title="Pest, Insect & Weed Detection Center"
        subtitle="Camera insect/damage & weed cover detection, severity analysis, real Indian pest/weed identification catalog, organic IPM & CIBRC chemical guidance, SQLite scan history & live weather-driven outbreak alerts."
        actions={
          <div className="flex rounded-xl bg-white p-1 border border-[#DCE4DC] shadow-sm">
            <button onClick={() => setScanMode('pest')} className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${scanMode === 'pest' ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}>
              73–76 · Pest & Insect
            </button>
            <button onClick={() => setScanMode('weed')} className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${scanMode === 'weed' ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}>
              77–78 · Weed Detection
            </button>
          </div>
        }
      />

      <SolvedProblemsStrip problemNumbers={[46, 48, 49, 51]} title="All 10 Features of Module G (#73–#82) · Pest, Insect, Weed ID, IPM & Live Outbreak Alerts" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Pest Catalog" value={String(pests.length || 6)} hint="Aphid, Borer, FAW, Whitefly" icon={<Bug className="h-4 w-4" />} tone="amber" />
        <StatCard label="Weed Catalog" value={String(weeds.length || 6)} hint="Phalaris, Bathua, Motha" icon={<Sprout className="h-4 w-4" />} tone="green" />
        <StatCard label="Outbreak Alerts" value={String(outbreak?.alerts.length || 1)} hint={`Live ${outbreak?.humidityPct ?? '--'}% RH`} tone="red" />
        <StatCard label="Saved Scans" value={String(history.length)} hint="SQLite annadata.db" icon={<History className="h-4 w-4" />} tone="sky" />
      </div>

      {/* Camera Scanner + Report */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard title={`73–78. Live ${scanMode === 'pest' ? 'Pest / Insect & Damage' : 'Weed Cover'} Scanner`} subtitle="OpenCV visual damage & weed-cover screening paired with CIBRC/IPM catalog" className="lg:col-span-6">
          <div className="mb-3 flex items-center gap-2 text-xs">
            <label className="font-bold">Crop:</label>
            <select value={crop} onChange={(e) => setCrop(e.target.value)} className="flex-1 rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-2 font-bold">
              {['Wheat', 'Paddy', 'Potato', 'Mustard', 'Maize', 'Chickpea', 'Tomato', 'Mango'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <CameraUploadCapture
            captureLabel={`Scan ${scanMode === 'pest' ? 'Pest / Damage' : 'Weed Patch'}`}
            previewUrl={photoUrl}
            heightClass="h-[240px]"
            onCapture={handleCapture}
          />
        </SectionCard>

        <SectionCard title="75–81. Severity Report & Control Plan" right={<Bug className="h-5 w-5 text-[#F59E0B]" />} className="lg:col-span-6">
          {scanResult ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-[#0D2419] text-white p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-emerald-300">{scanResult.scanId} · {scanResult.engine}</div>
                  <div className="text-lg font-extrabold mt-0.5">{scanResult.detectedLabel}</div>
                  <div className="text-[11px] text-[#B7C9BE]">
                    {scanResult.mode === 'weed' ? `Weed Cover Index: ${scanResult.damageOrCoverPct}%` : `Leaf Damage Score: ${scanResult.damageOrCoverPct}%`} · Texture Edge {scanResult.edgeTexturePct}%
                  </div>
                </div>
                <StatusBadge variant={scanResult.severity === 'High' ? 'risk' : scanResult.severity === 'Moderate' ? 'warn' : 'good'}>
                  {scanResult.confidencePct}% · {scanResult.severity}
                </StatusBadge>
              </div>
              <div className="rounded-xl bg-[#E4F2E8] border border-[#C6E6CE] p-3 text-[#14532D] flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <div><strong>80. Organic First:</strong> {scanResult.organicControl}</div>
              </div>
              <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] p-3 text-[#92400E] flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div><strong>81. CIBRC Chemical Guidance:</strong> {scanResult.chemicalControl}</div>
              </div>
              <p className="text-[10px] text-[#5B6D62]">{scanResult.disclaimer}</p>
            </div>
          ) : (
            <p className="text-xs text-[#5B6D62] py-10 text-center">Open live camera or upload a photo of an insect, chewed leaf, or weed patch to generate a real control plan saved to SQLite.</p>
          )}

          <div className="mt-4 pt-4 border-t border-[#E7ECE5] space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="font-bold">Weekly Trap Count (ETL = 8)</span>
              <strong className="tabular-nums">{trapCount} insects/trap</strong>
            </div>
            <input type="range" min="0" max="20" value={trapCount} onChange={(e) => setTrapCount(Number(e.target.value))} className="w-full accent-[#F59E0B]" />
            <StatusBadge variant={trapCount >= 8 ? 'risk' : 'good'}>
              {trapCount >= 8 ? 'ETL Breached — Start IPM Control!' : 'Safe Level — Continue Bio Monitoring'}
            </StatusBadge>
          </div>
        </SectionCard>
      </div>

      {/* 82. Live Pest Outbreak Alerts (Real Open-Meteo) */}
      <SectionCard
        title="82. Live Pest & Fungal Outbreak Alerts (Open-Meteo Weather Driven)"
        subtitle={outbreak ? `Source: ${outbreak.source} · Live ${outbreak.tempC}°C · ${outbreak.humidityPct}% RH · ${outbreak.highRhHours48h} hrs ≥82% RH` : 'Loading live weather outbreak signals...'}
        right={<ShieldAlert className="h-5 w-5 text-[#B91C1C]" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {(outbreak?.alerts || []).map((al) => (
            <div key={al.pest} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3.5 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <strong className="text-[#0A2F1F]">{al.pest}</strong>
                <StatusBadge variant={al.variant}>{al.level}</StatusBadge>
              </div>
              <div className="text-[11px] font-bold text-[#5B6D62]">{al.trigger}</div>
              <div className="text-[#46574E]">{al.action}</div>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Catalogs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard title="74 & 79. Indian Crop Pest Control Catalog">
          <div className="space-y-2.5 text-xs">
            {pests.map((p) => (
              <div key={p.id} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#0A2F1F]">{p.name}</span>
                  <StatusBadge variant="neutral">{p.crops.join(', ')}</StatusBadge>
                </div>
                <div className="text-[#46574E]">{p.damage} <strong>ETL:</strong> {p.etl}</div>
                <div className="text-[#059669]"><strong>Organic:</strong> {p.organic}</div>
                <div className="text-[#92400E]"><strong>Chemical:</strong> {p.chemical}</div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="78. Indian Crop Weed Identification Matrix">
          <div className="space-y-2.5 text-xs">
            {weeds.map((w) => (
              <div key={w.id} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#0A2F1F]">{w.name}</span>
                  <StatusBadge variant={w.severity === 'High' ? 'risk' : 'warn'}>{w.type} · {w.severity}</StatusBadge>
                </div>
                <div className="text-[#5B6D62]">Crops: {w.crops.join(', ')}</div>
                <div className="text-[#059669]"><strong>Organic:</strong> {w.organic}</div>
                <div className="text-[#92400E]"><strong>Chemical:</strong> {w.chemical}</div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      {/* Scan History */}
      <SectionCard title="Saved Pest & Weed Scan History (SQLite)">
        {history.length === 0 ? (
          <p className="text-xs text-[#5B6D62]">No pest/weed scans logged yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {history.map((s) => (
              <div key={s.id} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#0A2F1F] truncate">{s.detected_label}</div>
                  <div className="text-[10px] text-[#5B6D62]">{s.mode.toUpperCase()} · {s.crop} · {s.created_at.slice(0, 10)}</div>
                </div>
                <StatusBadge variant={s.severity === 'High' ? 'risk' : 'warn'}>{s.confidence_pct}%</StatusBadge>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
