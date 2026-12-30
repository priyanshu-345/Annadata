import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Download,
  Footprints,
  MapPin,
  Navigation,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useUserGps } from './UserGpsPicker';
import { convertAreaUnits } from '../utils/landUnits';
import { SectionCard, StatCard, StatusBadge } from './ui';
import { API_BASE_URL } from '../config/apiBase';

interface TrackPt {
  lat: number;
  lng: number;
  acc?: number;
  ts: number;
}

interface GeoSegment {
  type: 'stay' | 'trip';
  title: string;
  startAt: string;
  weatherNote: string;
  distanceM: number;
  pointsCount: number;
}

interface TimelineSummary {
  pointsCount: number;
  totalDistanceKm: number;
  staysCount: number;
  tripsCount: number;
  segments: GeoSegment[];
}

const API = `${API_BASE_URL}/api/geopulse`;

const BIGHA_STANDARDS: Record<string, { sqm: number; subName: string; subPerBigha: number }> = {
  'UP Pucca Bigha': { sqm: 2529.285264, subName: 'Biswa / Visha', subPerBigha: 20 },
  'UP Kachha Bigha': { sqm: 843.095, subName: 'Biswa / Visha', subPerBigha: 20 },
  'Rajasthan / MP Bigha': { sqm: 2529.285264, subName: 'Biswa', subPerBigha: 20 },
  'Bihar / Jharkhand Bigha': { sqm: 2529.285264, subName: 'Katha', subPerBigha: 20 },
  'Punjab / Haryana (Killa)': { sqm: 4046.856422, subName: 'Kanal', subPerBigha: 8 },
  'Gujarat Bigha': { sqm: 1618.742569, subName: 'Guntha', subPerBigha: 16 },
  'West Bengal / Assam Bigha': { sqm: 1337.803776, subName: 'Katha', subPerBigha: 20 },
};

const toRad = (deg: number) => (deg * Math.PI) / 180;

function haversineM(a: TrackPt, b: TrackPt): number {
  const r = 6371000.0;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(Math.min(1, s)));
}

/** Exact WGS84 spherical polygon area (used when farmer walks around 3+ corners) */
function computePolygonAreaM2(path: TrackPt[]): number {
  if (path.length < 3) return 0;
  const r = 6378137.0;
  let total = 0;
  const prev = path[path.length - 1];
  let prevTanLat = Math.tan((Math.PI / 2 - toRad(prev.lat)) / 2);
  let prevLng = toRad(prev.lng);
  for (const pt of path) {
    const tanLat = Math.tan((Math.PI / 2 - toRad(pt.lat)) / 2);
    const lng = toRad(pt.lng);
    const dLng = lng - prevLng;
    total += 2 * Math.atan2(tanLat * prevTanLat * Math.sin(dLng), 1 + tanLat * prevTanLat * Math.cos(dLng));
    prevTanLat = tanLat;
    prevLng = lng;
  }
  return Math.abs(total * r * r);
}

interface DeviceMotionEventiOS extends DeviceMotionEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export const GeoPulseDistanceTracker: React.FC<{ onDistanceChange?: (m: number) => void }> = ({ onDistanceChange }) => {
  const { userGps, setUserGps } = useUserGps();
  const watchRef = useRef<number | null>(null);
  const motionHandlerRef = useRef<((e: DeviceMotionEvent) => void) | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  // Smartwatch Pedometer DSP refs (zero React re-render overhead inside 60Hz sensor callback)
  const gravRef = useRef<number>(9.81);
  const windowRef = useRef<number[]>([]);
  const lastPeakMsRef = useRef<number>(0);
  const aboveRef = useRef<boolean>(false);
  const startMsRef = useRef<number | null>(null);
  // 1D accuracy-weighted Kalman GPS smoother (eliminates phone zigzag noise!)
  const kalmanRef = useRef<{ lat: number; lng: number; variance: number; ts: number } | null>(null);

  const [tracking, setTracking] = useState(false);
  const [tripLabel, setTripLabel] = useState('Field Boundary Walk');
  const [category, setCategory] = useState('boundary_walk');
  const [standard, setStandard] = useState('UP Pucca Bigha');
  const [heightCm, setHeightCm] = useState(170);
  const [stepThreshold, setStepThreshold] = useState(1.15); // m/s^2 dynamic bounce peak
  const [track, setTrack] = useState<TrackPt[]>([]);

  // Live smartwatch pedometer metrics
  const [steps, setSteps] = useState(0);
  const [sensorState, setSensorState] = useState<'idle' | 'active' | 'unavailable'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [lastSignal, setLastSignal] = useState(0);
  const [distanceSource, setDistanceSource] = useState<'fused' | 'steps' | 'gps'>('fused');
  const [walkSummary, setWalkSummary] = useState<{
    steps: number;
    distanceM: number;
    areaM2: number;
    wholeBigha: number;
    biswa: number;
    acres: number;
    modeLabel: string;
    durationSec: number;
  } | null>(null);

  const [statusMsg, setStatusMsg] = useState(
    'Click Start Live Walk Tracking — Smartwatch accelerometer counts every Step + live GPS computes Meters, Biswa/Visha & Bigha!'
  );
  const [timeline, setTimeline] = useState<TimelineSummary | null>(null);
  const [saving, setSaving] = useState(false);

  // Height-calibrated walking stride length (matches classic watch pedometer formula: height * 0.415)
  const strideM = useMemo(() => Number(((Math.max(120, Math.min(220, heightCm)) * 0.415) / 100).toFixed(3)), [heightCm]);
  const stepDistM = steps * strideM;
  const gpsDistM = useMemo(
    () => track.reduce((acc, pt, i) => (i === 0 ? 0 : acc + haversineM(track[i - 1], pt)), 0),
    [track]
  );

  // Smart sensor fusion: prefer EXACT Kalman-smoothed GPS when GPS track has high-precision fixes;
  // fall back smoothly to step-stride distance when indoors or GPS signal is weak.
  const activeDistM = useMemo(() => {
    if (distanceSource === 'steps') return stepDistM;
    if (distanceSource === 'gps') return gpsDistM;
    if (gpsDistM >= 5 && track.length >= 3) {
      const avgAcc = track.reduce((a, p) => a + (p.acc ?? 15), 0) / track.length;
      if (avgAcc <= 10) return gpsDistM; // High-accuracy GPS — exact measured distance!
      if (stepDistM > 0) return gpsDistM * 0.72 + stepDistM * 0.28;
      return gpsDistM;
    }
    if (stepDistM > 0 && gpsDistM > 0) return stepDistM * 0.5 + gpsDistM * 0.5;
    return Math.max(stepDistM, gpsDistM);
  }, [distanceSource, stepDistM, gpsDistM, track]);

  // Real-time Bigha & Biswa/Visha calculation:
  // 1) If 3+ GPS points form a loop, compute EXACT WGS84 spherical polygon area.
  // 2) While walking with steps/distance before GPS loop closes, compute live equivalent square-boundary area = (Perimeter/4)^2!
  const gpsPolygonAreaM2 = useMemo(() => computePolygonAreaM2(track), [track]);
  const perimeterEstAreaM2 = activeDistM >= 4 ? (activeDistM / 4) ** 2 : 0;
  const usingExactPolygon = gpsPolygonAreaM2 > 1;
  const displayAreaM2 = usingExactPolygon ? gpsPolygonAreaM2 : perimeterEstAreaM2;

  const activeStd = BIGHA_STANDARDS[standard] || BIGHA_STANDARDS['UP Pucca Bigha'];
  const bighaDecimal = displayAreaM2 / activeStd.sqm;
  const wholeBigha = Math.floor(bighaDecimal);
  const biswaVal = (bighaDecimal - wholeBigha) * activeStd.subPerBigha;
  const acresVal = displayAreaM2 / 4046.856422;
  const cadenceSpm = elapsedSec > 3 ? Math.round((steps / elapsedSec) * 60) : 0;

  useEffect(() => {
    if (onDistanceChange) onDistanceChange(activeDistM);
  }, [activeDistM, onDistanceChange]);

  // Elapsed timer while actively walking
  useEffect(() => {
    if (!tracking) return;
    const id = window.setInterval(() => {
      if (startMsRef.current) {
        setElapsedSec(Math.max(0, Math.round((Date.now() - startMsRef.current) / 1000)));
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [tracking]);

  const loadTimeline = () => {
    fetch(`${API}/timeline`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setTimeline(d);
      })
      .catch(() => {});
  };

  const stopSensors = () => {
    if (watchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    if (motionHandlerRef.current) {
      window.removeEventListener('devicemotion', motionHandlerRef.current);
      motionHandlerRef.current = null;
    }
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  useEffect(() => {
    loadTimeline();
    return () => stopSensors();
  }, []);

  const postPointToGeoPulse = async (pt: TrackPt, labelText: string) => {
    try {
      await fetch(`${API}/points`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: pt.lat,
          lng: pt.lng,
          accuracyM: pt.acc ?? null,
          label: labelText,
          category,
          source: 'geopulse_pedometer_tracker',
          enrichWeather: true,
        }),
      });
    } catch {
      // Keep local trail intact offline
    }
  };

  /** Start Smartwatch-style Accelerometer Peak-Detection Step Counter */
  const startPedometer = async () => {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setSensorState('unavailable');
      return false;
    }

    // iOS 13+ requires explicit permission prompt inside user click gesture
    const dme = DeviceMotionEvent as unknown as DeviceMotionEventiOS;
    if (typeof dme.requestPermission === 'function') {
      try {
        const perm = await dme.requestPermission();
        if (perm !== 'granted') {
          setSensorState('unavailable');
          return false;
        }
      } catch {
        setSensorState('unavailable');
        return false;
      }
    }

    let gotSample = false;
    const handler = (ev: DeviceMotionEvent) => {
      const ag = ev.accelerationIncludingGravity;
      const al = ev.acceleration;
      if (!ag && !al) return;
      gotSample = true;

      let dynAccel = 0;
      if (al && al.x !== null && al.y !== null && al.z !== null) {
        dynAccel = Math.sqrt((al.x || 0) ** 2 + (al.y || 0) ** 2 + (al.z || 0) ** 2);
      } else if (ag) {
        const mag = Math.sqrt((ag.x || 0) ** 2 + (ag.y || 0) ** 2 + (ag.z || 0) ** 2);
        // Low-pass gravity removal EMA (alpha = 0.85, matches watch pedometer DSP)
        gravRef.current = gravRef.current * 0.85 + mag * 0.15;
        dynAccel = Math.abs(mag - gravRef.current);
      }

      // 5-sample moving average smoothing to suppress hand-shake / pocket noise
      const win = windowRef.current;
      win.push(dynAccel);
      if (win.length > 5) win.shift();
      const smoothed = win.reduce((a, b) => a + b, 0) / win.length;
      setLastSignal(Number(smoothed.toFixed(2)));

      // Peak detection with 320 ms refractory cooldown (prevents double-counting a single footstep)
      const now = Date.now();
      if (smoothed > stepThreshold && !aboveRef.current) {
        aboveRef.current = true;
        if (now - lastPeakMsRef.current >= 320) {
          lastPeakMsRef.current = now;
          setSteps((prev) => prev + 1);
        }
      } else if (smoothed < stepThreshold * 0.55) {
        aboveRef.current = false;
      }
    };

    motionHandlerRef.current = handler;
    window.addEventListener('devicemotion', handler);
    setSensorState('active');

    // If desktop PC emits zero motion events after 1.6s, mark unavailable honestly
    window.setTimeout(() => {
      if (!gotSample && motionHandlerRef.current) {
        setSensorState('unavailable');
      }
    }, 1600);
    return true;
  };

  const startLiveWalk = async () => {
    setWalkSummary(null);
    startMsRef.current = Date.now();
    setElapsedSec(0);
    setTracking(true);
    gravRef.current = 9.81;
    windowRef.current = [];
    aboveRef.current = false;
    kalmanRef.current = null;

    const motionOk = await startPedometer();

    // Keep mobile screen awake while farmer walks the field boundary
    try {
      const wl = (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      if (wl) wakeLockRef.current = await wl.request('screen');
    } catch {}

    if (navigator.geolocation) {
      watchRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const acc = Number(pos.coords.accuracy.toFixed(1));
          if (acc > 30) return; // Ignore inaccurate cell-tower jump spikes
          const nowTs = Date.now();
          let filtLat = pos.coords.latitude;
          let filtLng = pos.coords.longitude;

          // 1D accuracy-weighted Kalman smoothing (eliminates mobile GPS jitter!)
          const k = kalmanRef.current;
          const qMetersPerSec = 1.6; // typical walking speed process noise
          if (!k) {
            kalmanRef.current = { lat: filtLat, lng: filtLng, variance: acc * acc, ts: nowTs };
          } else {
            const dtSec = Math.max(0.1, (nowTs - k.ts) / 1000);
            const predVar = k.variance + dtSec * qMetersPerSec * qMetersPerSec;
            const gain = predVar / (predVar + acc * acc);
            filtLat = k.lat + gain * (filtLat - k.lat);
            filtLng = k.lng + gain * (filtLng - k.lng);
            kalmanRef.current = { lat: filtLat, lng: filtLng, variance: (1 - gain) * predVar, ts: nowTs };
          }

          const nextPt: TrackPt = {
            lat: Number(filtLat.toFixed(6)),
            lng: Number(filtLng.toFixed(6)),
            acc,
            ts: nowTs,
          };
          setUserGps({
            lat: nextPt.lat,
            lng: nextPt.lng,
            label: `Live Walk (±${nextPt.acc ?? 5} m)`,
            source: 'gps',
            accuracyM: nextPt.acc,
            updatedAt: new Date().toISOString(),
          });
          setTrack((prev) => {
            if (prev.length === 0) {
              postPointToGeoPulse(nextPt, `${tripLabel} (Start)`);
              return [nextPt];
            }
            const last = prev[prev.length - 1];
            const delta = haversineM(last, nextPt);
            const dtSec = Math.max(0.5, (nowTs - last.ts) / 1000);
            const speedMps = delta / dtSec;
            // Reject stationary drift & impossible teleport spikes (>8 m/s walking)
            const minStepM = Math.max(1.2, Math.min(4.5, acc * 0.35));
            if (delta < minStepM || speedMps > 8.0) return prev;
            return [...prev, nextPt];
          });
        },
        (err) => {
          setStatusMsg(`GPS note: ${err.message} — Smartwatch Step Pedometer still counting live!`);
        },
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 12000 }
      );
    }

    setStatusMsg(
      motionOk
        ? 'LIVE WALK ACTIVE: Step Pedometer (EMA + Peak Detection) + GPS running! Walk around your field edges.'
        : 'LIVE WALK ACTIVE (GPS Mode): Walk around your field edges (use phone browser for motion step sensor).'
    );
  };

  const stopLiveWalk = async () => {
    stopSensors();
    setTracking(false);

    const summary = {
      steps,
      distanceM: Number(activeDistM.toFixed(2)),
      areaM2: Number(displayAreaM2.toFixed(2)),
      wholeBigha,
      biswa: Number(biswaVal.toFixed(2)),
      acres: Number(acresVal.toFixed(4)),
      modeLabel: usingExactPolygon ? 'Exact GPS Polygon Area' : 'Perimeter-Square Estimate (from Walked Steps/Distance)',
      durationSec: elapsedSec,
    };
    setWalkSummary(summary);

    if (track.length > 0) {
      setSaving(true);
      await postPointToGeoPulse(
        track[track.length - 1],
        `${tripLabel} (${steps} steps · ${activeDistM.toFixed(1)} m · ${wholeBigha}B ${biswaVal.toFixed(1)}V)`
      );
      setSaving(false);
      loadTimeline();
    }
    setStatusMsg(
      `Walk Complete! ${steps} steps · ${activeDistM.toFixed(1)} m · ${wholeBigha} Bigha ${biswaVal.toFixed(1)} ${activeStd.subName}`
    );
  };

  const resetAll = () => {
    stopSensors();
    setTracking(false);
    setSteps(0);
    setTrack([]);
    setElapsedSec(0);
    setLastSignal(0);
    setWalkSummary(null);
    startMsRef.current = null;
    setSensorState('idle');
    setStatusMsg('Reset complete. Click Start Live Walk Tracking to measure Steps, Meters, Biswa/Visha & Bigha!');
  };

  const logCurrentPin = async () => {
    if (!userGps) {
      setStatusMsg('Choose your GPS location above or start live walk first.');
      return;
    }
    const pt: TrackPt = { lat: userGps.lat, lng: userGps.lng, acc: userGps.accuracyM, ts: Date.now() };
    setTrack((prev) => [...prev, pt]);
    setSaving(true);
    await postPointToGeoPulse(pt, tripLabel.trim() || userGps.label);
    setSaving(false);
    loadTimeline();
    setStatusMsg(`Pinned ${pt.lat}, ${pt.lng} to GeoPulse Timeline!`);
  };

  const polyPoints = (() => {
    if (track.length < 2) return '';
    const lats = track.map((p) => p.lat);
    const lngs = track.map((p) => p.lng);
    const minLat = Math.min(...lats) - 0.0001;
    const maxLat = Math.max(...lats) + 0.0001;
    const minLng = Math.min(...lngs) - 0.0001;
    const maxLng = Math.max(...lngs) + 0.0001;
    return track
      .map((p) => {
        const x = ((p.lng - minLng) / Math.max(0.00001, maxLng - minLng)) * 84 + 8;
        const y = (1 - (p.lat - minLat) / Math.max(0.00001, maxLat - minLat)) * 78 + 11;
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(' ');
  })();

  return (
    <div className="space-y-5">
      {/* HERO LIVE WATCH CONTROLS */}
      <div className="rounded-2xl bg-[#0D2419] text-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase text-[#FDE68A]">
              Smartwatch Pedometer (EMA + Peak DSP) + Live GPS Fusion
            </span>
            <StatusBadge variant={sensorState === 'active' ? 'good' : sensorState === 'unavailable' ? 'warn' : 'info'}>
              {sensorState === 'active'
                ? 'Motion Sensor Live'
                : sensorState === 'unavailable'
                ? 'GPS / Manual Step Mode'
                : 'Sensor Ready'}
            </StatusBadge>
          </div>
          <h3 className="text-lg font-extrabold">Live Walk Field Measure — Steps → Meters → Biswa / Visha → Bigha</h3>
          <p className="text-xs text-[#C8DFD1]">{statusMsg}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!tracking ? (
            <button onClick={startLiveWalk} className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] px-4 py-2.5 text-xs font-extrabold text-white shadow">
              <Play className="h-4 w-4" /> Start Live Walk
            </button>
          ) : (
            <button onClick={stopLiveWalk} className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] px-4 py-2.5 text-xs font-extrabold text-white shadow">
              <Pause className="h-4 w-4" /> Stop &amp; Calculate Final
            </button>
          )}
          <button onClick={logCurrentPin} disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] px-3.5 py-2.5 text-xs font-extrabold text-white">
            <MapPin className="h-4 w-4" /> Log Pin
          </button>
          <button onClick={resetAll} className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-2.5 text-xs font-bold text-white">
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* LIVE SMARTWATCH KPI STRIP — BOTH UP Pucca & Kachha Bigha! */}
      {(() => {
        const u = convertAreaUnits(displayAreaM2, standard);
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              label="कदम / दूरी (Walk)"
              value={`${activeDistM.toFixed(1)} m`}
              hint={`${steps.toLocaleString('en-IN')} steps · ${(activeDistM * 3.28084).toFixed(0)} ft`}
              icon={<Footprints className="h-4 w-4" />}
              tone="sky"
            />
            <StatCard
              label="UP पक्का बीघा (Pucca)"
              value={`${u.puccaBigha.toFixed(2)} B`}
              hint={u.puccaLabel}
              icon={<Navigation className="h-4 w-4" />}
              tone="green"
            />
            <StatCard
              label="UP कच्चा बीघा (Kachha)"
              value={`${u.kachhaBigha.toFixed(2)} B`}
              hint={u.kachhaLabel}
              tone="amber"
            />
            <StatCard
              label="क्षेत्रफल (Area)"
              value={`${Math.round(displayAreaM2).toLocaleString('en-IN')} m²`}
              hint={`${u.acres.toFixed(3)} ac · ${elapsedSec}s`}
              icon={<Activity className="h-4 w-4" />}
              tone="default"
            />
          </div>
        );
      })()}

      {/* FINAL WALK-OVER SUMMARY BANNER — BOTH UP Pucca & Kachha Bigha! */}
      {walkSummary && (() => {
        const up = convertAreaUnits(walkSummary.areaM2, standard);
        return (
          <div className="rounded-2xl border-2 border-[#059669] bg-[#ECFDF5] p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div>
              <div className="text-[10px] font-bold text-[#065F46] uppercase">कदम (Steps)</div>
              <div className="text-xl font-black text-[#0A2F1F] tabular-nums">{walkSummary.steps}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#065F46] uppercase">दूरी (Distance)</div>
              <div className="text-xl font-black text-[#0A2F1F] tabular-nums">{walkSummary.distanceM} m</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#065F46] uppercase">UP पक्का बीघा</div>
              <div className="text-lg font-black text-[#059669] tabular-nums">{up.puccaBigha.toFixed(2)} B</div>
              <div className="text-[10px] text-[#065F46]">{up.puccaLabel}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#92400E] uppercase">UP कच्चा बीघा</div>
              <div className="text-lg font-black text-[#D97706] tabular-nums">{up.kachhaBigha.toFixed(2)} B</div>
              <div className="text-[10px] text-[#92400E]">{up.kachhaLabel}</div>
            </div>
            <div className="col-span-2 sm:col-span-1 flex flex-col justify-center">
              <div className="text-[10px] font-bold text-[#065F46]">Area</div>
              <div className="text-sm font-extrabold text-[#0A2F1F] tabular-nums">{Math.round(walkSummary.areaM2).toLocaleString('en-IN')} m²</div>
              <div className="text-[10px] text-[#46574E]">{walkSummary.acres.toFixed(3)} Acre</div>
            </div>
          </div>
        );
      })()}

      {/* PEDOMETER CALIBRATION + ALGORITHM CONTROLS */}
      <SectionCard
        title="Smartwatch Step-Counting Calibration & Sensor Fusion"
        subtitle="Calibrate height for exact stride length — uses low-pass EMA gravity removal + 5-sample smoothing + 320 ms peak cooldown"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs items-end">
          <div>
            <label className="font-bold">Walker Height (cm)</label>
            <input
              type="number"
              min={120}
              max={220}
              value={heightCm}
              onChange={(e) => setHeightCm(Number(e.target.value) || 170)}
              className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="font-bold">Step Peak Threshold ({stepThreshold})</label>
            <input
              type="range"
              min={0.6}
              max={2.4}
              step={0.05}
              value={stepThreshold}
              onChange={(e) => setStepThreshold(Number(e.target.value))}
              className="mt-2 w-full accent-[#059669]"
            />
          </div>
          <div>
            <label className="font-bold">Distance Source</label>
            <select value={distanceSource} onChange={(e) => setDistanceSource(e.target.value as typeof distanceSource)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold">
              <option value="fused">Fused (Watch + GPS)</option>
              <option value="steps">Steps Only (Indoor/No GPS)</option>
              <option value="gps">GPS Only</option>
            </select>
          </div>
          <div>
            <label className="font-bold">Regional Bigha Standard</label>
            <select value={standard} onChange={(e) => setStandard(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold">
              {Object.keys(BIGHA_STANDARDS).map((k) => <option key={k}>{k}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <div className="text-[10px] font-bold text-[#5B6D62]">Desktop / Calibration Test:</div>
            <div className="flex gap-1.5">
              <button onClick={() => setSteps((s) => s + 1)} className="flex-1 rounded-lg bg-[#ECF1EC] hover:bg-[#DCE4DC] py-2 font-bold text-[#0A2F1F]">
                +1 Step
              </button>
              <button onClick={() => setSteps((s) => s + 10)} className="flex-1 rounded-lg bg-[#059669] hover:bg-[#047857] py-2 font-bold text-white">
                +10
              </button>
            </div>
          </div>
        </div>
        {sensorState === 'active' && (
          <div className="mt-3 text-[11px] font-semibold text-[#065F46]">
            Live Accelerometer Bounce Signal: <strong>{lastSignal} m/s²</strong> (step counts every time peak crosses {stepThreshold} m/s² with ≥320 ms spacing)
          </div>
        )}
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard title="Live Route Polyline & Trip Controls" subtitle="Every stop/trip is saved directly to GeoPulse SQLite with weather enrichment" className="lg:col-span-7">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3 text-xs">
            <input value={tripLabel} onChange={(e) => setTripLabel(e.target.value)} placeholder="Trip / Field label" className="sm:col-span-2 rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold">
              <option value="boundary_walk">Medh Boundary Walk</option>
              <option value="field_visit">Field Walk</option>
              <option value="tractor_pass">Tractor Pass</option>
              <option value="mandi_trip">Mandi Trip</option>
            </select>
          </div>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-[240px] sm:h-[260px] rounded-xl border border-[#C7D3C7] bg-[#163020]">
            <defs>
              <pattern id="gpDistGrid" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="0.3" />
              </pattern>
            </defs>
            <rect width="100" height="100" fill="#163020" />
            <rect width="100" height="100" fill="url(#gpDistGrid)" />
            {polyPoints && track.length >= 3 && (
              <polygon points={polyPoints} fill="rgba(16,185,129,0.22)" stroke="#34D399" strokeWidth="1" />
            )}
            {polyPoints && <polyline points={polyPoints} fill="none" stroke="#38BDF8" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />}
            {track.length === 0 && (
              <text x="50" y="50" textAnchor="middle" fill="#A7F3D0" fontSize="3.4" fontWeight="600">
                Start Live Walk Tracking or use +1/+10 Step Test to preview metrics
              </text>
            )}
          </svg>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {(['gpx', 'geojson', 'csv'] as const).map((fmt) => (
              <a key={fmt} href={`${API}/export/${fmt}`} className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] hover:bg-[#ECF1EC] px-3 py-1.5 font-bold uppercase text-[#0A2F1F]">
                <Download className="h-3.5 w-3.5" /> Export {fmt}
              </a>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="GeoPulse Recent Trips & Stays" right={<button onClick={loadTimeline} className="text-xs font-bold text-[#059669]">Refresh</button>} className="lg:col-span-5">
          {!timeline || timeline.segments.length === 0 ? (
            <p className="text-xs text-[#5B6D62] py-10 text-center">No GeoPulse trips saved yet.</p>
          ) : (
            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1 text-xs">
              {timeline.segments.slice(0, 12).map((s, idx) => (
                <div key={idx} className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${s.type === 'trip' ? 'bg-[#F0F9FF] border-[#BAE6FD]' : 'bg-[#ECFDF5] border-[#A7F3D0]'}`}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge variant={s.type === 'trip' ? 'info' : 'good'}>{s.type}</StatusBadge>
                      <span className="font-bold text-[#0A2F1F] truncate">{s.title}</span>
                    </div>
                    <div className="text-[10px] text-[#5B6D62] mt-0.5 truncate">{new Date(s.startAt).toLocaleString()} {s.weatherNote ? `· ${s.weatherNote}` : ''}</div>
                  </div>
                  <div className="font-extrabold tabular-nums shrink-0 text-[#0A2F1F]">
                    {s.type === 'trip' ? `${s.distanceM} m` : `${s.pointsCount} pt`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
};
