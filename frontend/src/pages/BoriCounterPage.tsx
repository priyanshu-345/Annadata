import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Package,
  Plus,
  Radio,
  RotateCcw,
  ScanLine,
  StopCircle,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatInr, PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';
import { API_BASE_URL } from '../config/apiBase';

interface BoriBox {
  id: number;
  xPct: number; // left % (0-100)
  yPct: number; // top % (0-100)
  wPct: number; // width %
  hPct: number; // height %
  confidence: number; // 0-1
  source: 'ai' | 'manual';
}

interface QualitySummary {
  grade: 'A+' | 'A' | 'B' | 'C';
  uniformityPct: number;
  darkSpotPct: number;
  goldenGrainPct: number;
  premiumPct: number;
  summary: string;
}

const CROP_PRESETS: Record<string, { bagKg: number; ratePerQ: number; hindi: string }> = {
  Wheat: { bagKg: 50, ratePerQ: 2480, hindi: 'गेहूँ' },
  Paddy: { bagKg: 40, ratePerQ: 3420, hindi: 'धान' },
  Potato: { bagKg: 50, ratePerQ: 1260, hindi: 'आलू' },
  Mustard: { bagKg: 50, ratePerQ: 5850, hindi: 'सरसों' },
  Maize: { bagKg: 50, ratePerQ: 2260, hindi: 'मक्का' },
  Chickpea: { bagKg: 50, ratePerQ: 5750, hindi: 'चना' },
};

const API_BASE = `${API_BASE_URL}`;

export const BoriCounterPage: React.FC = () => {
  const { activeFarm, addBatch, addLedgerEntry, t } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveTimerRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const nextTrackIdRef = useRef(1);
  const tracksRef = useRef<Array<{ id: number; cx: number; cy: number; hits: number; missed: number; counted: boolean }>>([]);

  const [crop, setCrop] = useState<string>('Wheat');
  const [bagWeightKg, setBagWeightKg] = useState<number>(50);
  const [ratePerQ, setRatePerQ] = useState<number>(2480);
  const [cameraActive, setCameraActive] = useState(false);
  const [camFacing, setCamFacing] = useState<'environment' | 'user'>('environment');
  const [liveScanOn, setLiveScanOn] = useState(true);
  const [sweepMode, setSweepMode] = useState<'horizontal' | 'vertical'>('horizontal');
  const [sweepTotal, setSweepTotal] = useState<number>(0);
  const [useSweepTotal, setUseSweepTotal] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [boxes, setBoxes] = useState<BoriBox[]>([]);
  const [cvEngine, setCvEngine] = useState<string>('Demo Stack Ready');
  const [boriGateState, setBoriGateState] = useState<{ isBori: boolean; note: string; trace: Array<{ step: string; ok: boolean; detail: string }> } | null>(null);
  const [boriStatus, setBoriStatus] = useState<{
    activeEngine: string;
    yoloWeightsPresent: boolean;
    accuracyNote: string;
    trainCommand: string;
  } | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/api/bori/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setBoriStatus(d); })
      .catch(() => {});
  }, []);
  const [quality, setQuality] = useState<QualitySummary>({
    grade: 'A',
    uniformityPct: 86,
    darkSpotPct: 2.4,
    goldenGrainPct: 78,
    premiumPct: 2,
    summary: 'Bounding boxes drawn tightly around each detected bori. Click a box to remove or tap empty space to add one.',
  });
  const [toast, setToast] = useState<string | null>(null);

  const stopLiveLoop = () => {
    if (liveTimerRef.current !== null) {
      window.clearInterval(liveTimerRef.current);
      liveTimerRef.current = null;
    }
  };

  const stopCamera = () => {
    stopLiveLoop();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update persistent centroid tracker across live camera pan frames so sacks aren't double-counted or lost!
  const updateSweepTracker = (detected: BoriBox[]) => {
    const tracks = tracksRef.current;
    const matchedTrackIdx = new Set<number>();
    const newlyCountedIds: number[] = [];

    const maxDist = 18.0; // % of frame dimension
    let addedCount = 0;

    for (const box of detected) {
      const cx = box.xPct + box.wPct / 2;
      const cy = box.yPct + box.hPct / 2;
      let bestIdx = -1;
      let bestD = maxDist;
      for (let i = 0; i < tracks.length; i++) {
        if (matchedTrackIdx.has(i)) continue;
        const d = Math.hypot(tracks[i].cx - cx, tracks[i].cy - cy);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const tr = tracks[bestIdx];
        const prevCx = tr.cx;
        const prevCy = tr.cy;
        tr.cx = cx;
        tr.cy = cy;
        tr.hits += 1;
        tr.missed = 0;
        matchedTrackIdx.add(bestIdx);
        // Line-cross check OR stable track lock after crossing center tripwire (50%)
        if (!tr.counted && tr.hits >= 2) {
          const crossedHoriz = sweepMode === 'horizontal' && ((prevCx < 50 && cx >= 50) || (prevCx > 50 && cx <= 50) || Math.abs(cx - 50) < 12);
          const crossedVert = sweepMode === 'vertical' && ((prevCy < 50 && cy >= 50) || (prevCy > 50 && cy <= 50) || Math.abs(cy - 50) < 12);
          if (crossedHoriz || crossedVert) {
            tr.counted = true;
            addedCount += 1;
            newlyCountedIds.push(tr.id);
          }
        }
      } else {
        tracks.push({
          id: nextTrackIdRef.current++,
          cx,
          cy,
          hits: 1,
          missed: 0,
          counted: false,
        });
      }
    }

    // Age unmatched tracks & drop ones gone for >3 frames
    for (let i = tracks.length - 1; i >= 0; i--) {
      if (!matchedTrackIdx.has(i)) {
        tracks[i].missed += 1;
        if (tracks[i].missed > 3) tracks.splice(i, 1);
      }
    }
    if (addedCount > 0) {
      setSweepTotal((prev) => prev + addedCount);
    }
    return newlyCountedIds;
  };

  const resetSweepCounter = () => {
    tracksRef.current = [];
    nextTrackIdRef.current = 1;
    setSweepTotal(0);
  };

  const detectBoxesFromCanvas = async (canvas: HTMLCanvasElement, silent = false) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if (!blob) throw new Error('no blob');
      const fd = new FormData();
      fd.append('file', blob, 'bori.jpg');
      fd.append('crop', crop);
      const res = await fetch(`${API_BASE}/predict/bori`, { method: 'POST', body: fd });
      if (!res.ok) throw new Error('api error');
      const data = await res.json();
      const detected: BoriBox[] = (data.boxes || []).map(
        (b: { xPct: number; yPct: number; wPct: number; hPct: number; confidence?: number }, idx: number) => ({
          id: Date.now() + idx,
          xPct: b.xPct,
          yPct: b.yPct,
          wPct: b.wPct,
          hPct: b.hPct,
          confidence: b.confidence ?? 0.82,
          source: 'ai' as const,
        })
      );
      setBoxes(detected);
      if (data.analysisTrace) {
        setBoriGateState({ isBori: data.isBori !== false, note: data.note || '', trace: data.analysisTrace });
      }
      if (silent) updateSweepTracker(detected);
      setCvEngine(data.engine === 'yolov8-custom-bori' ? 'YOLOv8 Custom Model' : data.isBori === false ? 'Rejected (Not Bori)' : 'OpenCV CLAHE + Bag Gate');
      if (!silent && data.quality) {
        const u = data.quality.uniformityPct ?? 82;
        const d = data.quality.darkSpotPct ?? 3;
        const g = data.quality.goldenGrainPct ?? 72;
        const grade: QualitySummary['grade'] = d > 18 || u < 58 ? 'C' : d > 10 || u < 70 ? 'B' : d > 5 || u < 82 ? 'A' : 'A+';
        setQuality({
          grade,
          uniformityPct: u,
          darkSpotPct: d,
          goldenGrainPct: g,
          premiumPct: grade === 'A+' ? 6 : grade === 'A' ? 2 : grade === 'B' ? -2 : -8,
          summary: data.note || 'Detected using bounding-box segmentation.',
        });
      }
    } catch {
      if (!silent) setCvEngine('Offline Fallback');
    } finally {
      busyRef.current = false;
    }
  };

  // Continuous live camera bounding-box scanning & pan-tracking loop (700 ms)
  useEffect(() => {
    stopLiveLoop();
    if (!cameraActive || !liveScanOn) return;
    liveTimerRef.current = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      canvas.width = 480;
      canvas.height = Math.round((video.videoHeight / Math.max(1, video.videoWidth)) * 480) || 320;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      detectBoxesFromCanvas(canvas, true);
    }, 700);
    return () => stopLiveLoop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraActive, liveScanOn, crop, sweepMode]);

  const generateDemoStack = (rows = 4, cols = 6) => {
    stopCamera();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = 720;
    const h = 440;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2B241D');
    bg.addColorStop(1, '#4B3E31');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#6B6258';
    ctx.fillRect(0, h - 55, w, 55);

    const exactBoxes: BoriBox[] = [];
    const marginX = 58;
    const gapX = 12;
    const sackW = (w - marginX * 2 - gapX * (cols - 1)) / cols;
    const sackH = 68;
    const baseBottom = h - 52;
    let id = 1;

    for (let r = 0; r < rows; r++) {
      const countInRow = cols - (r === rows - 1 ? 1 : 0);
      const offsetX = r % 2 === 1 ? sackW * 0.25 : 0;
      for (let c = 0; c < countInRow; c++) {
        const x = marginX + offsetX + c * (sackW + gapX);
        const y = baseBottom - (r + 1) * (sackH - 1);
        if (x + sackW > w - 18) continue;

        const grad = ctx.createLinearGradient(x, y, x, y + sackH);
        const shade = (r * 7 + c * 11) % 22;
        grad.addColorStop(0, `rgb(${202 - shade}, ${160 - shade}, ${106 - shade})`);
        grad.addColorStop(1, `rgb(${150 - shade}, ${110 - shade}, ${68 - shade})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, sackW, sackH, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(62, 38, 16, 0.72)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(110, 74, 38, 0.45)';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x + 10, y + sackH / 2);
        ctx.lineTo(x + sackW - 10, y + sackH / 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(20, 83, 45, 0.72)';
        ctx.fillRect(x + sackW * 0.28, y + sackH * 0.34, sackW * 0.44, 14);

        exactBoxes.push({
          id: id++,
          xPct: Number(((x / w) * 100).toFixed(2)),
          yPct: Number(((y / h) * 100).toFixed(2)),
          wPct: Number(((sackW / w) * 100).toFixed(2)),
          hPct: Number(((sackH / h) * 100).toFixed(2)),
          confidence: Number((0.86 + ((r + c) % 10) * 0.01).toFixed(2)),
          source: 'ai',
        });
      }
    }

    setImageDataUrl(canvas.toDataURL('image/png'));
    setBoxes(exactBoxes);
    setCvEngine('Demo Stack · Exact Boxes');
  };

  useEffect(() => {
    generateDemoStack(4, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runLiveDemoThroughOpenCv = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    detectBoxesFromCanvas(canvas, false);
  };

  // Attach camera MediaStream cleanly AFTER <video> mounts into the DOM
  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  const startCamera = async (mode: 'environment' | 'user' = camFacing) => {
    setCameraError(null);
    setBoxes([]);
    resetSweepCounter();
    setUseSweepTotal(true);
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
    } catch {
      setCameraError('Camera access blocked or unavailable. Upload a bori stack photo or run the OpenCV Demo Stack.');
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 420;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setImageDataUrl(canvas.toDataURL('image/png'));
    stopCamera();
    detectBoxesFromCanvas(canvas, false);
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = 720;
        canvas.height = Math.round((img.height / img.width) * 720) || 440;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setImageDataUrl(canvas.toDataURL('image/png'));
        detectBoxesFromCanvas(canvas, false);
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  };

  const handleAddManualBox = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * 100;
    const cy = ((e.clientY - rect.top) / rect.height) * 100;
    const wPct = 13;
    const hPct = 14;
    setBoxes((prev) => [
      ...prev,
      {
        id: Date.now(),
        xPct: Math.max(0, Math.min(100 - wPct, cx - wPct / 2)),
        yPct: Math.max(0, Math.min(100 - hPct, cy - hPct / 2)),
        wPct,
        hPct,
        confidence: 1.0,
        source: 'manual',
      },
    ]);
  };

  const removeBox = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setBoxes((prev) => prev.filter((b) => b.id !== id));
  };

  const totalBori = useSweepTotal && sweepTotal > boxes.length ? sweepTotal : boxes.length;
  const totalKg = totalBori * bagWeightKg;
  const totalQuintals = Number((totalKg / 100).toFixed(2));
  const adjustedRate = Math.round(ratePerQ * (1 + quality.premiumPct / 100));
  const estTotalValue = Math.round(totalQuintals * adjustedRate);

  const handleSaveBatchAndLedger = () => {
    const id = `ANX-BORI-${crop.slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 8999)}`;
    addBatch({
      batchId: id,
      crop,
      variety: `${totalBori} Bori × ${bagWeightKg} kg`,
      farmerName: 'Ramesh Verma',
      fpoName: 'Awadh Kisan FPO',
      district: `${activeFarm.district}, UP`,
      harvestDate: new Date().toISOString().slice(0, 10),
      quantityQ: totalQuintals,
      grade: quality.grade,
      moisturePct: crop === 'Wheat' ? 11.4 : 12.1,
      pesticideRecord: 'Verified Live Bounding-Box Count + Visual Quality Check',
      storageTempC: 'Ambient Dry',
      certifications: ['BBox Counted', `Grade ${quality.grade} Visual`, 'QR Ready'],
      destination: 'Local Mandi / FPO Pool',
      status: 'Graded',
    });
    addLedgerEntry({
      date: new Date().toISOString().slice(0, 10),
      category: 'Produce Sale',
      type: 'income',
      amountInr: estTotalValue,
      plotId: activeFarm.id,
      note: `Bori Box-Count Saved: ${totalBori} bags ${crop} (${totalQuintals} q · Grade ${quality.grade})`,
    });
    setToast(`Saved ${totalBori} boxed bori (${totalQuintals} q · Grade ${quality.grade}) as QR Batch ${id} and logged ${formatInr(estTotalValue)} to Ledger!`);
    setTimeout(() => setToast(null), 5000);
  };

  const renderBoxesOverlay = () => (
    <>
      {boxes.map((b, idx) => {
        const isManual = b.source === 'manual';
        const borderCol = isManual ? 'border-[#FBBF24]' : 'border-[#34D399]';
        const bgCol = isManual ? 'bg-[#FBBF24]/15' : 'bg-[#10B981]/14';
        const tagBg = isManual ? 'bg-[#D97706]' : 'bg-[#14532D]';
        return (
          <button
            key={b.id}
            onClick={(e) => removeBox(b.id, e)}
            title="Click box to remove"
            style={{
              left: `${b.xPct}%`,
              top: `${b.yPct}%`,
              width: `${b.wPct}%`,
              height: `${b.hPct}%`,
            }}
            className={`absolute border-2 ${borderCol} ${bgCol} rounded-md transition-all hover:border-[#EF4444] hover:bg-[#EF4444]/20 group`}
          >
            {/* Corner ticks */}
            <span className={`absolute -top-0.5 -left-0.5 h-2 w-2 border-t-2 border-l-2 ${borderCol}`} />
            <span className={`absolute -top-0.5 -right-0.5 h-2 w-2 border-t-2 border-r-2 ${borderCol}`} />
            <span className={`absolute -bottom-0.5 -left-0.5 h-2 w-2 border-b-2 border-l-2 ${borderCol}`} />
            <span className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 border-b-2 border-r-2 ${borderCol}`} />

            {/* Label badge */}
            <span
              className={`absolute -top-5 left-0 ${tagBg} text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded whitespace-nowrap shadow tabular-nums`}
            >
              #{idx + 1} · {Math.round(b.confidence * 100)}%
            </span>
          </button>
        );
      })}
    </>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="LIVE OBJECT DETECTION · Bounding-Box Bori Counter"
        title={t('Live Bounding-Box Bori (Sack) Counter', 'लाइव बॉक्स के साथ बोरी गिनती (Object Detection)')}
        subtitle={t(
          'Draws live bounding boxes (#1, #2, #3...) tightly around every wheat, paddy, potato or grain bori on your camera stream or uploaded photo — showing confidence %, total weight & value.',
          'कैमरा ऑन करके या फोटो अपलोड करके हर बोरी के चारों तरफ बॉक्स (#1, #2, #3...) बनाकर लाइव गिनती, वजन और कुल कीमत देखें।'
        )}
      />

      <SolvedProblemsStrip problemNumbers={[77, 84, 85, 95, 97]} title="Live Bounding-Box Counting, Quality Grading (#77), Fair Price (#85) & QR Traceability (#97)" />

      {toast && (
        <div className="rounded-xl border border-[#C6E6CE] bg-[#E4F2E8] px-4 py-3 text-xs font-bold text-[#14532D] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {boriGateState && (
        <div className={`rounded-2xl border p-3.5 text-xs space-y-2 ${boriGateState.isBori ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'}`}>
          <div className="font-extrabold">
            {boriGateState.isBori ? '✓ Bag-Only Gate Passed — Valid Sacks Detected' : `✕ Non-Bag Rejected (Count = 0): ${boriGateState.note}`}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[10px]">
            {boriGateState.trace.map((tr) => (
              <div key={tr.step} className={`rounded-lg border px-2.5 py-1.5 ${tr.ok ? 'bg-white border-[#A7F3D0] text-[#065F46]' : 'bg-white border-[#FECACA] text-[#991B1B]'}`}>
                <div className="font-extrabold">{tr.ok ? '✓' : '✕'} {tr.step}</div>
                <div className="opacity-85 truncate">{tr.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KPI Output Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={t('Total Boxed Bori', 'कुल बॉक्स की गई बोरी')}
          value={`${totalBori} bori`}
          hint={cvEngine}
          icon={<Package className="h-4 w-4" />}
          tone="green"
        />
        <StatCard
          label={t('Total Weight', 'कुल वजन')}
          value={`${totalQuintals} q`}
          hint={`${totalKg.toLocaleString('en-IN')} kg (${bagWeightKg} kg/bori)`}
          tone="sky"
        />
        <StatCard
          label={t('Visual Quality Grade', 'गुणवत्ता ग्रेड')}
          value={`Grade ${quality.grade}`}
          hint={`${quality.uniformityPct}% uniform · ${quality.premiumPct >= 0 ? `+${quality.premiumPct}%` : `${quality.premiumPct}%`}`}
          icon={<ScanLine className="h-4 w-4" />}
          tone={quality.grade === 'A+' || quality.grade === 'A' ? 'green' : quality.grade === 'B' ? 'amber' : 'red'}
        />
        <StatCard
          label={t('Estimated Lot Value', 'अनुमानित कीमत')}
          value={formatInr(estTotalValue)}
          hint={`@ ${formatInr(adjustedRate)}/q (${crop})`}
          tone="amber"
        />
      </div>

      <canvas ref={canvasRef} className="hidden" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard
          title="Live Camera / Photo Bounding-Box Stage"
          subtitle="Real-time object-box overlay updates automatically while live camera is running"
          right={
            <div className="flex flex-wrap gap-2">
              {!cameraActive ? (
                <>
                  <button
                    onClick={() => startCamera('environment')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] hover:bg-[#1E6B3E] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" /> Back Cam
                  </button>
                  <button
                    onClick={() => startCamera('user')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" /> Front Cam
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => startCamera(camFacing === 'environment' ? 'user' : 'environment')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#DCE4DC] px-3 py-1.5 text-xs font-bold text-[#0A2F1F] cursor-pointer"
                  >
                    Flip: {camFacing === 'environment' ? 'Front' : 'Back'}
                  </button>
                  <button
                    onClick={() => setLiveScanOn(!liveScanOn)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-white ${
                      liveScanOn ? 'bg-[#0369A1]' : 'bg-[#64748B]'
                    }`}
                  >
                    <Radio className={`h-3.5 w-3.5 ${liveScanOn ? 'animate-pulse' : ''}`} />
                    {liveScanOn ? 'Auto-Box ON' : 'Auto-Box OFF'}
                  </button>
                  <button
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#B91C1C] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <StopCircle className="h-3.5 w-3.5" /> Stop
                  </button>
                </>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DDD7C8] bg-white hover:border-[#14532D] px-3 py-1.5 text-xs font-bold text-[#14231B]">
                <Upload className="h-3.5 w-3.5" /> Upload Photo
                <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
              </label>
              <button
                onClick={runLiveDemoThroughOpenCv}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] px-3 py-1.5 text-xs font-bold text-white"
                title="Send the demo stack image through real OpenCV /predict/bori API"
              >
                Run OpenCV Scan
              </button>
              <button
                onClick={() => generateDemoStack(4, 6)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DDD7C8] bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Demo
              </button>
            </div>
          }
          className="lg:col-span-8"
        >
          {cameraError && (
            <div className="mb-3 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] px-3 py-2 text-xs text-[#92400E]">
              {cameraError}
            </div>
          )}

          {cameraActive ? (
            <div className="relative rounded-xl overflow-hidden bg-black border-2 border-[#14532D]">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-[400px] object-cover block" />
              {/* Glowing Tripwire Counting Line for Pan-Over-Bori Mode */}
              <div
                className={
                  sweepMode === 'horizontal'
                    ? 'pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-0.5 bg-[#FBBF24] shadow-[0_0_12px_#FBBF24]'
                    : 'pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-0.5 bg-[#FBBF24] shadow-[0_0_12px_#FBBF24]'
                }
              />
              <div className="pointer-events-none absolute bottom-16 right-3 rounded-lg bg-black/70 px-2.5 py-1 text-[10px] font-bold text-[#FDE68A]">
                {sweepMode === 'horizontal' ? '← Move camera across line →' : '↑ Move camera over line ↓'}
              </div>
              {/* LIVE Bounding Boxes directly over camera stream! */}
              <div className="absolute inset-0 pointer-events-none">
                {renderBoxesOverlay()}
              </div>
              <div className="absolute top-3 left-3 flex flex-wrap gap-2 tabular-nums">
                <div className="rounded-full bg-black/75 backdrop-blur px-3 py-1 text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  In Frame: {boxes.length}
                </div>
                <div className="rounded-full bg-[#D97706] px-3 py-1 text-xs font-extrabold text-white shadow">
                  Sweep Total: {sweepTotal} Bori
                </div>
              </div>
              <div className="absolute top-3 right-3 flex gap-1.5">
                <button
                  onClick={() => setSweepMode((m) => (m === 'horizontal' ? 'vertical' : 'horizontal'))}
                  className="rounded-full bg-black/75 hover:bg-black px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  Line: {sweepMode === 'horizontal' ? 'Vertical' : 'Horizontal'}
                </button>
                <button
                  onClick={resetSweepCounter}
                  className="rounded-full bg-[#B91C1C]/90 hover:bg-[#B91C1C] px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  Reset
                </button>
              </div>
              <button
                onClick={captureFromCamera}
                className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-[#D97706] hover:bg-[#B45309] px-6 py-2.5 text-xs font-extrabold text-white shadow-xl"
              >
                Freeze Frame & Edit Boxes
              </button>
            </div>
          ) : (
            <div
              onClick={handleAddManualBox}
              className="relative rounded-xl overflow-hidden border border-[#C9C2B2] bg-[#1D241F] select-none cursor-crosshair"
            >
              {imageDataUrl && (
                <img src={imageDataUrl} alt="Sack stack" className="w-full max-h-[440px] object-contain mx-auto block" />
              )}
              {renderBoxesOverlay()}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[#14532D] font-bold">
                <Plus className="h-3.5 w-3.5" /> Tap image to add box · Click box to delete
              </span>
              <button
                onClick={() => setBoxes([])}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DDD7C8] bg-white px-2.5 py-1 font-semibold text-[#B91C1C]"
              >
                <X className="h-3.5 w-3.5" /> Clear Boxes
              </button>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#5B6B60]">
              <StatusBadge variant={cvEngine.includes('YOLO') || cvEngine.includes('OpenCV') ? 'good' : 'neutral'}>{cvEngine}</StatusBadge>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded border-2 border-[#34D399]" /> AI Box</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded border-2 border-[#FBBF24]" /> Manual Box</span>
            </div>
          </div>
        </SectionCard>

        {/* Right Panel */}
        <div className="lg:col-span-4 space-y-5">
          <SectionCard title="Crop & Weight Settings" subtitle="Customize for any commodity">
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-[#4A5A50]">Select Crop</label>
                <select
                  value={crop}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCrop(next);
                    setBagWeightKg(CROP_PRESETS[next].bagKg);
                    setRatePerQ(CROP_PRESETS[next].ratePerQ);
                  }}
                  className="mt-1 w-full rounded-lg border border-[#DDD7C8] bg-[#FAF8F3] px-3 py-2 font-bold text-sm"
                >
                  {Object.entries(CROP_PRESETS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {k} ({v.hindi})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[#4A5A50]">Weight / Bori (kg)</label>
                  <select
                    value={bagWeightKg}
                    onChange={(e) => setBagWeightKg(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[#DDD7C8] bg-white px-2.5 py-2 font-bold"
                  >
                    <option value={25}>25 kg</option>
                    <option value={40}>40 kg</option>
                    <option value={50}>50 kg</option>
                    <option value={60}>60 kg</option>
                    <option value={100}>100 kg</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-[#4A5A50]">Mandi Rate (₹/q)</label>
                  <input
                    type="number"
                    value={ratePerQ}
                    onChange={(e) => setRatePerQ(Number(e.target.value) || 2400)}
                    className="mt-1 w-full rounded-lg border border-[#DDD7C8] bg-white px-2.5 py-2 font-bold tabular-nums"
                  />
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="YOLOv8 / OpenCV Engine Status" subtitle="Honest model readiness & accuracy note">
            <div className={`rounded-xl border p-3 text-[11px] space-y-1.5 ${boriStatus?.yoloWeightsPresent ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]' : 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold">
                  {boriStatus?.yoloWeightsPresent ? 'Custom YOLOv8 Active' : 'OpenCV Fallback Active'}
                </span>
                <StatusBadge variant={boriStatus?.yoloWeightsPresent ? 'good' : 'warn'}>
                  {boriStatus?.yoloWeightsPresent ? 'bori_yolo.pt' : 'YOLO Not Trained'}
                </StatusBadge>
              </div>
              <p className="leading-relaxed">
                {boriStatus?.accuracyNote || 'No labeled bori dataset found on disk yet, so custom YOLOv8 is not trained yet. Running real OpenCV HSV + Distance-Transform + NMS bounding-box detection as live fallback.'}
              </p>
              <div className="pt-1 font-mono text-[10px] bg-white/70 border border-black/10 rounded-lg px-2 py-1 break-all">
                {boriStatus?.trainCommand || 'python backend/ml/train_bori_yolo.py --data backend/ml/data/bori_yolo/data.yaml --epochs 40'}
              </div>
              <div className="text-[10px] opacity-85">
                Tip: Add 80–150 labeled warehouse bori photos in <code>backend/ml/data/bori_yolo/</code> to train <code>bori_yolo.pt</code>. No vision model guarantees 100% accuracy under heavy occlusion/lighting.
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Save Count & Quality">
            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl bg-[#0D2419] text-white p-3.5 flex items-center justify-between tabular-nums">
                <div>
                  <div className="text-[10px] uppercase text-[#94C9A9]">Boxed Total</div>
                  <div className="text-xl font-extrabold text-[#FBBF24]">{totalBori} bori · {totalQuintals} q</div>
                </div>
                <StatusBadge variant="good">Grade {quality.grade}</StatusBadge>
              </div>
              <button
                onClick={handleSaveBatchAndLedger}
                disabled={totalBori === 0}
                className="w-full rounded-xl bg-[#14532D] hover:bg-[#1E6B3E] disabled:opacity-40 py-3 text-xs font-bold text-white shadow"
              >
                Save {totalBori} Bori → QR Batch & Ledger
              </button>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
};
