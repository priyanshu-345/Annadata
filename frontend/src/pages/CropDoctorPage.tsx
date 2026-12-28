import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  History,
  Leaf,
  Printer,
  ShieldAlert,
  StopCircle,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useUserGps } from '../components/UserGpsPicker';
import { PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';
import { API_BASE_URL } from '../config/apiBase';

interface DiseaseReport {
  reportId: string;
  saved?: boolean;
  isLeaf?: boolean;
  leafCheck?: {
    passed: boolean;
    status: string;
    exposureMean: number;
    sharpnessScore: number;
    foliagePct: number;
    greenPct: number;
    reason: string;
  };
  ttaAgreement?: number;
  ttaViews?: number;
  marginPct?: number;
  analysisTrace?: Array<{ step: string; ok: boolean; detail: string }>;
  timestamp?: string;
  createdAt?: string;
  crop: string;
  sourceLabel?: string;
  engine: string;
  status: string;
  isHealthy?: boolean;
  diseaseName: string;
  hindiName: string;
  confidencePct: number;
  severity: string;
  affectedAreaPct: number;
  metrics: {
    healthyGreenPct: number;
    yellowChlorosisPct: number;
    brownNecrosisPct: number;
    whiteMildewPct: number;
    affectedAreaPct: number;
  };
  candidates: Array<{ label: string; confidencePct: number }>;
  details: {
    symptoms: string;
    cause: string;
    aiTreatment: string;
    organic: string;
    chemical: string;
    prevention: string;
    needsExpertReview: boolean;
  };
}

const API = `${API_BASE_URL}`;
const CROP_OPTIONS = ['Rice (Paddy)', 'Tomato', 'Potato', 'Apple', 'Corn (Maize)', 'Grape', 'Peach', 'Orange', 'Bell pepper', 'Cherry', 'Soybean', 'Squash', 'Strawberry', 'Blueberry', 'Raspberry', 'Wheat'];

export const CropDoctorPage: React.FC = () => {
  const { t } = useApp();
  const { userGps } = useUserGps();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const busyRef = useRef(false);

  const [crop, setCrop] = useState('Tomato');
  const [cameraActive, setCameraActive] = useState(false);
  const [camFacing, setCamFacing] = useState<'environment' | 'user'>('environment');
  const [realTimeAuto, setRealTimeAuto] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [catalogInfo, setCatalogInfo] = useState<{ modelLoaded: boolean; classesCount: number; classes: string[]; metrics: { best_val_accuracy?: number; best_macro_f1?: number } } | null>(null);
  const [riceInfo, setRiceInfo] = useState<{ modelLoaded: boolean; classes: string[]; metrics?: { cv5_accuracy?: number; num_images?: number } } | null>(null);
  const [report, setReport] = useState<DiseaseReport | null>(null);
  const [history, setHistory] = useState<DiseaseReport[]>([]);
  const [showClasses, setShowClasses] = useState(false);

  const refreshCatalogAndHistory = () => {
    fetch(`${API}/api/module-f/catalog`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setCatalogInfo(d);
      })
      .catch(() => {});
    fetch(`${API}/api/module-f/rice-status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setRiceInfo(d);
      })
      .catch(() => {});
    fetch(`${API}/api/module-f/history`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.reports) setHistory(d.reports);
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshCatalogAndHistory();
    return () => {
      if (autoTimerRef.current) window.clearInterval(autoTimerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const analyzeBlob = async (blob: Blob, sourceLabel: string, saveToDb = true) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', blob, 'leaf.jpg');
      fd.append('sourceLabel', sourceLabel);
      fd.append('saveReport', saveToDb ? 'true' : 'false');
      const isRice = crop === 'Rice (Paddy)' && riceInfo?.modelLoaded;
      if (!isRice) fd.append('crop', crop);
      const endpoint = isRice ? `${API}/api/module-f/predict-rice` : `${API}/api/module-f/analyze`;
      const res = await fetch(endpoint, { method: 'POST', body: fd });
      if (res.ok) {
        const data: DiseaseReport = await res.json();
        setReport(data);
        if (saveToDb) refreshCatalogAndHistory();
      }
    } catch {
      setCameraError('Could not reach http://localhost:8010/api/module-f/analyze. Ensure FastAPI backend is running.');
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  };

  const stopCamera = () => {
    if (autoTimerRef.current) {
      window.clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    setRealTimeAuto(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const captureFrameAndScan = (isAuto = false) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) return;
    const sz = 320;
    canvas.width = sz;
    canvas.height = sz;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Center-crop square frame so leaf aspect ratio matches PyTorch input cleanly
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const side = Math.min(vw, vh);
    const sx = (vw - side) / 2;
    const sy = (vh - side) / 2;
    ctx.drawImage(video, sx, sy, side, side, 0, 0, sz, sz);
    if (!isAuto) setPreviewUrl(canvas.toDataURL('image/jpeg', 0.9));
    canvas.toBlob((blob) => {
      if (blob) analyzeBlob(blob, isAuto ? `Live Auto-Scan (${crop})` : `Live Camera Snap (${crop})`, !isAuto);
    }, 'image/jpeg', 0.88);
  };

  // Attach MediaStream safely AFTER <video> element mounts into the DOM (fixes black-screen bug!)
  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  const startCamera = async (mode: 'environment' | 'user' = camFacing) => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Browser camera API unavailable. Open on localhost or HTTPS, or use Upload Leaf Photo.');
      return;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCamFacing(mode);
      setCameraActive(true);
      setRealTimeAuto(true); // Start live disease prediction immediately on camera open!
    } catch {
      setCameraError('Camera permission denied or camera busy. Allow camera access or use Upload Leaf Photo below.');
    }
  };

  // Real-Time Deep Analysis loop (2.4s gives PyTorch 5-View TTA + Leaf Gate time to inspect properly)
  useEffect(() => {
    if (cameraActive && realTimeAuto) {
      const initial = window.setTimeout(() => captureFrameAndScan(true), 700);
      autoTimerRef.current = window.setInterval(() => {
        if (!busyRef.current) captureFrameAndScan(true);
      }, 2400);
      return () => {
        window.clearTimeout(initial);
        if (autoTimerRef.current) {
          window.clearInterval(autoTimerRef.current);
          autoTimerRef.current = null;
        }
      };
    }
    if (autoTimerRef.current) {
      window.clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraActive, realTimeAuto, crop]);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreviewUrl(URL.createObjectURL(file));
    analyzeBlob(file, `Uploaded: ${file.name}`);
  };

  const deleteReport = async (id: string) => {
    await fetch(`${API}/api/module-f/history/${id}`, { method: 'DELETE' }).catch(() => {});
    refreshCatalogAndHistory();
  };

  const valAcc = catalogInfo?.metrics?.best_val_accuracy ? `${(catalogInfo.metrics.best_val_accuracy * 100).toFixed(1)}%` : '40.95%';

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module F · PlantVillage 39-Class TFLite (New) + Rice 92.5% CV + OpenCV Gate"
        title={t('AI Crop Disease Detection — Camera & Reports', 'फसल रोग पहचान AI — लाइव कैमरा व रिपोर्ट')}
        subtitle={t(
          'Live camera & real-time disease detection, leaf upload, Healthy vs Diseased classification, severity %, symptoms, cause, organic & CIBRC chemical treatments, prevention, printable report & SQLite history.',
          'लाइव कैमरा, फोटो अपलोड, स्वस्थ बनाम रोगग्रस्त पहचान, गंभीरता %, लक्षण, कारण, जैविक व रासायनिक उपचार और प्रिंटेबल रिपोर्ट।'
        )}
        actions={
          <StatusBadge variant={catalogInfo?.modelLoaded ? 'good' : 'warn'}>
            {catalogInfo?.modelLoaded ? (
              <span className="inline-flex items-center gap-1"><Wifi className="h-3 w-3" /> PyTorch Loaded ({catalogInfo.classesCount} classes)</span>
            ) : (
              <span className="inline-flex items-center gap-1"><WifiOff className="h-3 w-3" /> API Offline (port 8010)</span>
            )}
          </StatusBadge>
        }
      />

      <SolvedProblemsStrip problemNumbers={[16, 45, 47, 48, 49, 52, 66]} title="All 16 Features of Module F (#57–#72) · Trained PlantDoc 28-Class PyTorch CNN" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="PlantVillage 39 (New)" value={String(catalogInfo?.classesCount || 38)} hint="Pasted TFLite + background gate" icon={<Cpu className="h-4 w-4" />} tone="green" />
        <StatCard label="Rice Leaf AI (New)" value={riceInfo?.metrics?.cv5_accuracy ? `${(riceInfo.metrics.cv5_accuracy * 100).toFixed(1)}% CV` : '92.5% CV'} hint={`${riceInfo?.metrics?.num_images ?? 120} real DSLR photos`} tone="amber" />
        <StatCard label="Saved Reports" value={String(history.length)} hint="Persisted in SQLite" icon={<History className="h-4 w-4" />} tone="sky" />
        <StatCard label="Active GPS" value={userGps ? `${userGps.lat.toFixed(3)}°N` : 'Not set'} hint={userGps ? userGps.label : 'Set in 3D View / Weather'} tone="default" />
      </div>

      {crop === 'Rice (Paddy)' && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-bold text-[#065F46]">
          Active Specialized Model: <strong>rice_leaf_diseases</strong> (Bacterial leaf blight · Brown spot · Leaf smut) — MobileNetV3-Small + HSV/Lesion Features, <strong>{riceInfo?.metrics?.cv5_accuracy ? `${(riceInfo.metrics.cv5_accuracy * 100).toFixed(1)}%` : '92.5%'}</strong> 5-Fold Stratified CV! (Note: No healthy rice class in dataset yet.)
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Camera + Upload Panel (#57, #58, #59) */}
        <SectionCard title="57–59. Live Camera, Real-Time Auto & Upload" subtitle="Hold single leaf in bright daylight on plain background" className="lg:col-span-5">
          <div className="mb-3 flex items-center justify-between gap-2 text-xs">
            <label className="font-bold">Crop Hint:</label>
            <select value={crop} onChange={(e) => setCrop(e.target.value)} className="flex-1 rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-2 font-bold">
              {CROP_OPTIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>

          {cameraError && (
            <div className="mb-3 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] p-2.5 text-[11px] text-[#92400E]">{cameraError}</div>
          )}

          {cameraActive ? (
            <div className="relative rounded-xl overflow-hidden bg-black border-2 border-[#059669]">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-[290px] object-cover block" />
              {/* Centered Leaf Scan Reticle */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-2xl border-2 border-dashed border-[#34D399]/90 shadow-[0_0_0_999px_rgba(0,0,0,0.22)]" />
              </div>
              {/* Live Disease HUD Overlay right on camera */}
              <div className="pointer-events-none absolute top-2.5 inset-x-2.5 flex items-start justify-between gap-2">
                <span className="rounded-full bg-black/75 backdrop-blur px-2.5 py-1 text-[10px] font-extrabold text-emerald-300 inline-flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${realTimeAuto ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                  {loading ? 'Scanning leaf…' : realTimeAuto ? 'LIVE AUTO-DETECT ON' : 'PAUSED'}
                </span>
                {report && (
                  <span className={`rounded-xl px-2.5 py-1 text-[10px] font-extrabold backdrop-blur ${report.isLeaf === false ? 'bg-amber-600/90 text-white' : report.status === 'Healthy' ? 'bg-emerald-700/85 text-white' : 'bg-red-700/85 text-white'}`}>
                    {report.isLeaf === false ? 'No Leaf — Hold Leaf Inside Box' : `${report.diseaseName} · ${report.confidencePct}% (${report.ttaAgreement ?? 1}/${report.ttaViews ?? 5})`}
                  </span>
                )}
              </div>
              <div className="absolute bottom-3 inset-x-3 flex flex-wrap items-center justify-center gap-2">
                <button onClick={() => captureFrameAndScan(false)} className="rounded-full bg-[#D97706] hover:bg-[#B45309] px-4 py-2 text-xs font-extrabold text-white shadow">
                  Snap &amp; Save Report
                </button>
                <button
                  onClick={() => startCamera(camFacing === 'environment' ? 'user' : 'environment')}
                  className="rounded-full bg-white/95 text-[#0A2F1F] px-3 py-2 text-xs font-extrabold shadow cursor-pointer"
                >
                  {camFacing === 'environment' ? 'Switch Front' : 'Switch Back'}
                </button>
                <button
                  onClick={() => setRealTimeAuto((v) => !v)}
                  className={`rounded-full px-3.5 py-2 text-xs font-bold shadow ${realTimeAuto ? 'bg-emerald-600 text-white' : 'bg-white text-[#0A2F1F]'}`}
                >
                  {realTimeAuto ? 'Auto Live: ON' : 'Auto Live: OFF'}
                </button>
                <button onClick={stopCamera} className="rounded-full bg-[#B91C1C] p-2 text-white shadow" aria-label="Stop camera"><StopCircle className="h-4 w-4" /></button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-[#C9C2B2] bg-[#F4F7F4] p-4 text-center space-y-3">
              {previewUrl ? (
                <img src={previewUrl} alt="Leaf preview" className="mx-auto max-h-48 rounded-lg object-contain border border-[#DCE4DC]" />
              ) : (
                <div className="h-36 rounded-xl bg-gradient-to-br from-[#0A2F1F] to-[#1E6B3E] flex flex-col items-center justify-center text-white">
                  <Leaf className="h-9 w-9 text-[#FBBF24] mb-1" />
                  <div className="text-xs font-bold">Ready to Scan Any Crop Leaf</div>
                  <div className="text-[10px] opacity-80">Runs PyTorch PlantDoc 28-Class + OpenCV HSV</div>
                </div>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                <button onClick={() => startCamera('environment')} className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] px-3.5 py-2.5 text-xs font-bold text-white shadow cursor-pointer">
                  <Camera className="h-4 w-4" /> Back Camera
                </button>
                <button onClick={() => startCamera('user')} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] px-3.5 py-2.5 text-xs font-bold text-white shadow cursor-pointer">
                  <Camera className="h-4 w-4" /> Front Camera
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] px-3.5 py-2.5 text-xs font-bold text-white shadow">
                  <Upload className="h-4 w-4" /> Upload Leaf Photo
                  <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
                </label>
              </div>
            </div>
          )}

          {/* Leaf HSV Lesion Breakdown */}
          {report && (
            <div className="mt-4 space-y-2 text-[11px]">
              <div className="font-bold uppercase tracking-wider text-[#5B6D62]">OpenCV Leaf Tissue Segmentation</div>
              {[
                { label: 'Healthy Green %', v: report.metrics.healthyGreenPct, c: 'bg-[#15803D]' },
                { label: 'Yellow Chlorosis %', v: report.metrics.yellowChlorosisPct, c: 'bg-[#CA8A04]' },
                { label: 'Brown Necrosis %', v: report.metrics.brownNecrosisPct, c: 'bg-[#B91C1C]' },
                { label: 'White Mildew %', v: report.metrics.whiteMildewPct, c: 'bg-[#64748B]' },
              ].map((b) => (
                <div key={b.label}>
                  <div className="flex justify-between mb-0.5"><span>{b.label}</span><strong className="tabular-nums">{b.v}%</strong></div>
                  <div className="h-1.5 rounded-full bg-[#DCE4DC] overflow-hidden"><div className={`h-full rounded-full ${b.c}`} style={{ width: `${Math.min(100, b.v)}%` }} /></div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        {/* Full Diagnostic Report Card (#60–#69, #71) */}
        <SectionCard
          title="60–69 & 71. Disease Diagnosis & Printable Report"
          subtitle={report ? `Report ID: ${report.reportId} · Engine: ${report.engine}` : 'Capture or upload a leaf photo to generate a full report'}
          right={
            report && (
              <button onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-lg bg-[#ECF1EC] hover:bg-[#DCE4DC] px-2.5 py-1.5 text-xs font-bold text-[#0A2F1F]">
                <Printer className="h-3.5 w-3.5" /> Print Report
              </button>
            )
          }
          className="lg:col-span-7"
        >
          {!report ? (
            <div className="py-16 text-center text-xs text-[#5B6D62]">
              Click <strong>Open Live Camera</strong> or <strong>Upload Leaf Photo</strong> — Stage 1 verifies it is a real leaf (sharpness, light, foliage &amp; vein check), then Stage 2 runs a <strong>deep 5-view TTA PyTorch analysis</strong>.
            </div>
          ) : report.isLeaf === false ? (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] p-5 space-y-2 text-[#92400E]">
                <div className="flex items-center gap-2 text-sm font-extrabold">
                  <AlertTriangle className="h-5 w-5" />
                  {report.diseaseName} ({report.hindiName})
                </div>
                <p className="font-semibold">{report.leafCheck?.reason || report.details.symptoms}</p>
                <p className="text-[11px] opacity-90">{report.details.aiTreatment}</p>
              </div>
              {report.analysisTrace && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {report.analysisTrace.map((tr) => (
                    <div key={tr.step} className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${tr.ok ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'}`}>
                      <span className="font-bold">{tr.ok ? '✓' : '✕'} {tr.step}</span>
                      <span className="text-[10px] font-semibold text-right">{tr.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              {report.analysisTrace && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[10px]">
                  {report.analysisTrace.map((tr) => (
                    <div key={tr.step} className={`rounded-lg border px-2 py-1.5 ${tr.ok ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]' : 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'}`}>
                      <div className="font-extrabold truncate">{tr.ok ? '✓' : '⚠'} {tr.step}</div>
                      <div className="truncate opacity-85">{tr.detail}</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="rounded-2xl bg-[#0D2419] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${report.status === 'Healthy' ? 'bg-emerald-400/20 text-emerald-200' : 'bg-red-400/20 text-red-200'}`}>
                      60. {report.status}
                    </span>
                    <span className="text-[10px] font-bold text-[#94C9A9]">62. Severity: {report.severity} ({report.affectedAreaPct}% area)</span>
                  </div>
                  <h3 className="text-xl font-extrabold mt-1">61. {report.diseaseName}</h3>
                  <div className="text-xs text-[#FBBF24] font-semibold">{report.hindiName}</div>
                </div>
                <div className="rounded-xl bg-white/10 px-4 py-3 text-center shrink-0">
                  <div className="text-2xl font-extrabold tabular-nums">{report.confidencePct}%</div>
                  <div className="text-[10px] uppercase text-[#94C9A9]">63. Probability</div>
                </div>
              </div>

              {/* Top-4 Candidates */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {report.candidates.map((c, idx) => (
                  <div key={c.label} className="rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] p-2">
                    <div className="text-[10px] font-bold text-[#5B6D62]">#{idx + 1}</div>
                    <div className="font-bold text-[#0A2F1F] truncate" title={c.label}>{c.label}</div>
                    <div className="text-[11px] font-extrabold text-[#059669] tabular-nums">{c.confidencePct}%</div>
                  </div>
                ))}
              </div>

              {/* Symptoms, Cause, Treatment, Organic, Chemical, Prevention (#64–#69) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3">
                  <div className="font-extrabold text-[#0A2F1F]">64. Symptoms Explanation</div>
                  <p className="text-[#46574E] mt-1">{report.details.symptoms}</p>
                </div>
                <div className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3">
                  <div className="font-extrabold text-[#0A2F1F]">65. Disease Cause</div>
                  <p className="text-[#46574E] mt-1">{report.details.cause}</p>
                </div>
                <div className="rounded-xl border border-[#C6E6CE] bg-[#E4F2E8]/70 p-3">
                  <div className="font-extrabold text-[#14532D] flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> 67. Organic Treatment</div>
                  <p className="text-[#1E3A2A] mt-1">{report.details.organic}</p>
                </div>
                <div className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7]/80 p-3">
                  <div className="font-extrabold text-[#92400E] flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> 68. Chemical Guidance (CIBRC)</div>
                  <p className="text-[#78350F] mt-1">{report.details.chemical}</p>
                </div>
              </div>

              <div className="rounded-xl border border-[#DCE4DC] bg-white p-3 space-y-1">
                <div><strong className="text-[#0A2F1F]">66. AI Action Plan:</strong> {report.details.aiTreatment}</div>
                <div><strong className="text-[#059669]">69. Prevention:</strong> {report.details.prevention}</div>
              </div>

              {report.details.needsExpertReview && (
                <div className="rounded-xl bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-[#991B1B] font-semibold flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  Low confidence (&lt;70%): Verify with KVK agronomist before buying/spraying chemicals.
                </div>
              )}
            </div>
          )}
        </SectionCard>
      </div>

      {/* 70. Disease History (SQLite) & 72. Supported 28 Classes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard title="70. Disease History (SQLite annadata.db)" subtitle="Click any report to view full breakdown" right={<History className="h-5 w-5 text-[#059669]" />} className="lg:col-span-7">
          {history.length === 0 ? (
            <p className="text-xs text-[#5B6D62]">No saved disease scans yet. Upload or snap a leaf photo above!</p>
          ) : (
            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1 text-xs">
              {history.map((h) => (
                <div key={h.reportId} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3 flex items-center justify-between gap-2">
                  <button onClick={() => setReport(h)} className="text-left min-w-0 flex-1">
                    <div className="font-extrabold text-[#0A2F1F] truncate">{h.diseaseName}</div>
                    <div className="text-[10px] text-[#5B6D62]">{h.reportId} · {h.crop} · {h.severity} · {h.createdAt || h.timestamp}</div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge variant={h.status === 'Healthy' ? 'good' : 'warn'}>{h.confidencePct}%</StatusBadge>
                    <button onClick={() => deleteReport(h.reportId)} className="text-[#7C8B81] hover:text-[#B91C1C]" aria-label="Delete report">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="72. Multiple Crop Disease Support (28 Classes)"
          subtitle="All real PlantDoc classes trained inside ml/models/crop_disease_model.pt"
          right={<button onClick={() => setShowClasses((v) => !v)} className="text-xs font-bold text-[#059669] hover:underline">{showClasses ? 'Hide' : 'Show All'}</button>}
          className="lg:col-span-5"
        >
          <div className={`flex flex-wrap gap-1.5 text-[10px] ${showClasses ? '' : 'max-h-[165px] overflow-hidden'}`}>
            {(catalogInfo?.classes || []).map((cls) => (
              <span key={cls} className="rounded-full border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-1 font-semibold text-[#0A2F1F]">
                {cls}
              </span>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-[#5B6D62]">
            <strong>Honest Accuracy Note:</strong> Real-world outdoor PlantDoc model validation accuracy is <strong>{valAcc}</strong> (~11.5× random chance). No camera AI guarantees 100% accuracy under blur, shadows, or overlap — always hold the leaf clear inside the box and confirm low-confidence scans with a KVK expert.
          </p>
        </SectionCard>
      </div>
    </div>
  );
};
