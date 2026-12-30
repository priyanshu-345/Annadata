import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Camera,
  Compass,
  Footprints,
  Grid,
  MapPin,
  MousePointerClick,
  Navigation,
  Printer,
  RotateCcw,
  Save,
  StopCircle,
  Trash2,
  Undo2,
} from 'lucide-react';
import { InteractiveSatelliteMap, LatLngPoint } from './InteractiveSatelliteMap';
import { UserGpsPicker, useUserGps } from './UserGpsPicker';
import { convertAreaUnits } from '../utils/landUnits';
import { SectionCard, StatCard, StatusBadge } from './ui';
import { API_BASE_URL } from '../config/apiBase';

interface SavedField {
  id: string;
  name: string;
  village: string;
  crop: string;
  method: string;
  bigha_standard: string;
  sq_meters: number;
  acres: number;
  hectares: number;
  bigha: number;
  perimeter_m: number;
  plots_division: number;
  centroid_lat: number;
  centroid_lng: number;
  points: LatLngPoint[];
  created_at: string;
}

const EARTH_RADIUS_M = 6378137.0;
const API = `${API_BASE_URL}/api/geopulse`;

const BIGHA_STANDARDS: Record<string, { sqm: number; sub: string; per: number }> = {
  'UP Pucca Bigha': { sqm: 2529.285264, sub: 'Biswa', per: 20 },
  'UP Kachha Bigha': { sqm: 843.095, sub: 'Biswa', per: 20 },
  'Rajasthan / MP Bigha': { sqm: 2529.285264, sub: 'Biswa', per: 20 },
  'Bihar / Jharkhand Bigha': { sqm: 2529.285264, sub: 'Katha', per: 20 },
  'Punjab / Haryana (Killa)': { sqm: 4046.856422, sub: 'Kanal', per: 8 },
  'Gujarat Bigha': { sqm: 1618.742569, sub: 'Guntha', per: 16 },
  'West Bengal / Assam Bigha': { sqm: 1337.803776, sub: 'Katha', per: 20 },
  'Maharashtra (Guntha)': { sqm: 101.17141, sub: 'm²', per: 101 },
};

const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

function computeDistanceBetween(p1: LatLngPoint, p2: LatLngPoint): number {
  const lat1 = toRad(p1.lat);
  const lat2 = toRad(p2.lat);
  const dLat = lat2 - lat1;
  const dLng = toRad(p2.lng - p1.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, a)));
}

function computeBearingDeg(from: LatLngPoint, to: LatLngPoint): number {
  const y = Math.sin(toRad(to.lng - from.lng)) * Math.cos(toRad(to.lat));
  const x =
    Math.cos(toRad(from.lat)) * Math.sin(toRad(to.lat)) -
    Math.sin(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.cos(toRad(to.lng - from.lng));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function bearingToCompass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function computeArea(path: LatLngPoint[]): number {
  if (path.length < 3) return 0;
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
  return Math.abs(total * EARTH_RADIUS_M * EARTH_RADIUS_M);
}

export const SmartLandMapper: React.FC = () => {
  const { userGps, setUserGps } = useUserGps();
  const navigate = useNavigate();
  const watchRef = useRef<number | null>(null);
  const arVideoRef = useRef<HTMLVideoElement | null>(null);
  const arStreamRef = useRef<MediaStream | null>(null);

  // Method: Option C (BOTH Map Drawing AND Live GPS Walking + Live AR Edge Scanner!)
  const [method, setMethod] = useState<'map_draw' | 'gps_walk'>('map_draw');
  const [arScannerOpen, setArScannerOpen] = useState<boolean>(false);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>(
    userGps ? { lat: userGps.lat, lng: userGps.lng } : { lat: 26.8467, lng: 80.9462 }
  );
  const [zoom, setZoom] = useState<number>(18);
  const [points, setPoints] = useState<LatLngPoint[]>([]);
  const [walking, setWalking] = useState<boolean>(false);
  const [liveCursor, setLiveCursor] = useState<LatLngPoint | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('Step 1: Search your village or tap Live GPS above. Step 2: Click your field corners on the Google Satellite map!');

  const [standard, setStandard] = useState<string>('UP Pucca Bigha');
  const [fieldName, setFieldName] = useState<string>('My Wheat Field');
  const [village, setVillage] = useState<string>('');
  const [crop, setCrop] = useState<string>('Wheat');
  const [plotDivisions, setPlotDivisions] = useState<number>(1);
  const [savedFields, setSavedFields] = useState<SavedField[]>([]);
  const [navTarget, setNavTarget] = useState<SavedField | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 4000);
  };

  const loadFields = () => {
    fetch(`${API}/fields`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.fields) setSavedFields(d.fields); })
      .catch(() => {});
  };

  useEffect(() => {
    loadFields();
    return () => {
      if (watchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchRef.current);
      }
      if (arStreamRef.current) {
        arStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (arScannerOpen && arVideoRef.current && arStreamRef.current) {
      arVideoRef.current.srcObject = arStreamRef.current;
      arVideoRef.current.play().catch(() => {});
    }
  }, [arScannerOpen]);

  const stopArScanner = () => {
    if (arStreamRef.current) {
      arStreamRef.current.getTracks().forEach((tr) => tr.stop());
      arStreamRef.current = null;
    }
    setArScannerOpen(false);
  };

  const toggleArWalkScanner = async () => {
    if (arScannerOpen) {
      stopArScanner();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatusMsg('Camera API unavailable — live GPS walking still works on the map!');
      if (!walking) startWalking();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      arStreamRef.current = stream;
      setArScannerOpen(true);
      if (!walking) startWalking();
    } catch {
      setStatusMsg('Camera permission denied — continuing with GPS walking map.');
      if (!walking) startWalking();
    }
  };

  useEffect(() => {
    if (userGps) {
      setMapCenter({ lat: userGps.lat, lng: userGps.lng });
      if (!village && userGps.label) setVillage(userGps.label);
    }
  }, [userGps?.lat, userGps?.lng]);

  // Real-time Spherical Geometry calculations
  const sideLengthsM = useMemo(() => {
    if (points.length < 2) return [];
    const lens: number[] = [];
    for (let i = 0; i < points.length; i++) {
      if (points.length < 3 && i === points.length - 1) break;
      lens.push(computeDistanceBetween(points[i], points[(i + 1) % points.length]));
    }
    return lens;
  }, [points]);

  const edgeLabels = sideLengthsM.map((m) => `${m.toFixed(1)} m`);
  const perimeterM = sideLengthsM.reduce((a, b) => a + b, 0);
  const sqMeters = points.length >= 3 ? computeArea(points) : 0;
  const acres = sqMeters / 4046.856422;
  const hectares = sqMeters / 10000;
  const sqFeet = sqMeters * 10.7639104;
  const sqYards = sqMeters * 1.19599005;
  const std = BIGHA_STANDARDS[standard] || BIGHA_STANDARDS['UP Pucca Bigha'];
  const bigha = sqMeters / std.sqm;
  const totalBiswa = bigha * std.per; // Exact Biswa / Visha (बिसवा / वीशा)
  const wholeBigha = Math.floor(bigha);
  const subUnits = Math.round((bigha - wholeBigha) * std.per);

  const centroid = useMemo(() => {
    if (points.length === 0) return null;
    return {
      lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
      lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
    };
  }, [points]);

  // Live GPS Walking Boundary Capture
  const startWalking = () => {
    if (!navigator.geolocation) {
      setStatusMsg('GPS not available on this device/browser. Switch to Map Drawing to tap corners!');
      return;
    }
    setMethod('gps_walk');
    setWalking(true);
    setPoints([]);
    setStatusMsg('GPS Walking ACTIVE — walk slowly along your field medh! Accuracy & corners trace live.');
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const pt: LatLngPoint = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          acc: Number(pos.coords.accuracy.toFixed(1)),
        };
        setLiveCursor(pt);
        setMapCenter({ lat: pt.lat, lng: pt.lng });
        setUserGps({
          lat: pt.lat,
          lng: pt.lng,
          label: `Live GPS (±${pt.acc} m)`,
          source: 'gps',
          accuracyM: pt.acc,
          updatedAt: new Date().toISOString(),
        });
        setPoints((prev) => {
          if (prev.length === 0) return [pt];
          const d = computeDistanceBetween(prev[prev.length - 1], pt);
          return d >= 2.2 ? [...prev, pt] : prev;
        });
        setStatusMsg(`Walking ±${pt.acc} m · ${pt.lat}, ${pt.lng}`);
      },
      (err) => {
        setStatusMsg(`GPS Error: ${err.message}`);
        setWalking(false);
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 12000 }
    );
  };

  const stopWalking = () => {
    if (watchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    setWalking(false);
    setStatusMsg('Boundary walk complete — drag any corner marker on the Satellite map to fine-tune.');
  };

  const saveFieldRecord = async () => {
    if (points.length < 3 || !centroid) {
      notify('Select at least 3 corners to save a field polygon!');
      return;
    }
    const res = await fetch(`${API}/fields`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: fieldName.trim() || 'My Field',
        village: village.trim(),
        crop,
        method,
        bighaStandard: standard,
        sqMeters,
        acres,
        hectares,
        bigha,
        perimeterM,
        plotsDivision: plotDivisions,
        centroidLat: centroid.lat,
        centroidLng: centroid.lng,
        points,
      }),
    });
    if (res.ok) {
      loadFields();
      notify(`Saved "${fieldName}" (${bigha.toFixed(3)} ${standard} · ${acres.toFixed(3)} acres) to SQLite!`);
    }
  };

  // Live navigation arrow from current GPS to selected saved field
  const navInfo = useMemo(() => {
    if (!navTarget || !userGps) return null;
    const from = { lat: userGps.lat, lng: userGps.lng };
    const to = { lat: navTarget.centroid_lat, lng: navTarget.centroid_lng };
    const dM = computeDistanceBetween(from, to);
    const brg = computeBearingDeg(from, to);
    return { distM: dM, bearing: Math.round(brg), compass: bearingToCompass(brg) };
  }, [navTarget, userGps]);

  return (
    <div className="space-y-5">
      {/* Step 1: Village / Location Search */}
      <UserGpsPicker
        value={userGps}
        onSelect={(loc) => {
          setUserGps(loc);
          setMapCenter({ lat: loc.lat, lng: loc.lng });
          setZoom(18);
          setStatusMsg(`Map centered on ${loc.label}. Click corners on the Satellite map or start GPS Walking!`);
        }}
        onClear={() => setUserGps(null)}
        compact
        title="Step 1: Search Village / Town or Use Live GPS Location"
      />

      {toast && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-bold text-[#065F46]">
          {toast}
        </div>
      )}

      {/* Method Switcher (Option C: BOTH Map Drawing + GPS Walking) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white border border-[#DCE4DC] p-2">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => { stopWalking(); setMethod('map_draw'); }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${method === 'map_draw' ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'}`}
          >
            <MousePointerClick className="h-4 w-4" /> Method 1: Tap Corners on Google Map
          </button>
          <button
            onClick={() => (walking ? stopWalking() : startWalking())}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${walking ? 'bg-[#DC2626] text-white' : method === 'gps_walk' ? 'bg-[#059669] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'}`}
          >
            <Footprints className="h-4 w-4" /> {walking ? 'Stop GPS Walking' : 'Method 2: Live GPS Walking Boundary'}
          </button>
          <button
            onClick={toggleArWalkScanner}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${arScannerOpen ? 'bg-[#0284C7] text-white' : 'bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] hover:bg-[#FEF3C7]'}`}
          >
            <Camera className="h-4 w-4" /> {arScannerOpen ? 'Close Live Edge Scanner' : 'Live AR Camera + Walk Scanner'}
          </button>
        </div>
        <div className="flex gap-1.5">
          <button
            disabled={points.length === 0}
            onClick={() => setPoints((p) => p.slice(0, -1))}
            className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] disabled:opacity-40 px-3 py-2 text-xs font-bold"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            onClick={() => { stopWalking(); setPoints([]); }}
            className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] px-3 py-2 text-xs font-bold"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
        </div>
      </div>

      {/* Live Area & Perimeter KPI Cards — BOTH UP Pucca & Kachha Bigha! */}
      {(() => {
        const up = convertAreaUnits(sqMeters, standard);
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              label="UP पक्का बीघा (Pucca)"
              value={`${up.puccaBigha.toFixed(2)} B`}
              hint={up.puccaLabel}
              tone="green"
            />
            <StatCard
              label="UP कच्चा बीघा (Kachha)"
              value={`${up.kachhaBigha.toFixed(2)} B`}
              hint={up.kachhaLabel}
              tone="amber"
            />
            <StatCard
              label="एकड़ / वर्ग मीटर"
              value={`${acres.toFixed(3)} ac`}
              hint={`${Math.round(sqMeters).toLocaleString('en-IN')} m² · ${hectares.toFixed(3)} ha`}
              tone="sky"
            />
            <StatCard
              label="मेड़ की दूरी (Distance)"
              value={`${perimeterM.toFixed(1)} m`}
              hint={`${points.length} pins · ${(perimeterM * 3.28084).toFixed(0)} ft`}
              tone="default"
            />
          </div>
        );
      })()}

      {/* Live AR Camera + GPS Edge Walking Scanner Overlay */}
      {arScannerOpen && (
        <div className="relative rounded-2xl overflow-hidden border-2 border-[#059669] bg-black shadow-2xl">
          <video ref={arVideoRef} autoPlay playsInline muted className="w-full h-[320px] object-cover block" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-36 w-56 rounded-2xl border-2 border-dashed border-[#FBBF24]/90" />
          </div>
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <span className="rounded-full bg-black/75 px-3 py-1 text-[11px] font-extrabold text-emerald-300 inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${walking ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              {walking ? 'LIVE EDGE SCANNER ACTIVE' : 'PAUSED'} · {points.length} Corners
            </span>
            <button onClick={() => { stopWalking(); stopArScanner(); }} className="rounded-full bg-[#DC2626] p-2 text-white shadow"><StopCircle className="h-4 w-4" /></button>
          </div>
          {(() => {
            const up = convertAreaUnits(sqMeters, standard);
            return (
              <div className="absolute bottom-3 inset-x-3 grid grid-cols-3 gap-2 text-center text-white tabular-nums">
                <div className="rounded-xl bg-black/75 backdrop-blur p-2"><div className="text-[10px] text-emerald-300">UP पक्का</div><div className="text-base font-extrabold">{up.puccaBigha.toFixed(2)} B</div></div>
                <div className="rounded-xl bg-black/75 backdrop-blur p-2"><div className="text-[10px] text-[#FBBF24]">UP कच्चा</div><div className="text-base font-extrabold text-[#FBBF24]">{up.kachhaBigha.toFixed(2)} B</div></div>
                <div className="rounded-xl bg-black/75 backdrop-blur p-2"><div className="text-[10px] text-sky-300">दूरी</div><div className="text-base font-extrabold">{perimeterM.toFixed(1)} m</div></div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Step 2 & 3: Interactive Google Satellite Map + Polygon */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-2">
          <InteractiveSatelliteMap
            center={mapCenter}
            onCenterChange={setMapCenter}
            zoom={zoom}
            onZoomChange={setZoom}
            points={points}
            onAddPoint={method === 'map_draw' ? (pt) => setPoints((prev) => [...prev, pt]) : undefined}
            onMovePoint={(idx, pt) => setPoints((prev) => prev.map((x, i) => (i === idx ? pt : x)))}
            closedPolygon
            edgeLabels={edgeLabels}
            drawEnabled={method === 'map_draw'}
            liveCursor={liveCursor}
            height={470}
            savedOverlays={savedFields.map((f) => ({ id: f.id, name: f.name, points: f.points }))}
            onSelectCenter={() => {
              if (userGps) {
                setMapCenter({ lat: userGps.lat, lng: userGps.lng });
                setZoom(19);
              }
            }}
          />
          <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-[11px] font-semibold text-[#92400E]">
            <strong>Status:</strong> {statusMsg} · <strong>Accuracy Note:</strong> Mobile GPS can drift a few meters near trees/buildings. Satellite boundary drawing is NOT a replacement for official RTK/patwari land surveying.
          </div>
        </div>

        {/* Right Panel: Save Record, Plot Division, 3D & PDF */}
        <div className="lg:col-span-4 space-y-4">
          <SectionCard title="Save Land Record & Unit Settings" subtitle="Multiple fields saved in SQLite">
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold">Field / Farm Name</label>
                <input value={fieldName} onChange={(e) => setFieldName(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2 font-semibold" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold">Village / Area</label>
                  <input value={village} onChange={(e) => setVillage(e.target.value)} placeholder="Village name" className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-semibold" />
                </div>
                <div>
                  <label className="font-bold">Crop</label>
                  <input value={crop} onChange={(e) => setCrop(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-semibold" />
                </div>
              </div>
              <div>
                <label className="font-bold">Regional Bigha Standard</label>
                <select value={standard} onChange={(e) => setStandard(e.target.value)} className="mt-1 w-full rounded-lg border border-[#059669] bg-[#ECFDF5] px-3 py-2 font-bold text-[#0A2F1F]">
                  {Object.keys(BIGHA_STANDARDS).map((k) => <option key={k}>{k}</option>)}
                </select>
              </div>
              <div>
                <div className="flex justify-between mb-1"><label className="font-bold inline-flex items-center gap-1"><Grid className="h-3.5 w-3.5 text-[#059669]" /> Smart Plot Division</label><strong>{plotDivisions} sub-plot(s)</strong></div>
                <input type="range" min="1" max="8" value={plotDivisions} onChange={(e) => setPlotDivisions(Number(e.target.value))} className="w-full accent-[#059669]" />
                {sqMeters > 0 && plotDivisions > 1 && (
                  <div className="mt-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] p-2 text-[11px] font-bold text-[#075985] tabular-nums">
                    Each Plot (1/{plotDivisions}): {(bigha / plotDivisions).toFixed(3)} Bigha ({(totalBiswa / plotDivisions).toFixed(2)} Visha) · {(acres / plotDivisions).toFixed(3)} ac · {Math.round(sqMeters / plotDivisions)} m²
                  </div>
                )}
              </div>
              <button onClick={saveFieldRecord} disabled={points.length < 3} className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-40 py-2.5 font-extrabold text-white shadow">
                <Save className="h-4 w-4" /> Save Field Boundary
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => navigate('/view')} className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#0A2F1F] py-2 font-bold text-white">
                  <Box className="h-3.5 w-3.5 text-[#FBBF24]" /> 3D View
                </button>
                <button onClick={() => window.print()} className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] py-2 font-bold text-[#0A2F1F]">
                  <Printer className="h-3.5 w-3.5" /> PDF Report
                </button>
              </div>
            </div>
          </SectionCard>

          {/* GPS Field Navigation Helper */}
          {navTarget && navInfo && (
            <SectionCard title={`GPS Navigation → ${navTarget.name}`} right={<Compass className="h-4 w-4 text-[#0284C7]" />}>
              <div className="rounded-xl bg-[#0D2419] text-white p-3.5 text-center tabular-nums">
                <div className="text-2xl font-extrabold text-[#FBBF24]">{navInfo.distM >= 1000 ? `${(navInfo.distM / 1000).toFixed(2)} km` : `${Math.round(navInfo.distM)} m`}</div>
                <div className="text-xs text-emerald-200 mt-1">Bearing: <strong>{navInfo.bearing}° ({navInfo.compass})</strong> from your current GPS</div>
              </div>
            </SectionCard>
          )}
        </div>
      </div>

      {/* Step 5 & 6: Saved Fields List + Corner Coordinate Table (Printed nicely for PDF!) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard title={`Saved Farm Boundaries (${savedFields.length})`} subtitle="Click View to load polygon on map, or Navigate to get bearing & distance" className="lg:col-span-7">
          {savedFields.length === 0 ? (
            <p className="text-xs text-[#5B6D62] py-6 text-center">No fields saved yet. Draw corners on the Google Satellite map above and click <strong>Save Field Boundary</strong>.</p>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1 text-xs">
              {savedFields.map((f) => (
                <div key={f.id} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-[#0A2F1F]">{f.name} <StatusBadge variant="info">{f.crop || 'Plot'}</StatusBadge></div>
                    <div className="text-[11px] text-[#5B6D62] tabular-nums">
                      {f.bigha.toFixed(3)} {f.bigha_standard} ({(f.bigha * (BIGHA_STANDARDS[f.bigha_standard]?.per || 20)).toFixed(2)} Visha) · {f.acres.toFixed(3)} ac · {f.sq_meters} m² · Perim {f.perimeter_m} m
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => { setPoints(f.points); setMapCenter({ lat: f.centroid_lat, lng: f.centroid_lng }); setFieldName(f.name); setPlotDivisions(f.plots_division); setZoom(18); }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      <MapPin className="h-3 w-3" /> Map
                    </button>
                    <button
                      onClick={() => setNavTarget(f)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0284C7] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      <Navigation className="h-3 w-3" /> Navigate
                    </button>
                    <button
                      onClick={async () => { await fetch(`${API}/fields/${f.id}`, { method: 'DELETE' }); loadFields(); }}
                      className="text-[#7C8B81] hover:text-[#DC2626] p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Polygon Corner Coordinates & Side Lengths" subtitle="Included in printable PDF Land Measurement Report" className="lg:col-span-5">
          {points.length === 0 ? (
            <p className="text-xs text-[#5B6D62] py-6 text-center">No corners selected yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-[260px] text-xs tabular-nums">
              <table className="w-full">
                <thead className="bg-[#ECF1EC] text-[#3F5146]">
                  <tr>
                    <th className="p-2 text-left">Corner</th>
                    <th className="p-2 text-right">Lat</th>
                    <th className="p-2 text-right">Lng</th>
                    <th className="p-2 text-right">Side m</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECF1EC]">
                  {points.map((p, idx) => (
                    <tr key={idx}>
                      <td className="p-2 font-extrabold text-[#0A2F1F]">P{idx + 1}</td>
                      <td className="p-2 text-right">{p.lat.toFixed(6)}</td>
                      <td className="p-2 text-right">{p.lng.toFixed(6)}</td>
                      <td className="p-2 text-right font-bold text-[#059669]">{sideLengthsM[idx] ? `${sideLengthsM[idx].toFixed(1)} m` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
};
