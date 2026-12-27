import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FlaskConical, Layers, Pause, Play, RotateCcw, Sprout, ZoomIn } from 'lucide-react';
import { SectionCard, StatCard, StatusBadge } from './ui';

interface GrowthSoilProps {
  soilInfo?: {
    fertilityClass: string;
    healthScore: number;
    fertilityEngine: string;
    npk: string;
    ph: number;
    oc: number;
    ec: number;
    moisture: number;
    deficienciesCount: number;
  } | null;
}

const CROP_STAGE_META: Record<string, { days: number; maxH: number; topHex?: number }> = {
  Wheat: { days: 140, maxH: 1.55, topHex: 0xfbbf24 },
  Mustard: { days: 135, maxH: 1.85, topHex: 0xfacc15 },
  Potato: { days: 90, maxH: 1.05 },
  Maize: { days: 100, maxH: 2.35, topHex: 0xf59e0b },
  'Rice (Paddy)': { days: 120, maxH: 1.65, topHex: 0xd97706 },
};

interface SoilHorizonDef {
  code: string;
  name: string;
  hindi: string;
  depth: string;
  h: number;
  role: string;
  roots: string;
  swatch: string;
}

const SOIL_HORIZONS: SoilHorizonDef[] = [
  {
    code: 'O-Horizon',
    name: 'Humus / Organic Litter',
    hindi: 'ह्यूमस व जैविक परत',
    depth: '0 – 5 cm',
    h: 0.24,
    role: 'Decomposed crop residue, microbes & earthworms — boosts water retention.',
    roots: 'Seed cover & mulch interface',
    swatch: '#2a1c11',
  },
  {
    code: 'A-Horizon',
    name: 'Topsoil (Upjau Mitti)',
    hindi: 'ऊपरी उपजाऊ मिट्टी',
    depth: '5 – 30 cm',
    h: 0.72,
    role: 'Richest in Nitrogen (N), Phosphorus (P), Potassium (K) & Organic Carbon.',
    roots: 'Seed germination bed & fibrous lateral roots',
    swatch: '#4b3423',
  },
  {
    code: 'B-Horizon',
    name: 'Subsoil (Nichli Mitti)',
    hindi: 'निचली खनिज मिट्टी',
    depth: '30 – 90 cm',
    h: 0.86,
    role: 'Dense clay/iron/mineral zone storing leached nutrients & deep soil moisture.',
    roots: 'Deep taproots & moisture anchor',
    swatch: '#8b6239',
  },
  {
    code: 'C-Horizon',
    name: 'Weathered Parent Rock',
    hindi: 'कंकड़ व मौसमी चट्टान',
    depth: '90 – 150 cm',
    h: 0.68,
    role: 'Gravel, weathered rock fragments & groundwater percolation zone.',
    roots: 'Rare deep root tips only',
    swatch: '#6b5b52',
  },
  {
    code: 'R-Horizon',
    name: 'Bedrock (Base Rock)',
    hindi: 'कठोर आधार चट्टान',
    depth: '150+ cm',
    h: 0.5,
    role: 'Solid unweathered parent rock foundation below the water table.',
    roots: 'Impenetrable barrier',
    swatch: '#374151',
  },
];

interface GerminationStep {
  id: string;
  pct: number;
  dayRange: string;
  title: string;
  hindi: string;
  detail: string;
  partShown: string;
}

const GERMINATION_STEPS: GerminationStep[] = [
  {
    id: 'imbibition',
    pct: 0.06,
    dayRange: 'Day 0–2',
    title: '1. Imbibition (Water Soaking)',
    hindi: 'बीज द्वारा नमी सोखना',
    detail: 'Dry seed planted inside A-Horizon absorbs soil moisture, swells up, softens seed coat & activates enzymes.',
    partShown: 'Swollen brown seed + blue H₂O droplets',
  },
  {
    id: 'radicle',
    pct: 0.14,
    dayRange: 'Day 3–5',
    title: '2. Radicle Emergence (First Root)',
    hindi: 'पहली सफेद जड़ (मूलांकुर) निकलना',
    detail: 'Seed coat cracks; the white primary root (radicle) pushes straight downward into topsoil by gravity (geotropism).',
    partShown: 'White radicle growing down',
  },
  {
    id: 'hypocotyl',
    pct: 0.24,
    dayRange: 'Day 6–9',
    title: '3. Hypocotyl Hook / Coleoptile',
    hindi: 'अंकुर का मिट्टी चीरकर ऊपर उठना',
    detail: 'A pale curved shoot hook (hypocotyl/coleoptile) bends upward carefully protecting delicate leaf tips toward light.',
    partShown: 'Arched shoot hook climbing soil',
  },
  {
    id: 'cotyledon',
    pct: 0.34,
    dayRange: 'Day 10–14',
    title: '4. Emergence & Cotyledons',
    hindi: 'अंकुरण व पहले दो पत्ते',
    detail: 'Shoot breaks the O-Horizon surface, sheds seed coat, and unfurls the first green cotyledon leaves for early energy.',
    partShown: '2 green cotyledon leaves above soil',
  },
  {
    id: 'true_leaves',
    pct: 0.48,
    dayRange: 'Day 15–30',
    title: '5. True Leaves & Lateral Roots',
    hindi: 'असली पत्तियां व जड़ों का फैलाव',
    detail: 'Photosynthesis accelerates with true crop leaves while fine lateral branch roots spread horizontally for NPK uptake.',
    partShown: 'True leaves + branching roots',
  },
  {
    id: 'vegetative',
    pct: 0.72,
    dayRange: 'Day 31–75',
    title: '6. Vegetative Tillering / Growth',
    hindi: 'बढ़वार व कल्ले फूटना',
    detail: 'Tall green canopy builds biomass; deep taproot reaches B-Horizon subsoil to pull stored moisture.',
    partShown: 'Tall leafy stem + deep subsoil roots',
  },
  {
    id: 'maturity',
    pct: 0.96,
    dayRange: 'Day 76–140',
    title: '7. Flowering, Grain Fill & Harvest',
    hindi: 'बाली भरना व कटाई तैयार',
    detail: 'Flowers form golden grain heads/pods, leaves turn golden-amber — ready for combine harvesting.',
    partShown: 'Golden grain panicle / ear ready',
  },
];

function createTextSprite(text: string, subText: string, dotColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 460;
  canvas.height = 104;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(10, 28, 20, 0.88)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(6, 6, 448, 92, 16);
    ctx.fill();
    ctx.stroke();

    // Horizon swatch dot
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(34, 52, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Title
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(text, 62, 46);

    // Subtitle / depth
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(subText, 62, 78);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.72, 1);
  return sprite;
}

/** Builds scientifically staged 3D plant from Seed Imbibition → Radicle → Hook → Cotyledons → Mature Grain */
function makeGerminatingPlant(growthPct: number, maxH: number, flowerHex?: number): THREE.Group {
  const g = new THREE.Group();
  const seedCoatMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 });
  const rootMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 });
  const paleShootMat = new THREE.MeshStandardMaterial({ color: 0xa3e635, roughness: 0.55 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2f6f3e, roughness: 0.6 });
  const leafColor = growthPct >= 0.86 ? 0xd97706 : 0x16a34a;
  const leafMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.55 });

  // Seed seated underground inside A-Horizon (y = -0.52)
  const seedScale = growthPct < 0.14 ? 1.0 + growthPct * 2.2 : 1.15;
  const seed = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), seedCoatMat);
  seed.scale.set(1.3, 0.85, 0.9);
  seed.position.set(0, -0.52, 1.54);
  seed.scale.multiplyScalar(seedScale);
  // Seed fades visually after mature canopy forms
  if (growthPct < 0.65) g.add(seed);

  // Stage 2: White primary Radicle pushing downward
  if (growthPct >= 0.08) {
    const radLen = Math.min(2.15, (growthPct - 0.06) * 2.55);
    const rad = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.015, Math.max(0.08, radLen), 8), rootMat);
    rad.position.set(0, -0.58 - radLen / 2, 1.54);
    g.add(rad);
  }

  // Stage 3: Hypocotyl Hook / Coleoptile rising upward toward soil surface
  if (growthPct >= 0.16 && growthPct < 0.42) {
    const rise = Math.min(0.68, ((growthPct - 0.16) / 0.22) * 0.68);
    const shoot = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, Math.max(0.08, rise), 7), paleShootMat);
    shoot.position.set(0, -0.48 + rise / 2, 1.54);
    g.add(shoot);

    // Classic curved hypocotyl hook right before breaking soil
    if (growthPct < 0.34) {
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.034, 8, 12, Math.PI), paleShootMat);
      hook.position.set(0.09, -0.48 + rise, 1.54);
      hook.rotation.z = 0.25;
      g.add(hook);
    }
  }

  // Stage 4: Cotyledon pair unfurling right above soil surface (y >= 0.05)
  if (growthPct >= 0.28 && growthPct < 0.56) {
    const open = Math.min(1, (growthPct - 0.28) / 0.16);
    for (const side of [-1, 1]) {
      const cot = new THREE.Mesh(new THREE.BoxGeometry(0.28 * open, 0.03, 0.12 * open), new THREE.MeshStandardMaterial({ color: 0x4ade80 }));
      cot.position.set(side * (0.14 * open), 0.18 + open * 0.12, 1.54);
      cot.rotation.z = side * (0.42 - open * 0.25);
      g.add(cot);
    }
  }

  // Stages 5–7: True Stem + Leaf Canopy + Golden Flower/Grain Head
  if (growthPct >= 0.36) {
    const matureFrac = Math.min(1, (growthPct - 0.34) / 0.66);
    const h = Math.max(0.22, maxH * matureFrac);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.068, h, 8), stemMat);
    stem.position.set(0, h / 2, 0.1);
    g.add(stem);

    // Sub-surface stem collar linking seed root to surface stem
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.56, 7), paleShootMat);
    collar.position.set(0, -0.26, 1.54);
    g.add(collar);

    const leaves = Math.max(2, Math.min(9, Math.round(h * 4.2)));
    for (let i = 0; i < leaves; i++) {
      const frac = (i + 1) / (leaves + 1);
      const lf = new THREE.Mesh(new THREE.BoxGeometry(0.32 + frac * 0.28, 0.03, 0.14), leafMat);
      const ang = (i * 2.15) % (Math.PI * 2);
      lf.position.set(Math.cos(ang) * 0.22, h * (0.22 + frac * 0.66), 0.1 + Math.sin(ang) * 0.22);
      lf.rotation.y = -ang;
      lf.rotation.z = -0.35;
      g.add(lf);
    }

    if (flowerHex && growthPct >= 0.72) {
      const headScale = Math.min(1, (growthPct - 0.72) / 0.2);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.13 * headScale, 0.42 * headScale, 8), new THREE.MeshStandardMaterial({ color: flowerHex }));
      head.position.set(0, h + 0.18 * headScale, 0.1);
      g.add(head);
    }
  }
  return g;
}

export const GrowthSoilMerged3dTab: React.FC<GrowthSoilProps> = ({ soilInfo }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const soilMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const [camPreset, setCamPreset] = useState<'full' | 'germination'>('full');
  const [cropA, setCropA] = useState('Wheat');
  const [cropB, setCropB] = useState('Mustard');
  const [growthPct, setGrowthPct] = useState(0.24); // Start right on lively visible germination!
  const [playing, setPlaying] = useState(true);
  const [moisture, setMoisture] = useState(soilInfo?.moisture ?? 48);
  const [rootDepthPct, setRootDepthPct] = useState(76);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      // Calm smooth progression from Seed Imbibition -> Germination -> Harvest
      setGrowthPct((p) => (p >= 1 ? 0.04 : Number((p + 0.008).toFixed(3))));
    }, 150);
    return () => window.clearInterval(id);
  }, [playing]);

  // 1. Initialize Three.js WebGLRenderer, 5 Named Soil Layers, Sprite Labels & Water Drops ONCE (zero flicker!)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 420;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x162620);
    scene.fog = new THREE.Fog(0x162620, 22, 52);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(6.4, 2.0, 8.8);
    cameraRef.current = camera;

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

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0.45, -0.75, 0.35);
    controlsRef.current = controls;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x3b4f3a, 1.08));
    const sun = new THREE.DirectionalLight(0xfff4d6, 1.3);
    sun.position.set(9, 14, 10);
    scene.add(sun);

    // 5 NAMED UNDERGROUND SOIL HORIZON LAYERS (O, A, B, C, R)
    soilMatsRef.current = [];
    let curY = 0;
    SOIL_HORIZONS.forEach((hz) => {
      const centerY = curY - hz.h / 2;
      const mat = new THREE.MeshStandardMaterial({ color: hz.swatch, roughness: 0.94 });
      soilMatsRef.current.push(mat);

      const box = new THREE.Mesh(new THREE.BoxGeometry(6.8, hz.h, 3.0), mat);
      box.position.set(-0.6, centerY, 0);
      scene.add(box);

      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(6.84, 0.018, 3.03),
        new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.25 })
      );
      seam.position.set(-0.6, curY - hz.h, 0);
      scene.add(seam);

      // 3D Floating Horizon Name Tag directly next to each layer!
      const sprite = createTextSprite(`${hz.code}: ${hz.name}`, `${hz.depth} · ${hz.hindi}`, hz.swatch);
      sprite.position.set(4.55, centerY, 0.8);
      scene.add(sprite);

      const linePts = [new THREE.Vector3(2.82, centerY, 1.48), new THREE.Vector3(3.02, centerY, 1.0)];
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), new THREE.LineBasicMaterial({ color: 0xfde68a })));

      curY -= hz.h;
    });

    // Dynamic group swapped cleanly on every growth/crop/root update (keeps camera & orbit stable!)
    const dynGroup = new THREE.Group();
    dynamicGroupRef.current = dynGroup;
    scene.add(dynGroup);

    // Animated Water Absorption Droplets soaking down through O & A horizons into seeds & roots!
    const dCount = 120;
    const dPts = new Float32Array(dCount * 3);
    for (let i = 0; i < dCount; i++) {
      dPts[i * 3] = -0.6 + (Math.random() - 0.5) * 6.0;
      dPts[i * 3 + 1] = -Math.random() * 2.6;
      dPts[i * 3 + 2] = 1.62;
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPts, 3));
    const drops = new THREE.Points(dGeo, new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.09 }));
    scene.add(drops);

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      controls.update();
      const pos = drops.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - 0.012;
        if (y < -2.6) y = 0;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      ro.disconnect();
      controls.dispose();
      dGeo.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Smoothly move camera preset when user clicks "Zoom Germination" or "Full 5-Layer View"
  useEffect(() => {
    if (!cameraRef.current || !controlsRef.current) return;
    if (camPreset === 'germination') {
      cameraRef.current.position.set(-0.9, -0.15, 4.9);
      controlsRef.current.target.set(-1.35, -0.5, 0.8);
    } else {
      cameraRef.current.position.set(6.4, 2.0, 8.8);
      controlsRef.current.target.set(0.45, -0.75, 0.35);
    }
    controlsRef.current.update();
  }, [camPreset]);

  // 3. Tint topsoil & subsoil dynamically with moisture slider (without rebuilding WebGL!)
  useEffect(() => {
    const mats = soilMatsRef.current;
    if (mats.length < 3) return;
    mats[1].color.setHex(moisture > 55 ? 0x2f1e12 : moisture > 32 ? 0x4b3423 : 0x7c5c42);
    mats[2].color.setHex(moisture > 45 ? 0x6b4528 : 0x8b6239);
  }, [moisture]);

  // 4. Rebuild ONLY the germinating plants, lateral roots & crop stage labels smoothly!
  useEffect(() => {
    const dynGroup = dynamicGroupRef.current;
    if (!dynGroup) return;
    while (dynGroup.children.length > 0) {
      const child = dynGroup.children[0];
      dynGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) {
          const tex = (mat as THREE.SpriteMaterial).map;
          if (tex) tex.dispose();
          mat.dispose();
        }
      });
    }

    const mA = CROP_STAGE_META[cropA] || CROP_STAGE_META.Wheat;
    const mB = CROP_STAGE_META[cropB] || CROP_STAGE_META.Mustard;

    const pA = makeGerminatingPlant(growthPct, mA.maxH, mA.topHex);
    pA.position.set(-2.1, 0, 0);
    dynGroup.add(pA);

    const pB = makeGerminatingPlant(growthPct, mB.maxH, mB.topHex);
    pB.position.set(0.9, 0, 0);
    dynGroup.add(pB);

    const tagA = createTextSprite(cropA, `${Math.round(growthPct * 100)}% Stage`, '#22c55e');
    tagA.scale.set(1.9, 0.44, 1);
    tagA.position.set(-2.1, 0.42 + (growthPct > 0.4 ? Math.min(1.8, growthPct * 1.4) : 0.4), 1.4);
    dynGroup.add(tagA);

    const tagB = createTextSprite(cropB, `${Math.round(growthPct * 100)}% Stage`, '#eab308');
    tagB.scale.set(1.9, 0.44, 1);
    tagB.position.set(0.9, 0.42 + (growthPct > 0.4 ? Math.min(1.8, growthPct * 1.4) : 0.4), 1.4);
    dynGroup.add(tagB);

    if (growthPct >= 0.14) {
      const rootMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.65 });
      const depthM = (0.42 + (rootDepthPct / 100) * 1.85) * Math.min(1, (growthPct - 0.08) / 0.85);
      for (const rx of [-2.1, 0.9]) {
        const latCount = Math.min(7, Math.max(1, Math.round(growthPct * 7)));
        for (let i = 1; i <= latCount; i++) {
          const side = i % 2 === 0 ? 1 : -1;
          const len = (0.28 + (i % 3) * 0.22) * Math.min(1, 0.35 + growthPct * 0.75);
          const lat = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.007, len, 5), rootMat);
          lat.position.set(rx + side * (len * 0.4), -0.58 - (depthM * i) / (latCount + 1), 1.54);
          lat.rotation.z = side * 0.95;
          dynGroup.add(lat);
        }
      }
    }
  }, [cropA, cropB, growthPct, rootDepthPct]);

  const activeGermStep =
    [...GERMINATION_STEPS].reverse().find((s) => growthPct >= s.pct - 0.06) || GERMINATION_STEPS[0];
  const estDaysLeftA = Math.max(0, Math.round((1 - growthPct) * (CROP_STAGE_META[cropA]?.days || 130)));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active Germination / Growth Stage"
          value={activeGermStep.title.replace(/^\d+\.\s*/, '')}
          hint={`${activeGermStep.dayRange} · ${Math.round(growthPct * 100)}% · ~${estDaysLeftA}d left`}
          icon={<Sprout className="h-4 w-4" />}
          tone="green"
        />
        <StatCard label="Soil Horizons Named" value="5 Layers (O→R)" hint={`Moisture ${moisture}% · Root zone ${rootDepthPct}%`} icon={<Layers className="h-4 w-4" />} tone="sky" />
        <StatCard label="Soil Fertility ML" value={soilInfo?.fertilityClass || 'Medium'} hint={soilInfo ? `Score ${soilInfo.healthScore}/100 · pH ${soilInfo.ph}` : 'Real 880-row lab RF'} icon={<FlaskConical className="h-4 w-4" />} tone="amber" />
        <StatCard label="Crops Compared" value={`${cropA} vs ${cropB}`} hint="Seed coat → roots → harvest" tone="default" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="relative rounded-2xl overflow-hidden border border-[#C7D3C7] shadow-lg bg-[#162620]">
            <div ref={mountRef} className="w-full h-[300px] sm:h-[400px] lg:h-[470px]" />
            <div className="absolute top-3 left-3 flex flex-wrap gap-2 pointer-events-none">
              <span className="rounded-full bg-black/75 px-3 py-1 text-[10px] font-bold text-[#FDE68A]">
                {activeGermStep.title} ({activeGermStep.hindi}) — {activeGermStep.dayRange}
              </span>
            </div>
            <div className="absolute bottom-3 right-3 flex gap-2">
              <button
                onClick={() => {
                  setCamPreset('germination');
                  setGrowthPct(0.2);
                  setPlaying(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] px-3 py-1.5 text-[11px] font-bold text-white shadow"
              >
                <ZoomIn className="h-3.5 w-3.5" /> Zoom Germination
              </button>
              <button
                onClick={() => setCamPreset('full')}
                className="inline-flex items-center gap-1 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] px-3 py-1.5 text-[11px] font-bold text-white shadow"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Full 5-Layer View
              </button>
            </div>
          </div>

          {/* 5 Named Soil Layers Reference Table */}
          <SectionCard
            title="Layer-by-Layer Soil Profile (O → A → B → C → R Horizons)"
            subtitle="Every underground layer shown in the 3D cutaway with depth, Hindi name, nutrients & root role"
            right={<StatusBadge variant="info">5 Named Layers</StatusBadge>}
          >
            <div className="overflow-x-auto text-xs">
              <table className="w-full">
                <thead className="bg-[#ECF1EC] text-[#3F5146]">
                  <tr>
                    <th className="p-2 text-left">Layer</th>
                    <th className="p-2 text-left">Name &amp; Hindi</th>
                    <th className="p-2 text-left">Depth</th>
                    <th className="p-2 text-left">Role in Farming</th>
                    <th className="p-2 text-left">Root Zone</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECF1EC]">
                  {SOIL_HORIZONS.map((hz) => (
                    <tr key={hz.code} className="hover:bg-[#F4FAF5]">
                      <td className="p-2 font-extrabold whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-3 w-3 rounded-full border border-black/20 shrink-0" style={{ backgroundColor: hz.swatch }} />
                          {hz.code}
                        </span>
                      </td>
                      <td className="p-2">
                        <div className="font-bold text-[#0A2F1F]">{hz.name}</div>
                        <div className="text-[11px] text-[#5B6D62]">{hz.hindi}</div>
                      </td>
                      <td className="p-2 font-semibold whitespace-nowrap tabular-nums">{hz.depth}</td>
                      <td className="p-2 text-[#46574E]">{hz.role}</td>
                      <td className="p-2 text-[#065F46] font-semibold">{hz.roots}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>

        {/* Right Controls */}
        <SectionCard title="Germination & Soil Controls" subtitle="Seed → Radicle → Hook → Leaf → Harvest" className="lg:col-span-4">
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <button onClick={() => setPlaying((v) => !v)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2F1F] text-white px-4 py-2 font-bold">
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button onClick={() => { setGrowthPct(0.05); setPlaying(true); }} className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4DC] px-3 py-2 font-bold text-[#0A2F1F]">
                <RotateCcw className="h-3.5 w-3.5" /> Replay Seed
              </button>
              <strong className="ml-auto tabular-nums">{Math.round(growthPct * 100)}%</strong>
            </div>

            <div>
              <label className="font-bold">Growth Stage Slider (Seed → Harvest)</label>
              <input type="range" min="0.04" max="1" step="0.01" value={growthPct} onChange={(e) => { setPlaying(false); setGrowthPct(Number(e.target.value)); }} className="w-full accent-[#059669]" />
            </div>

            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3 space-y-1">
              <div className="text-[11px] font-extrabold text-[#065F46]">
                {activeGermStep.title} · {activeGermStep.dayRange}
              </div>
              <div className="text-[11px] font-bold text-[#047857]">{activeGermStep.hindi}</div>
              <p className="text-[11px] text-[#1F3A2C] leading-snug">{activeGermStep.detail}</p>
              <div className="text-[10px] font-semibold text-[#065F46] pt-1">
                3D View: {activeGermStep.partShown}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div><label className="font-bold">Left Crop</label><select value={cropA} onChange={(e) => setCropA(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-semibold">{Object.keys(CROP_STAGE_META).map((c) => <option key={c}>{c}</option>)}</select></div>
              <div><label className="font-bold">Right Crop</label><select value={cropB} onChange={(e) => setCropB(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-semibold">{Object.keys(CROP_STAGE_META).map((c) => <option key={c}>{c}</option>)}</select></div>
            </div>

            <hr className="border-[#E5EBE5]" />
            <div>
              <div className="flex justify-between"><span>Soil Moisture %</span><strong>{moisture}%</strong></div>
              <input type="range" min="10" max="85" value={moisture} onChange={(e) => setMoisture(Number(e.target.value))} className="w-full accent-[#0284C7]" />
            </div>
            <div>
              <div className="flex justify-between"><span>Root Depth Zone</span><strong>{rootDepthPct}%</strong></div>
              <input type="range" min="25" max="100" value={rootDepthPct} onChange={(e) => setRootDepthPct(Number(e.target.value))} className="w-full accent-[#D97706]" />
            </div>
            {soilInfo && (
              <div className="rounded-xl bg-[#0D2419] text-white p-3 space-y-1 tabular-nums text-[11px]">
                <div className="flex justify-between"><span>NPK</span><strong>{soilInfo.npk}</strong></div>
                <div className="flex justify-between"><span>pH / OC / EC</span><strong>{soilInfo.ph} / {soilInfo.oc}% / {soilInfo.ec}</strong></div>
                <div className="text-[#94C9A9]">Deficiencies: {soilInfo.deficienciesCount}</div>
              </div>
            )}
          </div>
        </SectionCard>
      </div>

      {/* Interactive 7-Step Botanical Germination Process Strip */}
      <SectionCard
        title="Proper Seed Germination Process (Click Any Step to Inspect in 3D)"
        subtitle="From dry seed moisture uptake (Imbibition) through Radicle, Hypocotyl Hook, Cotyledons & Mature Harvest"
        right={<StatusBadge variant="good">Interactive 7-Stage Process</StatusBadge>}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
          {GERMINATION_STEPS.map((st) => {
            const isActive = activeGermStep.id === st.id;
            return (
              <button
                key={st.id}
                onClick={() => {
                  setPlaying(false);
                  setGrowthPct(st.pct);
                  if (st.pct <= 0.36) setCamPreset('germination');
                  else setCamPreset('full');
                }}
                className={`text-left rounded-xl border p-2.5 transition-all ${
                  isActive
                    ? 'border-[#059669] bg-[#ECFDF5] shadow-sm ring-1 ring-[#059669]'
                    : 'border-[#DCE4DC] bg-white hover:bg-[#F4F7F4]'
                }`}
              >
                <div className="text-[10px] font-extrabold text-[#059669]">{st.dayRange}</div>
                <div className="text-[11px] font-extrabold text-[#0A2F1F] mt-0.5 leading-snug">{st.title}</div>
                <div className="text-[10px] font-semibold text-[#5B6D62] mt-0.5">{st.hindi}</div>
                <div className="text-[10px] text-[#46574E] mt-1 leading-tight">{st.partShown}</div>
              </button>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
};
