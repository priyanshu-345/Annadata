import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Apple,
  CheckCircle2,
  MapPin,
  Mic,
  Pause,
  PhoneCall,
  Play,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { API_BASE_URL } from '../config/apiBase';
import { formatInr, PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';

const API = `${API_BASE_URL}/api/anumaan`;

type PortalTab = 'fruitnerf' | 'workout' | 'fcc' | 'voice_sih';

interface FccLogItem {
  id: string;
  channel: string;
  language: string;
  farmerPhone: string;
  topic: string;
  message: string;
  reply: string;
  createdAt: string;
}

interface FruitStatus {
  repoPresent: boolean;
  rfModelLoaded: boolean;
  cnnWeightsCached: boolean;
  metrics?: { classes: string[]; numClasses: number; totalCalibrationSamples: number; internalCalibrationHoldoutAcc: number; honestNote: string } | null;
  templates: Array<{ name: string; present: boolean; sizeBytes: number; isLfsPointer?: boolean }>;
  realBenchmarks: Array<{ id: string; gtCount: number; eps: number; clusterMergeDist: number; minSamples: number; outlierRadius: number; template: string }>;
  supportedFruits: Record<string, { label: string; avgG: number; rateKg: number; ply: string | null }>;
  honestNote: string;
}

interface FruitResult {
  fruitType: string;
  fruitLabel: string;
  engineUsed: string;
  fruitCount: number;
  countsByFruit: Record<string, number>;
  totalWeightKg: number;
  estValueInr: number;
  boxes: Array<{ id: number; fruit: string; confidence: number; nx1: number; ny1: number; nx2: number; ny2: number }>;
  maskPreview: string;
  annotatedPreview: string;
}

interface SavedSession {
  id: string;
  title: string;
  activityType: string;
  sourceRepo: string;
  steps: number;
  cadenceSpm: number;
  distanceM: number;
  durationSec: number;
  avgSpeedKmh: number;
  areaSqM: number;
  bigha: number;
  biswa: number;
  routePoints: Array<{ lat: number; lng: number }>;
  notes: string;
  createdAt: string;
}

interface DeviceMotionEventiOS extends DeviceMotionEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

const UP_BIGHA_SQM = 2529.285264;
const toRad = (d: number) => (d * Math.PI) / 180;
function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371000.0;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(Math.min(1, s)));
}

export const AnumaanPortalPage: React.FC = () => {
  const { t, lang } = useApp();
  const [tab, setTab] = useState<PortalTab>('fruitnerf');
  const [portalStatus, setPortalStatus] = useState<Record<string, { present: boolean; templates?: number; savedSessions?: number }> | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // ---------- 1. FruitNeRF Hybrid 11-Fruit state ----------
  const [fnStatus, setFnStatus] = useState<FruitStatus | null>(null);
  const [fruitType, setFruitType] = useState('auto');
  const [fnSens, setFnSens] = useState(0.55);
  const [fnLoading, setFnLoading] = useState(false);
  const [fnResult, setFnResult] = useState<FruitResult | null>(null);

  // ---------- 2. OpenWorkoutTracker PeakFinder Telemetry state ----------
  const [activityType, setActivityType] = useState('Boundary Survey');
  const [heightCm, setHeightCm] = useState(170);
  const [tracking, setTracking] = useState(false);
  const [steps, setSteps] = useState(0);
  const [peakCadence, setPeakCadence] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [route, setRoute] = useState<Array<{ lat: number; lng: number }>>([]);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [saveTitle, setSaveTitle] = useState('');
  const [saveNotes, setSaveNotes] = useState('');
  const [sessions, setSessions] = useState<SavedSession[]>([]);

  // ---------- 3. Farmer-Call-Center-master (Krashak.AI) state ----------
  const [fccLogs, setFccLogs] = useState<FccLogItem[]>([]);
  const [fccChannel, setFccChannel] = useState('Voice Call');
  const [fccTopic, setFccTopic] = useState('Wheat');
  const [fccPhone, setFccPhone] = useState('');
  const [fccMsg, setFccMsg] = useState('');
  const [fccListening, setFccListening] = useState(false);

  const watchRef = useRef<number | null>(null);
  const motionRef = useRef<((e: DeviceMotionEvent) => void) | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const gravRef = useRef(9.81);
  const winRef = useRef<number[]>([]);
  const lastPeakRef = useRef(0);
  const aboveRef = useRef(false);
  const startMsRef = useRef<number | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const loadAllMeta = () => {
    fetch(`${API}/status`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.integrations) setPortalStatus(d.integrations); }).catch(() => {});
    fetch(`${API}/fruitnerf/status`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setFnStatus(d); }).catch(() => {});
    fetch(`${API}/sessions`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.sessions) setSessions(d.sessions); }).catch(() => {});
    fetch(`${API}/fcc/logs`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.logs) setFccLogs(d.logs); }).catch(() => {});
  };

  const submitFccLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fccMsg.trim()) return;
    const res = await fetch(`${API}/fcc/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: fccChannel, language: 'hi', farmerPhone: fccPhone, topic: fccTopic, message: fccMsg.trim() }),
    });
    if (res.ok) {
      setFccMsg('');
      loadAllMeta();
      notify('Farmer Call Center query logged & auto-replied!');
    }
  };

  const startFccVoice = () => {
    const SR = (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SR) { notify('Voice mic requires Chrome/Edge or Android WebView.'); return; }
    const rec = new SR() as { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onerror: () => void; onend: () => void; start: () => void };
    rec.lang = 'hi-IN';
    setFccListening(true);
    rec.onresult = (ev) => { const txt = ev.results?.[0]?.[0]?.transcript || ''; if (txt) setFccMsg(txt); };
    rec.onerror = () => setFccListening(false);
    rec.onend = () => setFccListening(false);
    rec.start();
  };

  const deleteFccLog = async (id: string) => {
    await fetch(`${API}/fcc/logs/${id}`, { method: 'DELETE' });
    setFccLogs((prev) => prev.filter((l) => l.id !== id));
  };

  useEffect(() => {
    loadAllMeta();
    return () => {
      if (watchRef.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchRef.current);
      if (motionRef.current) window.removeEventListener('devicemotion', motionRef.current);
      if (wakeLockRef.current) wakeLockRef.current.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!tracking) return;
    const id = window.setInterval(() => {
      if (startMsRef.current) {
        setElapsedSec(Math.max(0, Math.round((Date.now() - startMsRef.current) / 1000)));
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [tracking]);

  const strideM = (heightCm * 0.415) / 100;
  const stepDistM = steps * strideM;
  const gpsDistM = useMemo(() => route.reduce((a, p, i) => (i === 0 ? 0 : a + haversineM(route[i - 1], p)), 0), [route]);
  const distM = stepDistM > 0 && gpsDistM > 0 ? stepDistM * 0.55 + gpsDistM * 0.45 : Math.max(stepDistM, gpsDistM);
  const avgSpeedKmh = elapsedSec > 1 ? Number((((distM / 1000) / (elapsedSec / 3600))).toFixed(1)) : 0;
  const estAreaSqM = distM >= 4 ? (distM / 4) ** 2 : 0;
  const bighaDec = estAreaSqM / UP_BIGHA_SQM;
  const wholeBigha = Math.floor(bighaDec);
  const biswaVal = Number(((bighaDec - wholeBigha) * 20).toFixed(1));
  const curCadence = elapsedSec > 3 ? Math.round((steps / elapsedSec) * 60) : 0;

  useEffect(() => {
    if (curCadence > peakCadence) setPeakCadence(curCadence);
  }, [curCadence, peakCadence]);

  const runFruitCount = async (file: File) => {
    setFnLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('fruitType', fruitType);
      fd.append('sensitivity', String(fnSens));
      const res = await fetch(`${API}/fruitnerf/count`, { method: 'POST', body: fd });
      if (res.ok) setFnResult(await res.json());
    } finally {
      setFnLoading(false);
    }
  };

  const startTrackingSession = async () => {
    setSteps(0);
    setPeakCadence(0);
    setElapsedSec(0);
    setRoute([]);
    startMsRef.current = Date.now();
    gravRef.current = 9.81;
    winRef.current = [];
    aboveRef.current = false;
    setTracking(true);

    if ('DeviceMotionEvent' in window) {
      const dme = DeviceMotionEvent as unknown as DeviceMotionEventiOS;
      if (typeof dme.requestPermission === 'function') {
        try { await dme.requestPermission(); } catch {}
      }
      const handler = (ev: DeviceMotionEvent) => {
        const ag = ev.accelerationIncludingGravity;
        if (!ag) return;
        const mag = Math.sqrt((ag.x || 0) ** 2 + (ag.y || 0) ** 2 + (ag.z || 0) ** 2);
        gravRef.current = gravRef.current * 0.85 + mag * 0.15;
        const dyn = Math.abs(mag - gravRef.current);
        const w = winRef.current;
        w.push(dyn);
        if (w.length > 5) w.shift();
        const sm = w.reduce((a, b) => a + b, 0) / w.length;
        const now = Date.now();
        if (sm > 1.15 && !aboveRef.current) {
          aboveRef.current = true;
          if (now - lastPeakRef.current >= 320) {
            lastPeakRef.current = now;
            setSteps((s) => s + 1);
          }
        } else if (sm < 0.65) {
          aboveRef.current = false;
        }
      };
      motionRef.current = handler;
      window.addEventListener('devicemotion', handler);
    }

    try {
      const wl = (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      if (wl) {
        wakeLockRef.current = await wl.request('screen');
      }
    } catch {}

    if (navigator.geolocation) {
      watchRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const acc = Number(pos.coords.accuracy.toFixed(1));
          if (acc > 35) return;
          const pt = { lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) };
          setRoute((prev) => (prev.length === 0 || haversineM(prev[prev.length - 1], pt) >= 1.5 ? [...prev, pt] : prev));
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
      );
    }
  };

  const stopTrackingSession = () => {
    if (watchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    if (motionRef.current) {
      window.removeEventListener('devicemotion', motionRef.current);
      motionRef.current = null;
    }
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
    setTracking(false);
    setSaveTitle(`${activityType} (${new Date().toLocaleDateString('en-IN')})`);
    setShowSaveDialog(true);
  };

  const saveFruitYoloLabels = async () => {
    if (!fnResult || fnResult.boxes.length === 0) return;
    const classes = Object.keys(fnStatus?.supportedFruits || {}).filter((k) => k !== 'auto');
    const lines = fnResult.boxes
      .map((b) => {
        const cid = Math.max(0, classes.indexOf(b.fruit));
        const cx = (b.nx1 + b.nx2) / 2;
        const cy = (b.ny1 + b.ny2) / 2;
        return `${cid} ${cx.toFixed(4)} ${cy.toFixed(4)} ${(b.nx2 - b.nx1).toFixed(4)} ${(b.ny2 - b.ny1).toFixed(4)}`;
      })
      .join('\n');
    const r = await fetch(`${API}/fruitnerf/save-labels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ labelName: `fruit_${Date.now()}`, yoloLines: lines, verifiedCount: fnResult.boxes.length }),
    });
    if (r.ok) {
      const d = await r.json();
      notify(`Saved YOLO labels → ${d.file} (total: ${d.datasetTotalFiles})`);
    }
  };

  const confirmSaveSession = async () => {
    if (!saveTitle.trim()) return;
    const res = await fetch(`${API}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: saveTitle.trim(),
        activityType,
        sourceRepo: 'OpenWorkoutTracker',
        steps,
        cadenceSpm: peakCadence || curCadence,
        distanceM: Number(distM.toFixed(2)),
        durationSec: elapsedSec,
        avgSpeedKmh,
        areaSqM: Number(estAreaSqM.toFixed(2)),
        bigha: Number(bighaDec.toFixed(3)),
        biswa: biswaVal,
        routePoints: route,
        notes: saveNotes,
      }),
    });
    if (res.ok) {
      setShowSaveDialog(false);
      setSaveNotes('');
      loadAllMeta();
      notify(`Saved session "${saveTitle}" to SQLite!`);
    }
  };

  const deleteSession = async (id: string) => {
    await fetch(`${API}/sessions/${id}`, { method: 'DELETE' });
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="ANUMAAN (अनुमान) · 4 Integrated AI & Voice Projects"
        title={t('Anumaan — Orchard AI, Steps, Call Center & Voice Hub', 'अनुमान — फल AI, स्टेप्स, कॉल सेंटर व वॉइस असिस्टेंट')}
        subtitle="Integrated AS-IS inside backend/integrations/: FruitNeRF-main, OpenWorkoutTracker-master, Farmer-Call-Center-master (Krashak.AI), and Farming-Voice-Assistant-main (SIH 2025)."
        actions={<StatusBadge variant="good">4 Modules Active</StatusBadge>}
      />

      {toast && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-bold text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {toast}
        </div>
      )}

      {/* Integration Status Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="1. FruitNeRF-main" value={fnStatus?.repoPresent ? `${fnStatus.templates.filter((x) => x.present).length} .ply` : 'Ready'} hint="3D Orchard Fruit Counter" icon={<Apple className="h-4 w-4" />} tone="green" />
        <StatCard label="2. OpenWorkoutTracker" value={portalStatus?.OpenWorkoutTracker?.present ? `${sessions.length} saved` : 'Ready'} hint="PeakFinder Step Computer" icon={<Activity className="h-4 w-4" />} tone="sky" />
        <StatCard label="3. Farmer-Call-Center" value={`${fccLogs.length} calls`} hint="Krashak.AI Call/SMS Desk" icon={<PhoneCall className="h-4 w-4" />} tone="amber" />
        <StatCard label="4. Farming-Voice-AI" value="SIH 2025" hint="Embedded Native UI As-Is" icon={<Mic className="h-4 w-4" />} tone="default" />
      </div>

      {/* 4-Tab Switcher */}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 border border-[#DCE4DC]">
        {[
          { id: 'fruitnerf', label: '1. FruitNeRF (Fruit AI)', icon: Apple },
          { id: 'workout', label: '2. OpenWorkoutTracker', icon: Activity },
          { id: 'fcc', label: '3. Farmer Call Center (Krashak.AI)', icon: PhoneCall },
          { id: 'voice_sih', label: '4. Farming Voice Assistant', icon: Mic },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as PortalTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors cursor-pointer ${tab === item.id ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'}`}
            >
              <Icon className="h-3.5 w-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {/* ──────────────── TAB 1: FRUITNERF ──────────────── */}
      {tab === 'fruitnerf' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="FruitNeRF Orchard Fruit Counter (Watershed Segmentation)" subtitle="Upload tree/crate photo of Apple, Mango, Lemon, Peach, Pear, Orange, Tomato or Plum" className="lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2.5 mb-4 text-xs">
              <select value={fruitType} onChange={(e) => setFruitType(e.target.value)} className="rounded-xl border border-[#DCE4DC] bg-white px-3 py-2 font-bold">
                {fnStatus && Object.entries(fnStatus.supportedFruits).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] px-4 py-2 font-extrabold text-white shadow">
                <Upload className="h-4 w-4" /> {fnLoading ? 'Counting…' : 'Camera / Upload Orchard Photo'}
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) runFruitCount(f); }} />
              </label>
              <div className="flex items-center gap-2 ml-auto">
                <span className="font-bold">Sensitivity {Math.round(fnSens * 100)}%</span>
                <input type="range" min="0.2" max="0.9" step="0.05" value={fnSens} onChange={(e) => setFnSens(Number(e.target.value))} className="w-24 accent-[#059669]" />
              </div>
            </div>

            {fnResult ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3"><div className="text-[10px] font-bold text-[#065F46]">Counted Fruits</div><div className="text-2xl font-black text-[#0A2F1F]">{fnResult.fruitCount}</div></div>
                  <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-3"><div className="text-[10px] font-bold text-[#075985]">Est. Weight</div><div className="text-2xl font-black text-[#0A2F1F]">{fnResult.totalWeightKg} kg</div></div>
                  <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3"><div className="text-[10px] font-bold text-[#92400E]">Est. Value</div><div className="text-2xl font-black text-[#B45309]">{formatInr(fnResult.estValueInr)}</div></div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(fnResult.countsByFruit || {}).map(([name, cnt]) => (
                      <StatusBadge key={name} variant="good">{name.toUpperCase()}: {cnt}</StatusBadge>
                    ))}
                    <StatusBadge variant="info">{fnResult.engineUsed}</StatusBadge>
                  </div>
                  <button onClick={saveFruitYoloLabels} className="inline-flex items-center gap-1 rounded-lg bg-[#D97706] text-white px-2.5 py-1 font-bold cursor-pointer">
                    <Save className="h-3 w-3" /> Save YOLO Labels
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <img src={fnResult.maskPreview} alt="Fruit segmentation mask" className="w-full rounded-xl border border-[#DCE4DC] max-h-[300px] object-cover" />
                  <img src={fnResult.annotatedPreview} alt="Counted fruits" className="w-full rounded-xl border border-[#059669] max-h-[300px] object-cover" />
                </div>
              </div>
            ) : (
              <div className="h-[220px] rounded-xl border-2 border-dashed border-[#DCE4DC] bg-[#F4F7F4] flex flex-col items-center justify-center text-xs text-[#5B6D62] px-4 text-center">
                <Apple className="h-8 w-8 text-[#059669] mb-2" />
                Upload a photo of apples, mangoes, lemons, tomatoes, oranges, peaches or pears to count &amp; estimate orchard yield value!
              </div>
            )}
          </SectionCard>

          <SectionCard title="FruitNeRF-main Real Assets & Benchmarks" subtitle="Exact files loaded from backend/integrations/FruitNeRF-main" className="lg:col-span-4">
            <div className="space-y-3 text-xs">
              <div>
                <div className="font-extrabold text-[#0A2F1F] mb-1">3D `.ply` Fruit Templates</div>
                <div className="space-y-1">
                  {fnStatus?.templates.map((tp) => (
                    <div key={tp.name} className="rounded-lg bg-[#F4F7F4] border border-[#DCE4DC] px-2.5 py-1.5 flex items-center justify-between font-mono text-[11px]">
                      <span>{tp.name}</span>
                      <span className={tp.present ? 'text-[#059669] font-bold' : 'text-red-500'}>{tp.present ? `${(tp.sizeBytes / 1024).toFixed(1)} KB` : 'Missing'}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="font-extrabold text-[#0A2F1F] mb-1">config_real.py Clustering Benchmarks</div>
                {fnStatus?.realBenchmarks.map((b) => (
                  <div key={b.id} className="rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] p-2 mb-1.5 text-[11px]">
                    <strong>{b.id}</strong> (GT: {b.gtCount} apples) · eps={b.eps}, merge={b.clusterMergeDist}, min_samples={b.minSamples}
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-[#5B6D62] leading-relaxed">{fnStatus?.honestNote}</p>
            </div>
          </SectionCard>
        </div>
      )}

      {/* ──────────────── TAB 2: OPENWORKOUTTRACKER (PEAKFINDER TELEMETRY) ──────────────── */}
      {tab === 'workout' && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-[#072116] text-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#FDE68A]">OpenWorkoutTracker · Privacy-First Local Field Computer</div>
                <h3 className="text-lg font-extrabold">High-Contrast Sunlight Telemetry (PeakFinder DSP)</h3>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <select value={activityType} onChange={(e) => setActivityType(e.target.value)} className="rounded-xl bg-white/15 border border-white/25 px-3 py-2 font-bold text-white">
                  {['Boundary Survey', 'Field Walk', 'Spraying Pass', 'Irrigation Check', 'Tractor Run'].map((a) => <option key={a} className="text-black">{a}</option>)}
                </select>
                {!tracking ? (
                  <button onClick={startTrackingSession} className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] px-4 py-2 font-extrabold cursor-pointer"><Play className="h-4 w-4" /> Start</button>
                ) : (
                  <button onClick={stopTrackingSession} className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] px-4 py-2 font-extrabold cursor-pointer"><Pause className="h-4 w-4" /> Stop &amp; Save</button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center tabular-nums">
              <div className="rounded-2xl bg-white/10 p-3.5"><div className="text-[10px] text-[#A7F3D0] font-bold">STEPS</div><div className="text-2xl sm:text-3xl font-black text-[#FDE68A]">{steps}</div></div>
              <div className="rounded-2xl bg-white/10 p-3.5"><div className="text-[10px] text-[#A7F3D0] font-bold">PEAK CADENCE</div><div className="text-2xl sm:text-3xl font-black">{peakCadence} <span className="text-xs">spm</span></div></div>
              <div className="rounded-2xl bg-white/10 p-3.5"><div className="text-[10px] text-[#A7F3D0] font-bold">DISTANCE</div><div className="text-2xl sm:text-3xl font-black">{distM.toFixed(1)} <span className="text-xs">m</span></div></div>
              <div className="rounded-2xl bg-white/10 p-3.5"><div className="text-[10px] text-[#A7F3D0] font-bold">SPEED</div><div className="text-2xl sm:text-3xl font-black">{avgSpeedKmh} <span className="text-xs">km/h</span></div></div>
              <div className="rounded-2xl bg-white/10 p-3.5"><div className="text-[10px] text-[#A7F3D0] font-bold">BIGHA / BISWA</div><div className="text-xl sm:text-2xl font-black text-[#34D399]">{wholeBigha}B {biswaVal}V</div></div>
              <div className="rounded-2xl bg-white/10 p-3.5"><div className="text-[10px] text-[#A7F3D0] font-bold">DURATION</div><div className="text-2xl sm:text-3xl font-black">{elapsedSec}s</div></div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#A7F3D0]">Walker Height (cm):</span>
              <input type="number" min={120} max={220} value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value) || 170)} className="w-20 rounded-lg bg-white/15 px-2.5 py-1 font-bold text-white" />
              <button onClick={() => setSteps((s) => s + 1)} className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1 font-bold cursor-pointer">+1 Step Test</button>
              <button onClick={() => setSteps((s) => s + 10)} className="rounded-lg bg-[#D97706] hover:bg-[#B45309] px-3 py-1 font-bold cursor-pointer">+10 Steps Test</button>
              <button onClick={() => { setSteps(0); setElapsedSec(0); setPeakCadence(0); setRoute([]); }} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1 font-bold cursor-pointer"><RotateCcw className="h-3.5 w-3.5" /> Reset</button>
            </div>
          </div>

          {sessions.length > 0 && (
            <SectionCard title={`Saved Activity Logs (${sessions.length})`} subtitle="Stored locally in SQLite (anumaan_sessions)">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {sessions.map((s) => (
                  <div key={s.id} className="rounded-xl border border-[#DCE4DC] bg-[#F8FAF8] p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-[#0A2F1F]">{s.title}</strong>
                      <button onClick={() => deleteSession(s.id)} className="text-red-500 hover:bg-red-50 p-1 rounded cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <StatusBadge variant="good">{s.steps} steps</StatusBadge>
                      <StatusBadge variant="warn">{s.distanceM} m</StatusBadge>
                      <StatusBadge variant="neutral">{s.bigha.toFixed(2)} Bigha ({s.biswa} V)</StatusBadge>
                    </div>
                    <div className="text-[10px] text-[#5B6D62] flex items-center gap-1"><MapPin className="h-3 w-3" /> {s.activityType} · {s.durationSec}s · {new Date(s.createdAt).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>
      )}

      {/* ──────────────── TAB 3: FARMER CALL CENTER (KRASHAK.AI) ──────────────── */}
      {tab === 'fcc' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard
            title="Farmer-Call-Center (Krashak.AI) — Integrated As-Is"
            subtitle="Source preserved untouched at backend/integrations/Farmer-Call-Center-master · Call, Voice & SMS Advisory Hub"
            className="lg:col-span-7"
          >
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4 text-[11px] font-bold">
              <Link to="/crop-planner" className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-2.5 text-center text-[#065F46] hover:bg-[#D1FAE5]">Crop Rec.</Link>
              <Link to="/crop-doctor" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-2.5 text-center text-[#991B1B] hover:bg-[#FEE2E2]">Disease AI</Link>
              <Link to="/seeds-fertilizer" className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-2.5 text-center text-[#92400E] hover:bg-[#FEF3C7]">Fertilizer</Link>
              <Link to="/weather" className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-2.5 text-center text-[#075985] hover:bg-[#E0F2FE]">Weather</Link>
              <Link to="/assistant" className="rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] p-2.5 text-center text-[#312E81] hover:bg-[#E0E7FF]">AI Voice</Link>
            </div>
            <form onSubmit={submitFccLog} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select value={fccChannel} onChange={(e) => setFccChannel(e.target.value)} className="rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold">
                  <option>Voice Call</option>
                  <option>SMS Query</option>
                  <option>Web Ticket</option>
                </select>
                <input value={fccTopic} onChange={(e) => setFccTopic(e.target.value)} placeholder="Crop / Topic (e.g. Wheat)" className="rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-semibold" />
                <input value={fccPhone} onChange={(e) => setFccPhone(e.target.value)} placeholder="Phone (optional)" className="rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={startFccVoice} className={`rounded-xl px-3 py-2 text-white font-bold cursor-pointer ${fccListening ? 'bg-red-600 animate-pulse' : 'bg-[#D97706]'}`}>
                  <Mic className="h-4 w-4" />
                </button>
                <input value={fccMsg} onChange={(e) => setFccMsg(e.target.value)} placeholder="Speak or type farmer problem (Hindi/English)..." className="flex-1 min-w-0 rounded-xl border border-[#DCE4DC] bg-white px-3 py-2" />
                <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-[#0A2F1F] text-white px-4 py-2 font-extrabold cursor-pointer">
                  <Send className="h-3.5 w-3.5" /> Log
                </button>
              </div>
              <div className="pt-1 text-[11px] text-[#5B6D62]">
                Toll-Free Official Helpline: <a href="tel:18001801551" className="font-bold text-[#059669] hover:underline">1800-180-1551 (Kisan Call Centre)</a>
              </div>
            </form>
          </SectionCard>
          <SectionCard title={`Call / SMS History (${fccLogs.length})`} subtitle="Saved in SQLite (fcc_call_logs)" className="lg:col-span-5">
            {fccLogs.length === 0 ? (
              <p className="text-xs text-[#5B6D62] py-8 text-center">No call/SMS queries logged yet.</p>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1 text-xs">
                {fccLogs.map((l) => (
                  <div key={l.id} className="rounded-xl border border-[#DCE4DC] bg-[#F8FAF8] p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge variant="info">{l.channel} · {l.topic}</StatusBadge>
                      <button onClick={() => deleteFccLog(l.id)} className="text-red-500 hover:bg-red-50 p-1 rounded cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="font-bold text-[#0A2F1F]">{l.message}</div>
                    <div className="text-[11px] text-[#46574E]">{l.reply}</div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* ──────────────── TAB 4: FARMING VOICE ASSISTANT (SIH 2025 — EMBEDDED AS-IS) ──────────────── */}
      {tab === 'voice_sih' && (
        <SectionCard
          title="Farming-Voice-Assistant-main (SIH 2025) — Live Voice Hub"
          subtitle="Original source kept untouched in backend/integrations/Farming-Voice-Assistant-main · Embed wired to Annadata Gemini AI + Smart Offline AI (never fails with 'Failed to fetch')"
          right={
            <Link to="/assistant" className="rounded-xl bg-[#059669] text-white px-3 py-1.5 text-xs font-bold">
              Open Annadata Gemini Voice →
            </Link>
          }
        >
          <iframe
            src={`/integrations/farming-voice-assistant.html?api=${encodeURIComponent(API_BASE_URL)}&lang=${encodeURIComponent(lang)}`}
            title="Farming Voice Assistant (SIH 2025)"
            className="w-full h-[540px] rounded-2xl border border-[#DCE4DC] bg-white"
            allow="microphone"
          />
        </SectionCard>
      )}

      {/* Save / Discard Activity Modal */}
      {showSaveDialog && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setShowSaveDialog(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3 shadow-2xl text-xs" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-extrabold text-[#0A2F1F]">Session Summary — Save or Discard?</h3>
            <div className="grid grid-cols-3 gap-2 text-center bg-[#F4F7F4] rounded-xl p-3 tabular-nums">
              <div><div className="text-[#5B6D62]">Steps</div><strong className="text-base text-[#0A2F1F]">{steps}</strong></div>
              <div><div className="text-[#5B6D62]">Distance</div><strong className="text-base text-[#059669]">{distM.toFixed(1)} m</strong></div>
              <div><div className="text-[#5B6D62]">Bigha/Visha</div><strong className="text-base text-[#0284C7]">{wholeBigha}B {biswaVal}V</strong></div>
            </div>
            <div>
              <label className="font-bold">Session Title *</label>
              <input value={saveTitle} onChange={(e) => setSaveTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2 font-semibold" />
            </div>
            <div>
              <label className="font-bold">Notes (Optional)</label>
              <input value={saveNotes} onChange={(e) => setSaveNotes(e.target.value)} placeholder="e.g. North plot medh check" className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2" />
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => setShowSaveDialog(false)} className="flex-1 rounded-xl border border-red-200 text-red-700 py-2.5 font-bold hover:bg-red-50 cursor-pointer">Discard</button>
              <button onClick={confirmSaveSession} className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#059669] hover:bg-[#047857] text-white py-2.5 font-extrabold cursor-pointer">
                <Save className="h-4 w-4" /> Save Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
