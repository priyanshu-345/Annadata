import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Compass,
  Crosshair,
  Map as MapIcon,
  MapPin,
  Navigation,
  RotateCcw,
  Ruler,
  Save,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserGpsPicker, useUserGps } from '../components/UserGpsPicker';
import { GeoPulseDistanceTracker } from '../components/GeoPulseDistanceTracker';
import { InteractiveSatelliteMap, LatLngPoint } from '../components/InteractiveSatelliteMap';
import { FieldPolygon3dView } from '../components/FieldPolygon3dView';
import { convertAreaUnits } from '../utils/landUnits';
import { PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { API_BASE_URL } from '../config/apiBase';

interface Coord extends LatLngPoint {}

type ActiveScreen = 'map' | 'view_3d' | 'area_gps' | 'distance_gps' | 'manual_area' | 'manual_distance';

const EARTH_RADIUS_M = 6378137.0;
const BIGHA_SQM: Record<string, { sqm: number; subName: string; subPerBigha: number }> = {
  'UP Pucca Bigha': { sqm: 2529.285264, subName: 'Biswa', subPerBigha: 20 },
  'UP Kachha Bigha': { sqm: 843.095, subName: 'Biswa', subPerBigha: 20 },
  'Rajasthan / MP Bigha': { sqm: 2529.285264, subName: 'Biswa', subPerBigha: 20 },
  'Bihar / Jharkhand Bigha': { sqm: 2529.285264, subName: 'Katha', subPerBigha: 20 },
  'Punjab / Haryana (Killa)': { sqm: 4046.856422, subName: 'Kanal', subPerBigha: 8 },
  'Gujarat Bigha': { sqm: 1618.742569, subName: 'Guntha', subPerBigha: 16 },
  'West Bengal / Assam Bigha': { sqm: 1337.803776, subName: 'Katha', subPerBigha: 20 },
  'Maharashtra (Guntha)': { sqm: 101.17141, subName: 'Sq.m', subPerBigha: 101 },
};

const toRad = (deg: number) => (deg * Math.PI) / 180;

function computeDistanceBetween(p1: Coord, p2: Coord): number {
  const lat1 = toRad(p1.lat);
  const lat2 = toRad(p2.lat);
  const dLat = lat2 - lat1;
  const dLng = toRad(p2.lng - p1.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, a)));
}

function computeArea(path: Coord[]): number {
  if (path.length < 3) return 0;
  let total = 0;
  const prev = path[path.length - 1];
  let prevTanLat = Math.tan((Math.PI / 2 - toRad(prev.lat)) / 2);
  let prevLng = toRad(prev.lng);
  for (const point of path) {
    const tanLat = Math.tan((Math.PI / 2 - toRad(point.lat)) / 2);
    const lng = toRad(point.lng);
    const dLng = lng - prevLng;
    total += 2 * Math.atan2(tanLat * prevTanLat * Math.sin(dLng), 1 + tanLat * prevTanLat * Math.cos(dLng));
    prevTanLat = tanLat;
    prevLng = lng;
  }
  return Math.abs(total * EARTH_RADIUS_M * EARTH_RADIUS_M);
}

function computeEdgeLengths(path: Coord[], closed: boolean): number[] {
  if (path.length < 2) return [];
  const edges: number[] = [];
  const limit = closed && path.length >= 3 ? path.length : path.length - 1;
  for (let i = 0; i < limit; i++) {
    edges.push(computeDistanceBetween(path[i], path[(i + 1) % path.length]));
  }
  return edges;
}

export const GpsFieldsMeasurePage: React.FC = () => {
  const { userGps, setUserGps } = useUserGps();
  const { activeFarm, updateFarm, t } = useApp();
  const navigate = useNavigate();

  const [screen, setScreen] = useState<ActiveScreen>('map');
  const [modalMode, setModalMode] = useState<'area' | 'distance' | null>(null);
  const [drawMode, setDrawMode] = useState<'polygon' | 'distance_path'>('polygon');
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>(() =>
    userGps ? { lat: userGps.lat, lng: userGps.lng } : { lat: 26.8467, lng: 80.9462 }
  );
  const [mapZoom, setMapZoom] = useState<number>(18);
  const [standard, setStandard] = useState<string>('UP Pucca Bigha');
  const [statusMsg, setStatusMsg] = useState<string>('Zoom onto your field on Google Satellite & tap its corners (NO walking needed!) — then open Instant 3D Field View.');
  const [locLoading, setLocLoading] = useState(false);

  const [areaPositions, setAreaPositions] = useState<Coord[]>([]);
  const [lastAreaPos, setLastAreaPos] = useState<Coord | null>(null);
  const [computedAreaM2, setComputedAreaM2] = useState<number | null>(null);

  const [pos1, setPos1] = useState<Coord | null>(null);
  const [pos2, setPos2] = useState<Coord | null>(null);
  const [computedDistM, setComputedDistM] = useState<number | null>(null);

  const [plotName, setPlotName] = useState('My Satellite Field');
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const fetchRealGps = (onDone: (c: Coord) => void) => {
    if (!navigator.geolocation) {
      setStatusMsg('Geolocation is not supported in this browser. Search your village above and draw corners directly on Google Satellite!');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocLoading(false);
        const c: Coord = {
          lat: Number(p.coords.latitude.toFixed(6)),
          lng: Number(p.coords.longitude.toFixed(6)),
          acc: Number(p.coords.accuracy.toFixed(1)),
        };
        setUserGps({
          lat: c.lat,
          lng: c.lng,
          label: `Live GPS (±${c.acc ?? 5} m)`,
          source: 'gps',
          accuracyM: c.acc,
          updatedAt: new Date().toISOString(),
        });
        setMapCenter({ lat: c.lat, lng: c.lng });
        setMapZoom(19);
        setStatusMsg(`GPS locked: ${c.lat}, ${c.lng} (±${c.acc} m)`);
        onDone(c);
      },
      (err) => {
        setLocLoading(false);
        setStatusMsg(`GPS error: ${err.message}. Search your village above and tap corners on Google Satellite.`);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );
  };

  const activeStd = BIGHA_SQM[standard] || BIGHA_SQM['UP Pucca Bigha'];
  const edgeLengthsM = useMemo(
    () => computeEdgeLengths(areaPositions, drawMode === 'polygon'),
    [areaPositions, drawMode]
  );
  const totalPathM = edgeLengthsM.reduce((a, b) => a + b, 0);
  const areaSqM = drawMode === 'polygon' ? computedAreaM2 ?? (areaPositions.length >= 3 ? computeArea(areaPositions) : 0) : 0;
  const perimM = drawMode === 'polygon' ? totalPathM : 0;
  const bighaVal = areaSqM / activeStd.sqm;
  const wholeBigha = Math.floor(bighaVal);
  const subUnits = Math.round((bighaVal - wholeBigha) * activeStd.subPerBigha);
  const acresVal = areaSqM / 4046.856422;
  const hectaresVal = areaSqM / 10000;
  const sqFeetVal = areaSqM * 10.7639104;
  const sqYardsVal = areaSqM * 1.19599005;

  const distM =
    drawMode === 'distance_path' && totalPathM > 0
      ? totalPathM
      : computedDistM ?? (pos1 && pos2 ? computeDistanceBetween(pos1, pos2) : 0);

  const edgeLabels = useMemo(
    () => edgeLengthsM.map((m) => `${m.toFixed(1)} m`),
    [edgeLengthsM]
  );

  const handleSatAddPoint = (p: LatLngPoint) => {
    setAreaPositions((prev) => {
      const next = [...prev, p];
      setLastAreaPos(p);
      if (drawMode === 'polygon' && next.length >= 3) {
        setComputedAreaM2(computeArea(next));
      }
      return next;
    });
  };

  const handleSatMovePoint = (idx: number, p: LatLngPoint) => {
    setAreaPositions((prev) => {
      const next = prev.map((pt, i) => (i === idx ? p : pt));
      if (drawMode === 'polygon' && next.length >= 3) {
        setComputedAreaM2(computeArea(next));
      }
      return next;
    });
  };

  const sendToGeoPulse = async () => {
    const target = lastAreaPos || pos1 || (userGps ? { lat: userGps.lat, lng: userGps.lng } : null);
    if (!target) return;
    await fetch(`${API_BASE_URL}/api/geopulse/points`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: target.lat,
        lng: target.lng,
        accuracyM: target.acc ?? null,
        label: plotName.trim() || 'Measured Field',
        category: 'field_boundary',
        source: 'gps_fields_measure',
        enrichWeather: true,
      }),
    }).catch(() => {});
    notify('Sent field pin to GeoPulse Timeline!');
  };

  const saveFieldArea = async () => {
    if (areaSqM <= 0 || areaPositions.length < 3) return;
    await fetch(`${API_BASE_URL}/api/land/measurements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: plotName.trim() || 'GPS Field Plot',
        standard,
        points: areaPositions,
        result: {
          sqMeters: Number(areaSqM.toFixed(2)),
          acres: Number(acresVal.toFixed(4)),
          bigha: Number(bighaVal.toFixed(4)),
          perimeterM: Number(perimM.toFixed(2)),
          ratioLabel: `${wholeBigha} Bigha ${subUnits} ${activeStd.subName}`,
        },
      }),
    }).catch(() => {});
    updateFarm({ ...activeFarm, areaAcres: Number(acresVal.toFixed(3)) });
    notify(`Saved "${plotName}" (${wholeBigha} Bigha ${subUnits} ${activeStd.subName} · ${Math.round(areaSqM)} m²)!`);
  };

  const handleManualCanvasClick = (e: React.MouseEvent<SVGSVGElement>, isDistance: boolean) => {
    if (!userGps) {
      setStatusMsg('Choose your GPS location above first before placing manual pins.');
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    const dLat = 0.00055;
    const dLng = 0.0008 / Math.max(0.2, Math.cos(toRad(userGps.lat)));
    const pt: Coord = {
      lat: Number((userGps.lat + dLat - yPct * 2 * dLat).toFixed(6)),
      lng: Number((userGps.lng - dLng + xPct * 2 * dLng).toFixed(6)),
      acc: 1.0,
    };
    if (isDistance) {
      if (!pos1) { setPos1(pt); setComputedDistM(null); }
      else if (!pos2) { setPos2(pt); setComputedDistM(computeDistanceBetween(pos1, pt)); }
      else { setPos1(pt); setPos2(null); setComputedDistM(null); }
    } else {
      handleSatAddPoint(pt);
    }
  };

  const svgPoints = useMemo(() => {
    const src = screen === 'manual_distance' ? [pos1, pos2].filter(Boolean) as Coord[] : areaPositions;
    if (!userGps && src.length === 0) return [];
    const center = userGps || src[0];
    const dLat = 0.00055;
    const dLng = 0.0008 / Math.max(0.2, Math.cos(toRad(center.lat)));
    return src.map((p) => ({
      x: ((p.lng - (center.lng - dLng)) / (2 * dLng)) * 100,
      y: ((center.lat + dLat - p.lat) / (2 * dLat)) * 100,
    }));
  }, [areaPositions, pos1, pos2, screen, userGps]);

  return (
    <div className="space-y-5">
      <PageHeader
        moduleCode="Advanced GPS Fields Measure · Remote Google Satellite Drawing + Exact 3D Field Twin"
        title={t('GPS Fields Measure (No-Walk Edge Drawing + Live 3D View)', 'घर बैठे GPS खेत मापन (गूगल सैटेलाइट + तुरंत 3D खेत व्यू)')}
        subtitle="No need to walk into the field! Search your village, tap corners directly on Google Satellite imagery, drag pins to align exact medh, see every edge distance in meters/feet, and view your EXACT field shape in live 3D!"
        actions={<StatusBadge variant="good">WGS84 + Live 3D Extrusion</StatusBadge>}
      />

      <UserGpsPicker
        value={userGps}
        onSelect={(loc) => {
          setUserGps(loc);
          setMapCenter({ lat: loc.lat, lng: loc.lng });
          setMapZoom(18);
          setStatusMsg(`Google Satellite centered on ${loc.label}. Tap your field corners directly!`);
        }}
        onClear={() => {
          setUserGps(null);
          setAreaPositions([]);
          setPos1(null);
          setPos2(null);
          setComputedAreaM2(null);
          setComputedDistM(null);
        }}
        compact
        title="Search Your Village / Farm or Lock Current GPS"
      />

      {toast && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-bold text-[#065F46]">
          {toast}
        </div>
      )}

      {/* Navigation Pills */}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 border border-[#DCE4DC]">
        {[
          { id: 'map', label: '1. Draw Edges on Google Satellite' },
          { id: 'view_3d', label: `2. Exact 3D Field View ${areaPositions.length >= 3 ? '✓' : ''}` },
          { id: 'area_gps', label: '3. Walk GPS (AreaGPS)' },
          { id: 'distance_gps', label: '4. GeoPulse Live Track' },
          { id: 'manual_distance', label: '5. Quick 2-Pin Distance' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setScreen(tab.id as ActiveScreen)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${screen === tab.id ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Live Output KPIs — BOTH Pucca Bigha & Kachha Bigha shown together! */}
      {(() => {
        const u = convertAreaUnits(areaSqM, standard);
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              label="Pucca / Kachha Bigha"
              value={`${u.puccaBigha.toFixed(2)} P · ${u.kachhaBigha.toFixed(2)} K`}
              hint={`${u.puccaLabel} | ${u.kachhaLabel}`}
              icon={<Ruler className="h-4 w-4" />}
              tone="green"
            />
            <StatCard
              label="Area (m² / ft²)"
              value={`${Math.round(areaSqM).toLocaleString('en-IN')} m²`}
              hint={`${Math.round(sqFeetVal).toLocaleString('en-IN')} ft² · ${Math.round(sqYardsVal).toLocaleString('en-IN')} Gaj`}
              tone="sky"
            />
            <StatCard
              label={drawMode === 'distance_path' ? 'Total Path Distance' : 'Distance / Longest Edge'}
              value={`${(drawMode === 'distance_path' ? distM : Math.max(distM, ...edgeLengthsM, 0)).toFixed(2)} m`}
              hint={`${((drawMode === 'distance_path' ? distM : Math.max(distM, ...edgeLengthsM, 0)) * 3.28084).toFixed(1)} ft`}
              icon={<Navigation className="h-4 w-4" />}
              tone="amber"
            />
            <StatCard
              label="Perimeter / Acres"
              value={`${perimM.toFixed(1)} m`}
              hint={`${acresVal.toFixed(3)} ac · ${hectaresVal.toFixed(4)} ha`}
              icon={<Compass className="h-4 w-4" />}
              tone="default"
            />
          </div>
        );
      })()}

      {/* SCREEN 1: INTERACTIVE GOOGLE SATELLITE EDGE DRAWING (NO WALKING REQUIRED!) */}
      {screen === 'map' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white rounded-2xl border border-[#DCE4DC] p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setDrawMode('polygon')}
                className={`rounded-xl px-3 py-1.5 font-extrabold border ${drawMode === 'polygon' ? 'bg-[#059669] text-white border-[#059669]' : 'bg-white border-[#DCE4DC]'}`}
              >
                Area + Edges Mode
              </button>
              <button
                onClick={() => setDrawMode('distance_path')}
                className={`rounded-xl px-3 py-1.5 font-extrabold border ${drawMode === 'distance_path' ? 'bg-[#D97706] text-white border-[#D97706]' : 'bg-white border-[#DCE4DC]'}`}
              >
                Multi-Edge Distance Mode
              </button>
              <button
                onClick={() => {
                  setAreaPositions((prev) => {
                    const next = prev.slice(0, -1);
                    setComputedAreaM2(next.length >= 3 ? computeArea(next) : null);
                    return next;
                  });
                }}
                disabled={areaPositions.length === 0}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4DC] px-2.5 py-1.5 font-bold disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" /> Undo Pin
              </button>
              <button
                onClick={() => { setAreaPositions([]); setComputedAreaM2(null); setLastAreaPos(null); }}
                disabled={areaPositions.length === 0}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4DC] px-2.5 py-1.5 font-bold text-red-600 disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Clear ({areaPositions.length})
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => fetchRealGps(() => {})}
                className="inline-flex items-center gap-1 rounded-xl bg-[#0A2F1F] text-white px-3 py-1.5 font-bold"
              >
                <Crosshair className="h-3.5 w-3.5" /> {locLoading ? 'Locking…' : 'My GPS'}
              </button>
              <button
                onClick={() => setScreen('view_3d')}
                disabled={areaPositions.length < 3}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-40 text-white px-3.5 py-1.5 font-extrabold shadow"
              >
                <Box className="h-3.5 w-3.5" /> View Exact 3D Field ({areaPositions.length} corners)
              </button>
            </div>
          </div>

          <div className="rounded-2xl overflow-hidden border border-[#C7D3C7] shadow-lg">
            <InteractiveSatelliteMap
              center={mapCenter}
              onCenterChange={setMapCenter}
              zoom={mapZoom}
              onZoomChange={setMapZoom}
              points={areaPositions}
              onAddPoint={handleSatAddPoint}
              onMovePoint={handleSatMovePoint}
              closedPolygon={drawMode === 'polygon'}
              edgeLabels={edgeLabels}
              drawEnabled={true}
              height={420}
            />
          </div>

          {/* Exact Edge-by-Edge Distance Table */}
          {edgeLengthsM.length > 0 && (
            <SectionCard title="Exact Edge-by-Edge Distances (Auto-Calculated from Google Satellite Pins)" subtitle="Drag any numbered pin on the map above to refine onto the exact medh">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs tabular-nums">
                {edgeLengthsM.map((m, idx) => (
                  <div key={idx} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-2.5">
                    <div className="text-[10px] font-bold text-[#059669]">
                      Edge C{idx + 1} → C{((idx + 1) % areaPositions.length) + 1}
                    </div>
                    <div className="text-sm font-extrabold text-[#0A2F1F]">{m.toFixed(1)} m</div>
                    <div className="text-[10px] text-[#5B6D62]">{(m * 3.28084).toFixed(0)} ft</div>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>
      )}

      {/* SCREEN 2: EXACT-SHAPE REAL-TIME 3D FIELD VIEW */}
      {screen === 'view_3d' && (
        <SectionCard
          title={`Exact 3D Field View — ${plotName}`}
          subtitle="Live Three.js 3D extrusion matching EVERY exact corner & edge distance you drew on Google Satellite"
          right={
            <button onClick={() => setScreen('map')} className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4DC] px-3 py-1.5 text-xs font-bold hover:bg-[#ECF1EC]">
              <MapIcon className="h-3.5 w-3.5" /> Edit Corners on Map
            </button>
          }
        >
          <FieldPolygon3dView
            points={areaPositions}
            fieldName={plotName}
            areaSqM={areaSqM}
            perimeterM={perimM}
            bighaLabel={`${wholeBigha} Bigha ${subUnits} ${activeStd.subName}`}
            acresVal={acresVal}
            edgeLengthsM={edgeLengthsM}
          />
        </SectionCard>
      )}

      {/* SCREEN 3: WALK GPS (AreaGPS) */}
      {screen === 'area_gps' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="AreaGPS — Step-by-Step GPS Polygon Capture" subtitle="Walk outdoors & tap GET POSITION at each corner" className="lg:col-span-7">
            <div className="rounded-2xl border border-[#DCE4DC] bg-[#F4F7F4] p-5 space-y-4">
              <button
                onClick={() => fetchRealGps((c) => { setLastAreaPos(c); setAreaPositions((prev) => [...prev, c]); })}
                className="w-full rounded-xl bg-[#059669] hover:bg-[#047857] py-3.5 text-sm font-extrabold text-white shadow"
              >
                {locLoading ? 'Acquiring GPS…' : `GET POSITION ${areaPositions.length + 1}`}
              </button>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 text-center text-xs tabular-nums">
                <div className="rounded-xl bg-white p-3 border border-[#DCE4DC]"><div className="text-[#5B6D62]">Positions</div><div className="text-xl font-extrabold text-[#059669]">{areaPositions.length}</div></div>
                <div className="rounded-xl bg-white p-3 border border-[#DCE4DC]"><div className="text-[#5B6D62]">Latitude</div><div className="font-extrabold text-[#0A2F1F] truncate">{lastAreaPos ? lastAreaPos.lat : 'null'}</div></div>
                <div className="rounded-xl bg-white p-3 border border-[#DCE4DC]"><div className="text-[#5B6D62]">Longitude</div><div className="font-extrabold text-[#0A2F1F] truncate">{lastAreaPos ? lastAreaPos.lng : 'null'}</div></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button disabled={areaPositions.length < 3} onClick={() => setComputedAreaM2(computeArea(areaPositions))} className="flex-1 rounded-xl bg-[#0A2F1F] disabled:opacity-40 py-3 text-sm font-extrabold text-white">
                  GET AREA
                </button>
                <button disabled={areaPositions.length < 3} onClick={() => setScreen('view_3d')} className="rounded-xl bg-[#0284C7] disabled:opacity-40 px-4 py-3 text-xs font-extrabold text-white">
                  View 3D
                </button>
                <button onClick={() => { setAreaPositions([]); setLastAreaPos(null); setComputedAreaM2(null); }} className="inline-flex items-center gap-1.5 rounded-xl border border-[#D97706] text-[#B45309] px-4 py-3 text-xs font-extrabold">
                  <RotateCcw className="h-4 w-4" /> Reset
                </button>
              </div>
            </div>
          </SectionCard>

          <SectionCard title={`Marked Corners (${areaPositions.length})`} className="lg:col-span-5">
            {areaPositions.length === 0 ? (
              <p className="text-xs text-[#5B6D62]">No corners marked yet. Tip: Use Tab 1 to mark directly on Google Satellite without walking!</p>
            ) : (
              <div className="space-y-1.5 max-h-[260px] overflow-y-auto text-xs tabular-nums">
                {areaPositions.map((p, idx) => (
                  <div key={idx} className="rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-3 py-2 flex items-center justify-between">
                    <span><strong>C{idx + 1}:</strong> {p.lat}, {p.lng}</span>
                    <button onClick={() => setAreaPositions((prev) => prev.filter((_, i) => i !== idx))} className="text-[#7C8B81] hover:text-[#DC2626]"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* SCREEN 4: GEOPULSE LIVE TRACK */}
      {screen === 'distance_gps' && (
        <GeoPulseDistanceTracker onDistanceChange={(m) => setComputedDistM(m)} />
      )}

      {/* SCREEN 5: QUICK MANUAL 2-PIN DISTANCE */}
      {screen === 'manual_distance' && (
        <SectionCard
          title="Quick 2-Pin Distance Canvas"
          subtitle={userGps ? `Anchored around ${userGps.label}` : statusMsg}
          right={
            <button onClick={() => { setPos1(null); setPos2(null); setComputedDistM(null); }} className="inline-flex items-center gap-1 rounded-lg bg-[#ECF1EC] px-3 py-1.5 text-xs font-bold">
              <RotateCcw className="h-3.5 w-3.5" /> Clear Pins
            </button>
          }
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            onClick={(e) => handleManualCanvasClick(e, true)}
            className="w-full h-[300px] sm:h-[360px] rounded-xl border border-[#C7D3C7] cursor-crosshair"
          >
            <defs>
              <pattern id="gfmGrid" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="0.3" />
              </pattern>
            </defs>
            <rect width="100" height="100" fill="#183624" />
            <rect width="100" height="100" fill="url(#gfmGrid)" />
            {svgPoints.length === 2 && (
              <line x1={svgPoints[0].x} y1={svgPoints[0].y} x2={svgPoints[1].x} y2={svgPoints[1].y} stroke="#38BDF8" strokeWidth="1" />
            )}
            {svgPoints.map((p, idx) => (
              <g key={idx}>
                <circle cx={p.x} cy={p.y} r="1.8" fill="#34D399" stroke="#0D2419" strokeWidth="0.4" />
                <text x={p.x + 2} y={p.y - 1.2} fill="#fff" fontSize="2.5" fontWeight="700">P{idx + 1}</text>
              </g>
            ))}
          </svg>
        </SectionCard>
      )}

      {/* Save & Connect */}
      <SectionCard title="Save Field & Open Full 3D Portal" subtitle="Choose Indian state Bigha/Biswa standard & persist your measured field">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end">
          <div className="md:col-span-3">
            <label className="font-bold">State Unit Standard</label>
            <select value={standard} onChange={(e) => setStandard(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-bold">
              {Object.keys(BIGHA_SQM).map((k) => <option key={k}>{k}</option>)}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="font-bold">Plot Name</label>
            <input value={plotName} onChange={(e) => setPlotName(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
          </div>
          <button onClick={saveFieldArea} disabled={areaSqM <= 0} className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#059669] disabled:opacity-40 py-2.5 font-extrabold text-white">
            <Save className="h-4 w-4" /> Save Field
          </button>
          <button onClick={sendToGeoPulse} disabled={!userGps && areaPositions.length === 0 && !pos1} className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0284C7] disabled:opacity-40 py-2.5 font-extrabold text-white">
            <MapPin className="h-4 w-4" /> Log GeoPulse
          </button>
          <button onClick={() => navigate('/view')} className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2F1F] py-2.5 font-extrabold text-white">
            <Box className="h-4 w-4 text-[#FBBF24]" /> Open 3D View
          </button>
        </div>
      </SectionCard>

      {modalMode && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4" onClick={() => setModalMode(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0A2F1F]">Choose Mode</h3>
              <button onClick={() => setModalMode(null)}><X className="h-5 w-5" /></button>
            </div>
            <button onClick={() => { setScreen('map'); setModalMode(null); }} className="w-full rounded-xl bg-[#ECFDF5] p-3 text-left text-xs font-bold">Google Satellite Edge Draw</button>
          </div>
        </div>
      )}
    </div>
  );
};
