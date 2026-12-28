import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Layers, Minus, Plus, Crosshair, Move } from 'lucide-react';
import { computeBearing } from '../utils/landUnits';

export interface LatLngPoint {
  lat: number;
  lng: number;
  acc?: number;
}

export type MapLayerKind = 'google_hybrid' | 'google_sat' | 'google_terrain' | 'opentopo' | 'esri_sat' | 'osm';

interface Props {
  center: { lat: number; lng: number };
  onCenterChange: (c: { lat: number; lng: number }) => void;
  zoom: number;
  onZoomChange: (z: number) => void;
  points: LatLngPoint[];
  onAddPoint?: (p: LatLngPoint) => void;
  onMovePoint?: (index: number, p: LatLngPoint) => void;
  closedPolygon?: boolean;
  edgeLabels?: string[];
  drawEnabled?: boolean;
  liveCursor?: LatLngPoint | null;
  height?: number;
  savedOverlays?: Array<{ id: string; name: string; points: LatLngPoint[]; color?: string }>;
  onSelectCenter?: () => void;
}

const TILE_SIZE = 256;

function latLngToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldPxToLatLng(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

function tileUrl(layer: MapLayerKind, z: number, x: number, y: number): string {
  const max = Math.pow(2, z);
  const wrappedX = ((x % max) + max) % max;
  if (layer === 'google_hybrid') return `https://mt1.google.com/vt/lyrs=y&x=${wrappedX}&y=${y}&z=${z}`;
  if (layer === 'google_sat') return `https://mt1.google.com/vt/lyrs=s&x=${wrappedX}&y=${y}&z=${z}`;
  if (layer === 'google_terrain') return `https://mt1.google.com/vt/lyrs=p&x=${wrappedX}&y=${y}&z=${z}`;
  if (layer === 'opentopo') return `https://a.tile.opentopomap.org/${Math.min(17, z)}/${wrappedX}/${y}.png`;
  if (layer === 'esri_sat') return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${wrappedX}`;
  return `https://tile.openstreetmap.org/${z}/${wrappedX}/${y}.png`;
}

/**
 * Interactive zero-dependency Slippy-Tile Map (Google Satellite / Hybrid / Esri Satellite / Normal OSM)
 * Supports:
 * - Click-to-place polygon corners directly over satellite imagery
 * - Drag existing corner markers to refine onto exact field medh
 * - Smooth drag-pan (switchable or middle/shift-drag) + Zoom In / Zoom Out (z=12..20)
 * - Automatic Polygon / Polyline connection + live edge length labels in meters
 */
export const InteractiveSatelliteMap: React.FC<Props> = ({
  center,
  onCenterChange,
  zoom,
  onZoomChange,
  points,
  onAddPoint,
  onMovePoint,
  closedPolygon = true,
  edgeLabels = [],
  drawEnabled = true,
  liveCursor = null,
  height = 460,
  savedOverlays = [],
  onSelectCenter,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [layer, setLayer] = useState<MapLayerKind>('google_hybrid');
  const [toolMode, setToolMode] = useState<'draw' | 'pan'>(drawEnabled ? 'draw' : 'pan');
  const [dragState, setDragState] = useState<{ kind: 'pan'; startX: number; startY: number; originWorld: { x: number; y: number } } | { kind: 'vertex'; index: number } | null>(null);
  const [tileErrors, setTileErrors] = useState(0);
  const [headingDeg, setHeadingDeg] = useState<number | null>(null);

  // Live phone compass heading (N/NE/E/SE/S/SW/W/NW)
  useEffect(() => {
    const onOrient = (ev: DeviceOrientationEvent) => {
      const webkit = (ev as unknown as { webkitCompassHeading?: number }).webkitCompassHeading;
      if (typeof webkit === 'number' && Number.isFinite(webkit)) {
        setHeadingDeg(Math.round(webkit));
      } else if (typeof ev.alpha === 'number' && Number.isFinite(ev.alpha)) {
        setHeadingDeg(Math.round((360 - ev.alpha) % 360));
      }
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, []);

  // Bearing of latest edge / walk segment as fallback direction indicator
  const latestBearing = points.length >= 2 ? computeBearing(points[points.length - 2], points[points.length - 1]) : null;
  const activeCompassDeg = headingDeg ?? latestBearing?.deg ?? 0;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const activeCompassLabel = headingDeg !== null ? dirs[Math.round(headingDeg / 45) % 8] : latestBearing?.label || 'N';
  // True mobile 2-finger pinch-zoom & single-finger pan refs
  const pinchRef = useRef<{ dist: number; startZoom: number; midX: number; midY: number; originWorld: { x: number; y: number } } | null>(null);
  const touchPanRef = useRef<{ x: number; y: number; originWorld: { x: number; y: number }; moved: boolean } | null>(null);

  const viewW = containerRef.current?.clientWidth || 780;
  const viewH = height;
  const centerWorld = latLngToWorldPx(center.lat, center.lng, zoom);
  const topLeftX = centerWorld.x - viewW / 2;
  const topLeftY = centerWorld.y - viewH / 2;

  const tiles = useMemo(() => {
    const startTx = Math.floor(topLeftX / TILE_SIZE);
    const endTx = Math.floor((topLeftX + viewW) / TILE_SIZE);
    const startTy = Math.floor(topLeftY / TILE_SIZE);
    const endTy = Math.floor((topLeftY + viewH) / TILE_SIZE);
    const maxTy = Math.pow(2, zoom);
    const list: Array<{ key: string; url: string; left: number; top: number }> = [];
    for (let tx = startTx; tx <= endTx; tx++) {
      for (let ty = startTy; ty <= endTy; ty++) {
        if (ty < 0 || ty >= maxTy) continue;
        list.push({
          key: `${layer}-${zoom}-${tx}-${ty}`,
          url: tileUrl(layer, zoom, tx, ty),
          left: tx * TILE_SIZE - topLeftX,
          top: ty * TILE_SIZE - topLeftY,
        });
      }
    }
    return list;
  }, [layer, zoom, topLeftX, topLeftY, viewW, viewH]);

  const toScreen = (p: LatLngPoint) => {
    const w = latLngToWorldPx(p.lat, p.lng, zoom);
    return { x: w.x - topLeftX, y: w.y - topLeftY };
  };

  const screenPoints = points.map(toScreen);
  const cursorScreen = liveCursor ? toScreen(liveCursor) : null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (toolMode === 'pan' || e.shiftKey) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragState({ kind: 'pan', startX: e.clientX, startY: e.clientY, originWorld: centerWorld });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState || !containerRef.current) return;
    if (dragState.kind === 'pan') {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      onCenterChange(worldPxToLatLng(dragState.originWorld.x - dx, dragState.originWorld.y - dy, zoom));
    } else if (dragState.kind === 'vertex' && onMovePoint) {
      const rect = containerRef.current.getBoundingClientRect();
      const px = e.clientX - rect.left + topLeftX;
      const py = e.clientY - rect.top + topLeftY;
      onMovePoint(dragState.index, worldPxToLatLng(px, py, zoom));
    }
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dragState || toolMode !== 'draw' || !drawEnabled || !onAddPoint || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left + topLeftX;
    const py = e.clientY - rect.top + topLeftY;
    onAddPoint(worldPxToLatLng(px, py, zoom));
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const next = e.deltaY < 0 ? Math.min(20, zoom + 1) : Math.max(12, zoom - 1);
    if (next !== zoom) onZoomChange(next);
  };

  // Native multi-touch handlers for Android/iOS Chrome & WebView APK!
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      pinchRef.current = {
        dist: Math.max(1, dist),
        startZoom: zoom,
        midX: (t0.clientX + t1.clientX) / 2,
        midY: (t0.clientY + t1.clientY) / 2,
        originWorld: centerWorld,
      };
      touchPanRef.current = null;
    } else if (e.touches.length === 1 && toolMode === 'pan') {
      const t0 = e.touches[0];
      touchPanRef.current = { x: t0.clientX, y: t0.clientY, originWorld: centerWorld, moved: false };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const curDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const scale = curDist / pinchRef.current.dist;
      // Smooth zoom steps from pinch gesture
      const zoomDelta = Math.round(Math.log2(Math.max(0.25, Math.min(4, scale))));
      const nextZoom = Math.max(12, Math.min(20, pinchRef.current.startZoom + zoomDelta));
      if (nextZoom !== zoom) onZoomChange(nextZoom);
      // Allow sliding with 2 fingers simultaneously
      const curMidX = (t0.clientX + t1.clientX) / 2;
      const curMidY = (t0.clientY + t1.clientY) / 2;
      const dx = curMidX - pinchRef.current.midX;
      const dy = curMidY - pinchRef.current.midY;
      if (Math.hypot(dx, dy) > 8 && nextZoom === pinchRef.current.startZoom) {
        onCenterChange(worldPxToLatLng(pinchRef.current.originWorld.x - dx, pinchRef.current.originWorld.y - dy, zoom));
      }
    } else if (e.touches.length === 1 && touchPanRef.current && toolMode === 'pan') {
      const t0 = e.touches[0];
      const dx = t0.clientX - touchPanRef.current.x;
      const dy = t0.clientY - touchPanRef.current.y;
      if (Math.hypot(dx, dy) > 4) touchPanRef.current.moved = true;
      onCenterChange(worldPxToLatLng(touchPanRef.current.originWorld.x - dx, touchPanRef.current.originWorld.y - dy, zoom));
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
    touchPanRef.current = null;
  };

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      style={{ height, touchAction: 'none' }}
      className={`relative w-full overflow-hidden rounded-2xl border border-[#C7D3C7] bg-[#163020] select-none shadow-lg ${
        toolMode === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
      }`}
    >
      {/* Real XYZ Satellite / Normal Map Tiles */}
      <div className="pointer-events-none absolute inset-0">
        {tiles.map((t) => (
          <img
            key={t.key}
            src={t.url}
            alt=""
            draggable={false}
            onError={() => setTileErrors((c) => c + 1)}
            style={{ position: 'absolute', left: t.left, top: t.top, width: TILE_SIZE, height: TILE_SIZE }}
          />
        ))}
      </div>

      {/* Fallback subtle grid if offline */}
      {tileErrors > 6 && (
        <div className="pointer-events-none absolute inset-0 bg-[#183624]/85 flex items-center justify-center text-[11px] font-bold text-emerald-200">
          Map tiles unreachable — drawing works offline using exact WGS84 coordinates
        </div>
      )}

      {/* Polygon / Polyline / Saved Field Overlays + Draggable Corner Markers */}
      <svg
        width="100%"
        height="100%"
        onClick={handleMapClick}
        className="absolute inset-0 z-10"
      >
        {/* Other saved field boundaries */}
        {savedOverlays.map((ov) => {
          if (ov.points.length < 3) return null;
          const pts = ov.points.map(toScreen);
          const cx = pts.reduce((a, b) => a + b.x, 0) / pts.length;
          const cy = pts.reduce((a, b) => a + b.y, 0) / pts.length;
          return (
            <g key={ov.id} className="pointer-events-none">
              <polygon
                points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
                fill={ov.color || 'rgba(56,189,248,0.18)'}
                stroke="#38BDF8"
                strokeWidth="2"
                strokeDasharray="5 4"
              />
              <text x={cx} y={cy} textAnchor="middle" fill="#E0F2FE" fontSize="11" fontWeight="800" stroke="#0C4A6E" strokeWidth="0.4">
                {ov.name}
              </text>
            </g>
          );
        })}

        {/* Active drawn / walked polygon */}
        {screenPoints.length >= 3 && closedPolygon && (
          <polygon
            points={screenPoints.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="rgba(251,191,36,0.28)"
            stroke="#FBBF24"
            strokeWidth="3"
          />
        )}
        {screenPoints.length >= 2 && (!closedPolygon || screenPoints.length < 3) && (
          <polyline
            points={screenPoints.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="#38BDF8"
            strokeWidth="3"
          />
        )}

        {/* Side-by-side edge distance labels in meters */}
        {screenPoints.length >= 2 &&
          screenPoints.map((p, idx) => {
            if (!closedPolygon && idx === screenPoints.length - 1) return null;
            if (screenPoints.length < 3 && idx === screenPoints.length - 1) return null;
            const nxt = screenPoints[(idx + 1) % screenPoints.length];
            const mx = (p.x + nxt.x) / 2;
            const my = (p.y + nxt.y) / 2;
            const lbl = edgeLabels[idx];
            if (!lbl) return null;
            return (
              <g key={`el-${idx}`} className="pointer-events-none">
                <rect x={mx - 28} y={my - 10} width="56" height="17" rx="5" fill="rgba(10,47,31,0.86)" stroke="#FBBF24" strokeWidth="0.8" />
                <text x={mx} y={my + 2.5} textAnchor="middle" fill="#FDE68A" fontSize="10" fontWeight="800">
                  {lbl}
                </text>
              </g>
            );
          })}

        {/* Live GPS blue dot */}
        {cursorScreen && (
          <g className="pointer-events-none">
            <circle cx={cursorScreen.x} cy={cursorScreen.y} r="13" fill="rgba(56,189,248,0.28)" />
            <circle cx={cursorScreen.x} cy={cursorScreen.y} r="6" fill="#0284C7" stroke="#FFFFFF" strokeWidth="2.5" />
          </g>
        )}

        {/* Corner markers (draggable!) */}
        {screenPoints.map((p, idx) => (
          <g
            key={`pt-${idx}`}
            onPointerDown={(e) => {
              if (!onMovePoint) return;
              e.stopPropagation();
              setDragState({ kind: 'vertex', index: idx });
            }}
            onClick={(e) => e.stopPropagation()}
            className={onMovePoint ? 'cursor-move' : 'cursor-pointer'}
          >
            <circle cx={p.x} cy={p.y} r="10" fill="#10B981" stroke="#0A2F1F" strokeWidth="2.5" />
            <text x={p.x} y={p.y + 3.5} textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="900">
              {idx + 1}
            </text>
          </g>
        ))}
      </svg>

      {/* Top-left Mode & Layer Controls */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
        {drawEnabled && (
          <div className="flex rounded-xl bg-white/95 p-1 shadow-md border border-[#DCE4DC]">
            <button
              onClick={() => setToolMode('draw')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${toolMode === 'draw' ? 'bg-[#059669] text-white' : 'text-[#0A2F1F]'}`}
            >
              Tap Corners
            </button>
            <button
              onClick={() => setToolMode('pan')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${toolMode === 'pan' ? 'bg-[#0A2F1F] text-white' : 'text-[#0A2F1F]'}`}
            >
              <Move className="h-3 w-3" /> Pan Map
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            setTileErrors(0);
            const order: MapLayerKind[] = ['google_hybrid', 'google_sat', 'google_terrain', 'opentopo', 'esri_sat', 'osm'];
            setLayer(order[(order.indexOf(layer) + 1) % order.length]);
          }}
          className="inline-flex items-center gap-1 rounded-xl bg-white/95 hover:bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-[#0A2F1F] shadow-md border border-[#DCE4DC] cursor-pointer"
        >
          <Layers className="h-3.5 w-3.5 text-[#059669]" />
          {layer === 'google_hybrid'
            ? 'Google Hybrid'
            : layer === 'google_sat'
              ? 'Google Satellite'
              : layer === 'google_terrain'
                ? 'Terrain View'
                : layer === 'opentopo'
                  ? 'Topo Contours'
                  : layer === 'esri_sat'
                    ? 'Esri Satellite'
                    : 'Normal Map'}
        </button>
        <div className="inline-flex items-center gap-1 rounded-xl bg-[#0A2F1F]/90 text-[#FDE68A] px-2.5 py-1.5 text-[11px] font-extrabold shadow-md border border-white/15 tabular-nums">
          <Compass
            className="h-3.5 w-3.5 text-[#34D399] transition-transform"
            style={{ transform: `rotate(${activeCompassDeg}deg)` }}
          />
          {activeCompassLabel} {Math.round(activeCompassDeg)}°
        </div>
      </div>

      {/* Right Zoom & Center Controls (Big thumb-friendly mobile targets) */}
      <div className="absolute right-2.5 top-2.5 z-20 flex flex-col gap-2" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => onZoomChange(Math.min(20, zoom + 1))} className="h-10 w-10 rounded-xl bg-white/95 shadow-lg flex items-center justify-center text-[#0A2F1F] hover:bg-white active:scale-95" aria-label="Zoom in"><Plus className="h-5 w-5" /></button>
        <button type="button" onClick={() => onZoomChange(Math.max(12, zoom - 1))} className="h-10 w-10 rounded-xl bg-white/95 shadow-lg flex items-center justify-center text-[#0A2F1F] hover:bg-white active:scale-95" aria-label="Zoom out"><Minus className="h-5 w-5" /></button>
        {onSelectCenter && (
          <button type="button" onClick={onSelectCenter} className="h-10 w-10 rounded-xl bg-[#059669] text-white shadow-lg flex items-center justify-center hover:bg-[#047857] active:scale-95" aria-label="Center on my GPS"><Crosshair className="h-5 w-5" /></button>
        )}
      </div>

      {/* Bottom coordinate status */}
      <div className="pointer-events-none absolute left-2.5 right-2.5 bottom-2 z-20 rounded-lg bg-black/70 backdrop-blur px-2.5 py-1 text-[10px] font-bold text-white tabular-nums truncate">
        Z{zoom} · {center.lat.toFixed(5)}, {center.lng.toFixed(5)} · {toolMode === 'draw' ? 'Tap to pin corners · 2-finger pinch/drag to zoom & pan' : 'Drag with 1 finger to pan · 2-finger pinch to zoom'}
      </div>
    </div>
  );
};
