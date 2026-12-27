import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Compass, Layers, Sun, Sprout } from 'lucide-react';
import { LatLngPoint } from './InteractiveSatelliteMap';

interface FieldPolygon3dViewProps {
  points: LatLngPoint[];
  fieldName?: string;
  areaSqM: number;
  perimeterM: number;
  bighaLabel: string;
  acresVal: number;
  edgeLengthsM: number[];
  heightClass?: string;
}

const CROP_STYLES: Record<string, { label: string; color: number; topColor: number; h: number; spacing: number }> = {
  Wheat: { label: 'Wheat (गेहूँ)', color: 0xca9a2e, topColor: 0xfde047, h: 0.72, spacing: 2.2 },
  Sugarcane: { label: 'Sugarcane (गन्ना)', color: 0x15803d, topColor: 0x4ade80, h: 1.55, spacing: 2.5 },
  'Rice (Paddy)': { label: 'Rice (धान)', color: 0x4d9a3e, topColor: 0xd9f99d, h: 0.68, spacing: 2.2 },
  Mustard: { label: 'Mustard (सरसों)', color: 0x8ea325, topColor: 0xfacc15, h: 0.92, spacing: 2.4 },
  Potato: { label: 'Potato (आलू)', color: 0x2f7d46, topColor: 0x4ade80, h: 0.42, spacing: 2.0 },
};

const toRad = (d: number) => (d * Math.PI) / 180;

function projectToLocalMeters(points: LatLngPoint[]): Array<{ x: number; z: number }> {
  if (points.length === 0) return [];
  const lat0 = points.reduce((a, p) => a + p.lat, 0) / points.length;
  const lng0 = points.reduce((a, p) => a + p.lng, 0) / points.length;
  const mPerDegLat = 111132.92;
  const mPerDegLng = 111412.84 * Math.cos(toRad(lat0));
  return points.map((p) => ({
    x: (p.lng - lng0) * mPerDegLng,
    z: -(p.lat - lat0) * mPerDegLat, // North = -Z
  }));
}

function pointInPolygon(px: number, pz: number, poly: Array<{ x: number; z: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, zi = poly[i].z;
    const xj = poly[j].x, zj = poly[j].z;
    const intersect = (zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function makeBadgeSprite(title: string, sub?: string, bg = 'rgba(10,47,31,0.9)', textCol = '#fde68a'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 280;
  c.height = sub ? 80 : 54;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(4, 4, c.width - 8, c.height - 8, 14);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = textCol;
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, c.width / 2, sub ? 36 : 36);
    if (sub) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(sub, c.width / 2, 62);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(sub ? 10.5 : 7.0, sub ? 3.0 : 1.5, 1);
  return sp;
}

export const FieldPolygon3dView: React.FC<FieldPolygon3dViewProps> = ({
  points,
  fieldName = 'My Field',
  areaSqM,
  perimeterM,
  bighaLabel,
  acresVal,
  edgeLengthsM,
  heightClass = 'h-[320px] sm:h-[420px] lg:h-[470px]',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [cropKey, setCropKey] = useState<string>('Wheat');
  const [sunMode, setSunMode] = useState<'day' | 'golden'>('day');
  const [elevInfo, setElevInfo] = useState<{ min: number; max: number; slopePct: number } | null>(null);

  const localPoly = useMemo(() => projectToLocalMeters(points), [points]);

  // Fetch real terrain elevation for corner points via Open-Meteo Elevation API (free, no key)
  useEffect(() => {
    if (points.length < 3) {
      setElevInfo(null);
      return;
    }
    const samplePts = points.slice(0, 12);
    const lats = samplePts.map((p) => p.lat.toFixed(5)).join(',');
    const lngs = samplePts.map((p) => p.lng.toFixed(5)).join(',');
    fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const vals: number[] = Array.isArray(d?.elevation) ? d.elevation : [];
        if (vals.length >= 2) {
          const min = Math.min(...vals);
          const max = Math.max(...vals);
          const approxSpan = Math.max(10, Math.max(...edgeLengthsM, 20));
          setElevInfo({
            min: Math.round(min),
            max: Math.round(max),
            slopePct: Number((((max - min) / approxSpan) * 100).toFixed(1)),
          });
        }
      })
      .catch(() => {});
  }, [points, edgeLengthsM]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || localPoly.length < 3) return;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(sunMode === 'golden' ? 0xf5d7a9 : 0xcce7f6);
    scene.fog = new THREE.Fog(sunMode === 'golden' ? 0xf2dbb8 : 0xdcece5, 90, 260);

    // Compute exact bounding span of the drawn polygon so camera frames ANY field size cleanly
    const xs = localPoly.map((p) => p.x);
    const zs = localPoly.map((p) => p.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const span = Math.max(18, maxX - minX, maxZ - minZ);
    const scaleFactor = span / 48; // Normalize UI marker/label sizing smoothly across small/huge fields

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 600);
    camera.position.set(span * 0.72, span * 0.75, span * 0.92);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0, 0);
    controls.maxPolarAngle = Math.PI / 2 - 0.04;

    scene.add(new THREE.HemisphereLight(0xfffbeb, 0x2f5a38, sunMode === 'golden' ? 0.95 : 1.15));
    const sun = new THREE.DirectionalLight(sunMode === 'golden' ? 0xffcb74 : 0xfff5d6, sunMode === 'golden' ? 1.7 : 1.45);
    sun.position.set(sunMode === 'golden' ? -span : span * 0.8, span * 1.1, span * 0.6);
    scene.add(sun);

    // Subtle surrounding reference ground grid
    const grid = new THREE.GridHelper(span * 3, 24, 0x64748b, 0x94a3b8);
    grid.position.y = -Math.max(1.8, 2.2 * scaleFactor);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.28;
    scene.add(grid);

    // Build EXACT Google-Map Polygon Shape in Three.js!
    const shape = new THREE.Shape();
    shape.moveTo(localPoly[0].x, -localPoly[0].z); // RotateX(-PI/2) flips Y -> -Z
    for (let i = 1; i < localPoly.length; i++) {
      shape.lineTo(localPoly[i].x, -localPoly[i].z);
    }
    shape.closePath();

    // Extruded soil cutaway block matching EXACT drawn polygon shape
    const slabDepth = Math.max(1.6, 2.0 * scaleFactor);
    const extGeo = new THREE.ExtrudeGeometry(shape, { depth: slabDepth, bevelEnabled: false });
    extGeo.rotateX(-Math.PI / 2);
    const extMesh = new THREE.Mesh(
      extGeo,
      [
        new THREE.MeshStandardMaterial({ color: 0x3f6f42, roughness: 0.9 }), // top topsoil turf
        new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.96 }), // cutaway soil sides
      ]
    );
    extMesh.position.y = -slabDepth;
    scene.add(extMesh);

    // Crisp perimeter fence posts + double rails tracing EVERY drawn corner & edge!
    const postMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.45 });
    const cornerMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const postH = Math.max(1.4, 1.5 * scaleFactor);

    for (let i = 0; i < localPoly.length; i++) {
      const a = localPoly[i];
      const b = localPoly[(i + 1) % localPoly.length];
      // Corner pillar + number tag
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * Math.max(0.7, scaleFactor), 0.28 * Math.max(0.7, scaleFactor), postH * 1.25, 10), cornerMat);
      pillar.position.set(a.x, postH * 0.62, a.z);
      scene.add(pillar);

      const cTag = makeBadgeSprite(`C${i + 1}`, undefined, 'rgba(217,119,6,0.92)', '#ffffff');
      cTag.scale.set(3.2 * Math.max(0.7, scaleFactor), 0.85 * Math.max(0.7, scaleFactor), 1);
      cTag.position.set(a.x, postH * 1.75, a.z);
      scene.add(cTag);

      // Edge connecting line + fence rails + EXACT METER DISTANCE LABEL!
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const ang = Math.atan2(b.x - a.x, b.z - a.z);
      for (const ry of [postH * 0.42, postH * 0.85]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1 * Math.max(0.7, scaleFactor), 0.1 * Math.max(0.7, scaleFactor), len), railMat);
        rail.position.set((a.x + b.x) / 2, ry, (a.z + b.z) / 2);
        rail.rotation.y = ang;
        scene.add(rail);
      }
      // Mid-fence intermediate posts
      const subPosts = Math.min(8, Math.floor(len / Math.max(6, 10 * scaleFactor)));
      for (let sp = 1; sp <= subPosts; sp++) {
        const frac = sp / (subPosts + 1);
        const mp = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * Math.max(0.7, scaleFactor), 0.14 * Math.max(0.7, scaleFactor), postH, 8), postMat);
        mp.position.set(a.x + (b.x - a.x) * frac, postH * 0.5, a.z + (b.z - a.z) * frac);
        scene.add(mp);
      }

      // Floating real edge distance label above midpoint of edge!
      const mVal = edgeLengthsM[i] ?? len;
      const eLabel = makeBadgeSprite(`${mVal.toFixed(1)} m`, `${(mVal * 3.28084).toFixed(0)} ft`, 'rgba(10,47,31,0.9)', '#fde68a');
      eLabel.scale.set(6.4 * Math.max(0.7, scaleFactor), 1.85 * Math.max(0.7, scaleFactor), 1);
      eLabel.position.set((a.x + b.x) / 2, postH * 1.45, (a.z + b.z) / 2);
      scene.add(eLabel);
    }

    // Plant realistic standing crop rows strictly INSIDE the drawn Google polygon!
    const style = CROP_STYLES[cropKey] || CROP_STYLES.Wheat;
    const step = Math.max(style.spacing, span / 22);
    const cropPositions: Array<{ x: number; z: number }> = [];
    for (let x = minX + step * 0.5; x < maxX; x += step) {
      for (let z = minZ + step * 0.5; z < maxZ; z += step) {
        if (cropPositions.length >= 600) break;
        if (pointInPolygon(x, z, localPoly)) cropPositions.push({ x, z });
      }
    }
    if (cropPositions.length > 0) {
      const stalkH = style.h * Math.max(1.0, scaleFactor * 1.35);
      const stalkGeo = new THREE.CylinderGeometry(0.12 * Math.max(0.8, scaleFactor), 0.18 * Math.max(0.8, scaleFactor), stalkH, 5);
      const headGeo = new THREE.SphereGeometry(0.24 * Math.max(0.8, scaleFactor), 6, 5);
      const stalkMesh = new THREE.InstancedMesh(stalkGeo, new THREE.MeshStandardMaterial({ color: style.color, roughness: 0.78 }), cropPositions.length);
      const headMesh = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ color: style.topColor, roughness: 0.6 }), cropPositions.length);
      const dummy = new THREE.Object3D();
      cropPositions.forEach((cp, idx) => {
        dummy.position.set(cp.x, stalkH / 2, cp.z);
        dummy.updateMatrix();
        stalkMesh.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(cp.x, stalkH + 0.08, cp.z);
        dummy.updateMatrix();
        headMesh.setMatrixAt(idx, dummy.matrix);
      });
      scene.add(stalkMesh);
      scene.add(headMesh);
    }

    // Center Field Summary Tag (Name + Bigha + Acres)
    const centerBadge = makeBadgeSprite(fieldName, `${bighaLabel} · ${acresVal.toFixed(2)} ac`, 'rgba(7,33,22,0.92)', '#34d399');
    centerBadge.scale.set(11.5 * Math.max(0.7, scaleFactor), 3.1 * Math.max(0.7, scaleFactor), 1);
    centerBadge.position.set(0, Math.max(4.5, 5.2 * scaleFactor), 0);
    scene.add(centerBadge);

    // North Compass Arrow Marker (-Z edge)
    const northBadge = makeBadgeSprite('N ↑ NORTH', undefined, 'rgba(3,105,161,0.92)', '#ffffff');
    northBadge.scale.set(5.4 * Math.max(0.7, scaleFactor), 1.4 * Math.max(0.7, scaleFactor), 1);
    northBadge.position.set(0, 1.5 * Math.max(0.8, scaleFactor), minZ - Math.max(4, 4.5 * scaleFactor));
    scene.add(northBadge);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      ro.disconnect();
      controls.dispose();
      extGeo.dispose();
      renderer.dispose();
    };
  }, [localPoly, cropKey, sunMode, fieldName, bighaLabel, acresVal, edgeLengthsM]);

  if (points.length < 3) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-[#C7D3C7] bg-[#F4F7F4] p-8 text-center text-xs text-[#5B6D62]">
        Mark at least <strong>3 corners on the Google Satellite Map</strong> to generate the exact real-time 3D shape of your field!
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-extrabold text-[#0A2F1F]">
            <Sprout className="h-4 w-4 text-[#059669]" /> Crop Inside Field:
          </span>
          <select
            value={cropKey}
            onChange={(e) => setCropKey(e.target.value)}
            className="rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 font-bold"
          >
            {Object.entries(CROP_STYLES).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <button
            onClick={() => setSunMode((s) => (s === 'day' ? 'golden' : 'day'))}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 font-bold hover:bg-[#ECF1EC]"
          >
            <Sun className="h-3.5 w-3.5 text-[#D97706]" /> {sunMode === 'day' ? 'Daylight' : 'Golden Hour'}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
            <Layers className="h-3 w-3" /> {points.length} Exact Corners · {Math.round(areaSqM).toLocaleString('en-IN')} m² · {perimeterM.toFixed(1)} m edge
          </span>
          {elevInfo && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F0F9FF] border border-[#BAE6FD] px-2.5 py-1 text-[11px] font-bold text-[#075985]">
              <Compass className="h-3 w-3" /> Elev {elevInfo.min}–{elevInfo.max} m · Slope {elevInfo.slopePct}%
            </span>
          )}
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border border-[#C7D3C7] shadow-lg bg-[#0D2419]">
        <div ref={mountRef} className={`w-full ${heightClass}`} />
        <div className="absolute bottom-2.5 left-2.5 rounded-full bg-black/65 backdrop-blur-sm px-3 py-1 text-[10px] font-bold text-white pointer-events-none">
          Drag to Orbit 3D · Scroll/Pinch to Zoom · Exact Shape from Google Satellite Pins
        </div>
      </div>
    </div>
  );
};
