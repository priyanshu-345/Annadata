import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Bug,
  Box,
  Camera,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  Layers,
  MapPin,
  Pause,
  Play,
  Ruler,
  Save,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  StopCircle,
  Tractor,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserGpsPicker, useUserGps } from '../components/UserGpsPicker';
import { FarmLayout3dTab } from '../components/FarmLayout3dTab';
import { GrowthSoilMerged3dTab } from '../components/GrowthSoilMerged3dTab';
import { Machinery3dTab } from '../components/Machinery3dTab';
import { formatInr, PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { API_BASE_URL } from '../config/apiBase';

interface PolyPointM {
  x: number;
  z: number;
  lat: number;
  lng: number;
}

interface TwinPlot {
  id: string;
  name: string;
  crop: string;
  areaAcres: number;
  areaBigha: number;
  sownBigha: number;
  remainingBigha: number;
  sowingPct: number;
  sqMeters: number;
  perimeterM: number;
  gpsLat: number;
  gpsLng: number;
  googleMapsUrl?: string;
  polygonLocalM?: PolyPointM[];
  isRealGpsPolygon?: boolean;
  soilTexture: string;
  waterSource: string;
  ndvi: number;
  healthColor: 'green' | 'yellow' | 'red';
  healthScore: number;
  diseaseHotspot: boolean;
  diseaseNote: string;
  sowingUpdatedAt?: string | null;
}

function pointInPoly2D(x: number, z: number, poly: Array<{ x: number; z: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

interface GrowthProfile {
  crop: string;
  totalDays: number;
  currentDay: number;
  maturityPct: number;
  estHarvestDate: string;
  maxHeightM: number;
  stages: string[];
}

interface ScenePayload {
  gpsCenter: { lat: number; lng: number };
  weather: { source: string; tempC: number; humidityPct: number; rainMm: number; windKmh: number; cloudPct: number };
  plots: TwinPlot[];
  soil: {
    inputs: { ph: number; nitrogen: number; phosphorus: number; potassium: number; organicCarbon: number; ec: number; moisture: number };
    analysis: { healthScore: number; fertilityClass: string; fertilityEngine: string; deficiencies: Array<{ nutrient: string; severity: string }> };
    fromSavedCard: boolean;
  };
  latestDisease: { reportId: string; crop: string; diseaseName: string; hindiName: string; confidencePct: number; severity: string; affectedAreaPct: number; organic: string; chemical: string } | null;
  growthProfiles: GrowthProfile[];
}

interface SimOne {
  cropKey: string;
  cropName: string;
  yieldSource: string;
  yieldQPerAcre: number;
  totalYieldQ: number;
  costInr: number;
  revenueInr: number;
  profitInr: number;
  roiPct: number;
  healthColor: 'green' | 'yellow' | 'red';
  heightFactor: number;
  waterNeedMm: number;
  waterEfficiencyPct: number;
}

const API = `${API_BASE_URL}/api/view`;

const HEALTH_HEX = {
  green: 0x16a34a,
  yellow: 0xeab308,
  red: 0xdc2626,
};

const DISEASE_PROFILES: Record<
  string,
  {
    name: string;
    hindi: string;
    pathogen: string;
    lesionHex: number;
    haloHex: number;
    pestHex: number;
    symptoms: string;
    spreadHow: string;
    parts: string;
    organic: string;
    chemical: string;
  }
> = {
  late_blight: {
    name: 'Late Blight (Pachheti Jhulsa)',
    hindi: 'पछेती झुलसा (फफूँद/ऊमाइसीट)',
    pathogen: 'Phytophthora infestans',
    lesionHex: 0x3b261d,
    haloHex: 0xca8a04,
    pestHex: 0x1c1917,
    symptoms: 'Water-soaked dark lesions on leaf margins expanding fast with white fuzz underside in cool fog (RH ≥82%).',
    spreadHow: 'Day 1–3 lower leaf edges → Day 4–10 wind & dew splash spores up to upper canopy → Day 14+ stem collapse & severe crop loss.',
    parts: 'Leaf margins, Lower canopy, Stems, Tubers/Fruit',
    organic: 'Destroy volunteer crop debris, improve spacing, Trichoderma viride (5 g/L) preventive spray.',
    chemical: 'CIBRC: Preventive Mancozeb 75% WP (600–800 g/ac); Curative Cymoxanil+Mancozeb per KVK label.',
  },
  bacterial_spot: {
    name: 'Bacterial Leaf Spot (Jeewanu)',
    hindi: 'जीवाणु पत्ती धब्बा (बैक्टीरिया)',
    pathogen: 'Xanthomonas spp.',
    lesionHex: 0x261a14,
    haloHex: 0xeab308,
    pestHex: 0x7c2d12,
    symptoms: 'Small water-soaked dark bacterial specks with bright yellow halos; leaves turn ragged and drop early.',
    spreadHow: 'Enters leaf stomata via rain splash, wet tools & insect punctures; multiplies quickly inside humid leaf tissue.',
    parts: 'Leaf stomata, Younger shoots, Fruit surface',
    organic: 'Pseudomonas fluorescens spray, sanitize pruning tools, switch to drip (stop overhead watering).',
    chemical: 'CIBRC: Copper Oxychloride / Streptocycline ONLY after KVK bacterial confirmation.',
  },
  early_blight: {
    name: 'Early Blight (Target Rings)',
    hindi: 'अगेती झुलसा (कंसेंट्रिक छल्ले)',
    pathogen: 'Alternaria solani',
    lesionHex: 0x5c341e,
    haloHex: 0xd97706,
    pestHex: 0x451a03,
    symptoms: 'Concentric bullseye dark brown rings starting on oldest lower leaves with surrounding yellowing.',
    spreadHow: 'Survives in soil debris → splashes onto lower leaves → climbs upward steadily during warm humid weeks.',
    parts: 'Old lower leaves, Petioles, Stem base',
    organic: 'Straw mulch to block soil splash, prune lower 20 cm leaves, Neem oil 1500 ppm (3 ml/L).',
    chemical: 'CIBRC: Mancozeb 75% WP @ 600–800 g/ac or Chlorothalonil per label.',
  },
  powdery_mildew: {
    name: 'Powdery Mildew (Safed Fafund)',
    hindi: 'चूर्णिल आसिता (सफेद पाउडर)',
    pathogen: 'Erysiphe / Podosphaera spp.',
    lesionHex: 0xe2e8f0,
    haloHex: 0x94a3b8,
    pestHex: 0x475569,
    symptoms: 'White talcum-like powdery fungal patches across upper leaf blade causing curling and stunted photosynthesis.',
    spreadHow: 'Windborne dry spores land on upper leaf epidermis → colonize shaded canopy in cool nights.',
    parts: 'Upper leaf blade, Buds, Young stems',
    organic: 'Neem oil 1500 ppm or Potassium Bicarbonate spray; reduce dense canopy & excess Urea.',
    chemical: 'CIBRC: Wettable Sulphur 80% WP (600 g/ac) or Azoxystrobin per label.',
  },
  rust_aphids: {
    name: 'Yellow Rust + Aphid Pests',
    hindi: 'पीला रतुआ + चेपा/माहू कीट',
    pathogen: 'Puccinia spp. + Aphid vectors',
    lesionHex: 0xd97706,
    haloHex: 0xfacc15,
    pestHex: 0x0f172a,
    symptoms: 'Powdery orange/yellow pustules arranged in stripes + clusters of sap-sucking aphid insects curling tender tips.',
    spreadHow: 'Wind blows rust spores across fields while aphids multiply rapidly on Nitrogen-rich tender shoots.',
    parts: 'Leaf blade stripes, Tender shoots, Grain earheads',
    organic: 'Yellow sticky traps (8/ac), Neem oil 1500 ppm, protect ladybird beetles, avoid excess Urea.',
    chemical: 'CIBRC: Propiconazole 25% EC (200 ml/ac) for Rust; verify KVK before any insecticide (protect bees!).',
  },
};

function makeDetailedLeafGroup(infected: boolean, infectionPct: number, prof: (typeof DISEASE_PROFILES)[string], highlightOn: boolean): THREE.Group {
  const g = new THREE.Group();
  // Sculpted leaf silhouette using THREE.Shape
  const sh = new THREE.Shape();
  sh.moveTo(0, -1.55);
  sh.bezierCurveTo(1.15, -1.0, 1.32, 0.55, 0, 1.72);
  sh.bezierCurveTo(-1.32, 0.55, -1.15, -1.0, 0, -1.55);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);

  const baseColor = !infected ? 0x16a34a : infectionPct > 65 ? 0x6b7028 : infectionPct > 35 ? 0x4d7c2b : 0x2f853b;
  const blade = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.55 }));
  blade.castShadow = true;
  g.add(blade);

  // Stem petiole
  const petiole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.75, 8), new THREE.MeshStandardMaterial({ color: 0x2f6f3e }));
  petiole.rotation.x = Math.PI / 2;
  petiole.position.set(0, 0.03, 1.85);
  g.add(petiole);

  // Midrib & lateral veins
  const veinMat = new THREE.MeshStandardMaterial({ color: infected ? 0xa3e635 : 0x86efac, roughness: 0.6 });
  const midrib = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 2.95), veinMat);
  midrib.position.set(0, 0.08, -0.05);
  g.add(midrib);
  for (let i = -3; i <= 3; i++) {
    const zPos = i * 0.36;
    const len = Math.max(0.45, 0.95 - Math.abs(i) * 0.14);
    for (const side of [-1, 1]) {
      const lv = new THREE.Mesh(new THREE.BoxGeometry(len, 0.02, 0.028), veinMat);
      lv.position.set(side * (len * 0.45), 0.08, zPos - 0.1);
      lv.rotation.y = side * -0.45;
      g.add(lv);
    }
  }

  // Infected lesions, chlorotic halos & bacteria/fungal spots scaling with spread!
  if (infected && infectionPct > 4) {
    const spots = [
      { x: -0.35, z: 0.72, r: 0.22 },
      { x: 0.42, z: 0.45, r: 0.19 },
      { x: -0.18, z: 0.15, r: 0.26 },
      { x: 0.55, z: -0.22, r: 0.2 },
      { x: -0.52, z: -0.38, r: 0.24 },
      { x: 0.12, z: -0.78, r: 0.22 },
      { x: -0.22, z: -1.05, r: 0.16 },
      { x: 0.28, z: 0.95, r: 0.17 },
      { x: 0.0, z: -0.35, r: 0.28 },
    ];
    const showCount = Math.max(1, Math.min(spots.length, Math.round((infectionPct / 100) * spots.length)));
    for (let i = 0; i < showCount; i++) {
      const sp = spots[i];
      const scaleR = sp.r * (0.72 + (infectionPct / 100) * 0.55);
      // Yellow chlorotic halo
      const halo = new THREE.Mesh(
        new THREE.CircleGeometry(scaleR * 1.32, 18),
        new THREE.MeshBasicMaterial({ color: prof.haloHex, transparent: true, opacity: 0.78 })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(sp.x, 0.095, sp.z);
      g.add(halo);
      // Necrotic / Bacterial / Mildew lesion core
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(scaleR * 0.85, 16),
        new THREE.MeshStandardMaterial({ color: prof.lesionHex, roughness: 0.85 })
      );
      core.rotation.x = -Math.PI / 2;
      core.position.set(sp.x, 0.102, sp.z);
      g.add(core);
      // Glowing highlight ring for infected part inspection
      if (highlightOn) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(scaleR * 1.38, scaleR * 1.62, 20),
          new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(sp.x, 0.11, sp.z);
        g.add(ring);
      }
    }
  }
  return g;
}

function makePlantGroup(height: number, colorHex: number, infectedPct = 0, flowerColor?: number): THREE.Group {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2f6f3e, roughness: 0.75 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, height, 6), stemMat);
  stem.position.y = height / 2;
  stem.castShadow = true;
  g.add(stem);

  const leafCount = Math.max(2, Math.min(8, Math.round(height * 4.5)));
  for (let i = 0; i < leafCount; i++) {
    const frac = (i + 1) / (leafCount + 1);
    const isInfected = infectedPct > 0 && (i / leafCount) * 100 < infectedPct;
    const leafMat = new THREE.MeshStandardMaterial({
      color: isInfected ? 0x991b1b : colorHex,
      emissive: isInfected ? 0x450a0a : 0x000000,
      roughness: 0.6,
    });
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.28 + frac * 0.25, 0.03, 0.14), leafMat);
    const angle = (i * 2.15) % (Math.PI * 2);
    leaf.position.set(Math.cos(angle) * 0.18, height * (0.28 + frac * 0.62), Math.sin(angle) * 0.18);
    leaf.rotation.y = -angle;
    leaf.rotation.z = -0.35;
    leaf.castShadow = true;
    g.add(leaf);
  }
  if (flowerColor && height >= 0.75) {
    const top = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.34, 6),
      new THREE.MeshStandardMaterial({ color: flowerColor, roughness: 0.5 })
    );
    top.position.y = height + 0.14;
    g.add(top);
  }
  return g;
}

export const View3dPortalPage: React.FC = () => {
  const { activeFarm } = useApp();
  const { userGps, setUserGps } = useUserGps();
  const [showGpsPicker, setShowGpsPicker] = useState(false);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [tab, setTab] = useState<'twin' | 'growth_soil' | 'machinery' | 'disease' | 'sim' | 'layout'>('layout');
  const [sceneData, setSceneData] = useState<ScenePayload | null>(null);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);
  const [twinCrop, setTwinCrop] = useState('Wheat');
  const [twinSownBigha, setTwinSownBigha] = useState(0);
  const [sowingToast, setSowingToast] = useState<string | null>(null);
  const [twinFocusReal, setTwinFocusReal] = useState(true);

  // Module 2: Growth controls
  const [growthProgress, setGrowthProgress] = useState(0.55);
  const [growthPlaying, setGrowthPlaying] = useState(true);
  const [growthCropA, setGrowthCropA] = useState('Wheat');
  const [growthCropB, setGrowthCropB] = useState('Maize');

  // Module 3: 3D Crop Disease Visualization & Live Bacteria/Pest Camera
  const [diseaseViewMode, setDiseaseViewMode] = useState<'leaf' | 'plant'>('leaf');
  const [diseaseKey, setDiseaseKey] = useState<string>('late_blight');
  const [spreadDay, setSpreadDay] = useState<number>(9);
  const [spreadPlaying, setSpreadPlaying] = useState<boolean>(false);
  const [highlightParts, setHighlightParts] = useState<boolean>(true);
  const [severityPct, setSeverityPct] = useState(48);
  const [sprayOn, setSprayOn] = useState(false);

  // Live Camera bacteria/pest scan directly inside Tab 3
  const camVideoRef = useRef<HTMLVideoElement | null>(null);
  const camCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const [camActive, setCamActive] = useState(false);
  const [camFacing3d, setCamFacing3d] = useState<'environment' | 'user'>('environment');
  const [camBusy, setCamBusy] = useState(false);
  const [camResult, setCamResult] = useState<{
    isLeaf: boolean;
    diseaseName: string;
    hindiName: string;
    confidencePct: number;
    severity: string;
    affectedAreaPct: number;
    engine: string;
    ttaAgreement?: number;
    ttaViews?: number;
    damageRisk: string;
  } | null>(null);
  const [camErr, setCamErr] = useState<string | null>(null);

  useEffect(() => {
    if (camActive && camVideoRef.current && camStreamRef.current) {
      camVideoRef.current.srcObject = camStreamRef.current;
      camVideoRef.current.play().catch(() => {});
    }
  }, [camActive]);

  useEffect(() => {
    return () => {
      if (camStreamRef.current) camStreamRef.current.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  useEffect(() => {
    if (tab !== 'disease' || !spreadPlaying) return;
    const id = window.setInterval(() => {
      setSpreadDay((d) => (d >= 21 ? 1 : d + 1));
    }, 650);
    return () => window.clearInterval(id);
  }, [tab, spreadPlaying]);

  const startDiseaseCam = async (mode: 'environment' | 'user' = camFacing3d) => {
    setCamErr(null);
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((tr) => tr.stop());
      camStreamRef.current = null;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: mode } }, audio: false });
      camStreamRef.current = s;
      setCamFacing3d(mode);
      setCamActive(true);
    } catch {
      setCamErr('Camera permission blocked or unavailable.');
    }
  };

  const stopDiseaseCam = () => {
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((tr) => tr.stop());
      camStreamRef.current = null;
    }
    setCamActive(false);
  };

  const scanLeafIn3d = async () => {
    const v = camVideoRef.current;
    const c = camCanvasRef.current;
    if (!v || !c || v.readyState < 2) return;
    setCamBusy(true);
    setCamErr(null);
    try {
      c.width = 320;
      c.height = 320;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const side = Math.min(v.videoWidth, v.videoHeight);
      ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, 320, 320);
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.88));
      if (!blob) return;
      const fd = new FormData();
      fd.append('file', blob, 'leaf3d.jpg');
      fd.append('crop', activeFarm.currentCrop || 'Tomato');
      fd.append('saveReport', 'false');
      const resp = await fetch(`${API_BASE_URL}/api/module-f/analyze`, { method: 'POST', body: fd });
      if (!resp.ok) throw new Error('api');
      const d = await resp.json();
      const aff = Number(d.affectedAreaPct || 0);
      const damageRisk = !d.isLeaf
        ? 'Pending Clear Leaf'
        : d.status === 'Healthy'
        ? 'Low (Healthy)'
        : aff >= 35
        ? 'HIGH — Crop loss risk!'
        : aff >= 15
        ? 'Moderate — Treat soon'
        : 'Low–Moderate';
      setCamResult({
        isLeaf: d.isLeaf !== false,
        diseaseName: d.diseaseName,
        hindiName: d.hindiName,
        confidencePct: d.confidencePct,
        severity: d.severity,
        affectedAreaPct: aff,
        engine: d.engine,
        ttaAgreement: d.ttaAgreement,
        ttaViews: d.ttaViews,
        damageRisk,
      });
      if (d.isLeaf !== false) {
        const low = String(d.diseaseName || '').toLowerCase();
        if (low.includes('bacterial')) setDiseaseKey('bacterial_spot');
        else if (low.includes('early blight')) setDiseaseKey('early_blight');
        else if (low.includes('mildew')) setDiseaseKey('powdery_mildew');
        else if (low.includes('rust') || low.includes('mite')) setDiseaseKey('rust_aphids');
        else setDiseaseKey('late_blight');
        setSeverityPct(Math.max(15, Math.min(95, Math.round(aff || 40))));
        setSpreadDay(Math.max(2, Math.min(21, Math.round((aff / 100) * 21) || 6)));
      }
    } catch {
      setCamErr('Could not reach backend port 8010.');
    } finally {
      setCamBusy(false);
    }
  };

  // Module 4: Soil & Root controls
  const [soilMoisture, setSoilMoisture] = useState(38);
  const [rootDepthPct, setRootDepthPct] = useState(72);

  // Module 5: Simulator controls
  const [simCropA, setSimCropA] = useState('wheat');
  const [simCropB, setSimCropB] = useState('mustard');
  const [fertFactor, setFertFactor] = useState(1.0);
  const [irrMm, setIrrMm] = useState(420);
  const [diseaseRisk, setDiseaseRisk] = useState<'none' | 'moderate' | 'severe'>('none');
  const [simRes, setSimRes] = useState<{ scenarioA: SimOne; scenarioB: SimOne; winner: string; deltaProfitInr: number } | null>(null);

  const loadScene = () => {
    if (!userGps) return;
    fetch(`${API}/scene?lat=${userGps.lat}&lng=${userGps.lng}&crop=${encodeURIComponent(activeFarm.currentCrop)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ScenePayload | null) => {
        if (!d) return;
        setSceneData(d);
        if (d.plots.length > 0) {
          const target = d.plots.find((p) => p.id === selectedPlotId) || d.plots[0];
          if (!selectedPlotId) setSelectedPlotId(target.id);
          setTwinCrop(target.crop);
          setTwinSownBigha(target.sownBigha);
        }
        setSoilMoisture(d.soil.inputs.moisture || 38);
        if (d.latestDisease?.affectedAreaPct) setSeverityPct(Math.max(15, Math.min(90, Math.round(d.latestDisease.affectedAreaPct))));
      })
      .catch(() => {});
  };

  // Fetch real unified scene data ONLY after user picks their GPS location
  useEffect(() => {
    if (!userGps) {
      setSceneData(null);
      return;
    }
    loadScene();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userGps?.lat, userGps?.lng, activeFarm.currentCrop]);

  const handleSelectPlot = (p: TwinPlot) => {
    setSelectedPlotId(p.id);
    setTwinCrop(p.crop);
    setTwinSownBigha(p.sownBigha);
  };

  const saveSowingProgress = async () => {
    const plot = sceneData?.plots.find((p) => p.id === selectedPlotId) || sceneData?.plots[0];
    if (!plot) return;
    const res = await fetch(`${API}/sowing-progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plotId: plot.id,
        crop: twinCrop,
        sownBigha: twinSownBigha,
        totalBigha: Math.max(0.01, plot.areaBigha),
      }),
    });
    if (res.ok) {
      const saved = await res.json();
      setSceneData((prev) =>
        prev
          ? {
              ...prev,
              plots: prev.plots.map((pl) =>
                pl.id === plot.id
                  ? {
                      ...pl,
                      crop: saved.crop,
                      sownBigha: saved.sownBigha,
                      remainingBigha: saved.remainingBigha,
                      sowingPct: saved.sowingPct,
                      sowingUpdatedAt: saved.updatedAt,
                    }
                  : pl
              ),
            }
          : prev
      );
      setSowingToast(`Saved: ${saved.crop} — ${saved.sownBigha}/${saved.totalBigha} Bigha (${saved.sowingPct}%) sown!`);
      setTimeout(() => setSowingToast(null), 4000);
    }
  };

  // Run live ML simulation when Module 5 sliders change
  useEffect(() => {
    fetch(`${API}/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cropA: simCropA,
        cropB: simCropB,
        areaAcres: activeFarm.areaAcres || 2.4,
        state: 'Uttar Pradesh',
        district: 'LUCKNOW',
        fertilizerFactor: fertFactor,
        irrigationMm: irrMm,
        diseaseRisk,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setSimRes(d); })
      .catch(() => {});
  }, [simCropA, simCropB, fertFactor, irrMm, diseaseRisk, activeFarm.areaAcres]);

  // Growth auto-animation moved into merged GrowthSoilMerged3dTab component

  // MAIN THREE.JS SCENE BUILDER (clean dispose on every tab/state change!)
  useEffect(() => {
    const container = mountRef.current;
    if (tab === 'layout' || tab === 'growth_soil' || tab === 'machinery' || !container || !userGps) return;

    const width = container.clientWidth || 720;
    const height = 430;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const isRainy = (sceneData?.weather?.rainMm ?? 0) >= 0.4;
    scene.background = new THREE.Color(isRainy ? 0x9ab3c2 : 0xdbeafe);
    scene.fog = new THREE.Fog(0xe5f0ea, 22, 52);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;

    // Lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0x3b4f3a, 0.95);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4d6, 1.35);
    sun.position.set(8, 14, 7);
    sun.castShadow = true;
    scene.add(sun);

    const animatedRefs: {
      sway?: THREE.Object3D[];
      hotspots?: THREE.Mesh[];
      pests?: THREE.Object3D[];
      spray?: THREE.Points;
      spores?: THREE.Points;
      waterDrops?: THREE.Points;
    } = { sway: [], hotspots: [], pests: [] };

    if (tab === 'twin') {
      const activePlot = sceneData?.plots.find((p) => p.id === selectedPlotId) || sceneData?.plots[0];
      const realPoly = activePlot?.polygonLocalM || [];
      const useRealPoly = twinFocusReal && activePlot && realPoly.length >= 3;

      // Ground plane
      const ground = new THREE.Mesh(
        new THREE.BoxGeometry(16, 0.45, 14),
        new THREE.MeshStandardMaterial({ color: 0x3b4d37, roughness: 0.98 })
      );
      ground.position.y = -0.225;
      ground.receiveShadow = true;
      scene.add(ground);

      // Subtle compass reference grid
      const grid = new THREE.GridHelper(15, 15, 0x6b7280, 0x4b5563);
      grid.position.y = 0.01;
      (grid.material as THREE.Material).transparent = true;
      (grid.material as THREE.Material).opacity = 0.25;
      scene.add(grid);

      if (useRealPoly && activePlot) {
        camera.position.set(8.2, 7.6, 9.2);
        controls.target.set(0, 0.3, 0);

        const xs = realPoly.map((p) => p.x);
        const zs = realPoly.map((p) => p.z);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minZ = Math.min(...zs);
        const maxZ = Math.max(...zs);
        const span = Math.max(maxX - minX, maxZ - minZ, 1);
        const scale = 8.8 / span;
        const scaledPoly = realPoly.map((p) => ({ x: p.x * scale, z: p.z * scale }));

        // Build exact extruded real GPS field slab using THREE.Shape (shape Y maps to -Z after rotateX(-PI/2))
        const shape = new THREE.Shape();
        scaledPoly.forEach((pt, idx) => {
          if (idx === 0) shape.moveTo(pt.x, -pt.z);
          else shape.lineTo(pt.x, -pt.z);
        });
        shape.closePath();

        const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false });
        extrudeGeo.rotateX(-Math.PI / 2);
        const slabMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.92 });
        const slab = new THREE.Mesh(extrudeGeo, slabMat);
        slab.position.y = 0;
        slab.receiveShadow = true;
        scene.add(slab);

        // Glowing golden GPS perimeter border (exact field boundary!)
        const borderPts = scaledPoly.map((pt) => new THREE.Vector3(pt.x, 0.25, pt.z));
        const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
        const borderLine = new THREE.LineLoop(borderGeo, new THREE.LineBasicMaterial({ color: 0xfbbf24 }));
        scene.add(borderLine);

        // Corner GPS stake markers
        scaledPoly.forEach((pt) => {
          const stake = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.08, 0.62, 8),
            new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46 })
          );
          stake.position.set(pt.x, 0.31, pt.z);
          scene.add(stake);
        });

        // Live sowing progress line inside the exact field shape (West -> East)
        const livePct = activePlot.areaBigha > 0 ? Math.min(1, Math.max(0, twinSownBigha / activePlot.areaBigha)) : 0;
        const sMinX = minX * scale;
        const sMaxX = maxX * scale;
        const sMinZ = minZ * scale;
        const sMaxZ = maxZ * scale;
        const cutoffX = sMinX + (sMaxX - sMinX) * livePct;
        const cropHex = HEALTH_HEX[activePlot.healthColor];
        const flowerHex = twinCrop.toLowerCase().includes('mustard') ? 0xfacc15 : undefined;

        for (let z = sMinZ + 0.35; z <= sMaxZ - 0.35; z += 0.68) {
          for (let x = sMinX + 0.35; x <= sMaxX - 0.35; x += 0.68) {
            if (!pointInPoly2D(x, z, scaledPoly)) continue;
            if (x <= cutoffX) {
              // SOWN area -> standing 3D crop rows!
              const plant = makePlantGroup(0.55 + activePlot.ndvi * 0.72, cropHex, 0, flowerHex);
              plant.position.set(x, 0.22, z);
              scene.add(plant);
              animatedRefs.sway!.push(plant);
            } else {
              // UNSOWN area -> ploughed brown furrow mound!
              const mound = new THREE.Mesh(
                new THREE.BoxGeometry(0.5, 0.1, 0.26),
                new THREE.MeshStandardMaterial({ color: 0x7c5433, roughness: 0.95 })
              );
              mound.position.set(x, 0.26, z);
              scene.add(mound);
            }
          }
        }
      } else {
        camera.position.set(9.5, 8.2, 10.5);
        controls.target.set(0, 0.4, 0);

        const canal = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 12.6), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25, metalness: 0.2 }));
        canal.position.set(0, 0.03, 0);
        scene.add(canal);

        const plots = (sceneData?.plots || []).slice(0, 4);
        const coords = [[-3.4, -2.8], [3.4, -2.8], [-3.4, 2.8], [3.4, 2.8]];
        plots.forEach((p, idx) => {
          const [px, pz] = coords[idx % 4];
          const col = HEALTH_HEX[p.healthColor];
          const isSel = p.id === selectedPlotId;
          const livePct = isSel && p.areaBigha > 0 ? Math.min(1, Math.max(0, twinSownBigha / p.areaBigha)) : p.sowingPct / 100;

          const pad = new THREE.Mesh(
            new THREE.BoxGeometry(5.2, 0.14, 4.4),
            new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.9 })
          );
          pad.position.set(px, 0.07, pz);
          pad.receiveShadow = true;
          scene.add(pad);

          if (isSel) {
            const border = new THREE.Mesh(new THREE.BoxGeometry(5.45, 0.08, 4.65), new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x78350f }));
            border.position.set(px, 0.04, pz);
            scene.add(border);
          }

          const cutX = -2.0 + 4.0 * livePct;
          for (let r = -1.6; r <= 1.6; r += 0.8) {
            for (let c = -2.0; c <= 2.0; c += 0.8) {
              if (c <= cutX) {
                const plant = makePlantGroup(0.6 + p.ndvi * 0.65, col, p.diseaseHotspot && r > 0.4 && c < -0.2 ? 60 : 0, p.crop.includes('Mustard') ? 0xfacc15 : undefined);
                plant.position.set(px + c, 0.14, pz + r);
                scene.add(plant);
                animatedRefs.sway!.push(plant);
              } else {
                const mound = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.3), new THREE.MeshStandardMaterial({ color: 0x7c5433 }));
                mound.position.set(px + c, 0.18, pz + r);
                scene.add(mound);
              }
            }
          }

          if (p.diseaseHotspot) {
            const ring = new THREE.Mesh(
              new THREE.RingGeometry(0.45, 0.72, 24),
              new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
            );
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(px - 0.9, 0.22, pz + 0.9);
            scene.add(ring);
            animatedRefs.hotspots!.push(ring);
          }
        });
      }
    } else if (tab === 'disease') {
      const prof = DISEASE_PROFILES[diseaseKey] || DISEASE_PROFILES.late_blight;
      const spreadPct = Math.min(100, Math.round((spreadDay / 21) * 100));
      const baseSev = Math.round(severityPct * 0.45 + spreadPct * 0.55);
      const effectiveSev = sprayOn ? Math.max(8, Math.round(baseSev * 0.28)) : baseSev;

      if (diseaseViewMode === 'leaf') {
        camera.position.set(0, 4.9, 3.6);
        controls.target.set(0, 0, 0);

        const labDesk = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.25, 4.8), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }));
        labDesk.position.y = -0.2;
        scene.add(labDesk);

        // LEFT: Macro Healthy 3D Leaf
        const healthyLeaf = makeDetailedLeafGroup(false, 0, prof, false);
        healthyLeaf.position.set(-2.0, 0.1, 0);
        healthyLeaf.rotation.z = 0.06;
        scene.add(healthyLeaf);

        // RIGHT: Macro Infected 3D Leaf (spots/halos/bacteria scale with Spread Day & Highlight!)
        const infectedLeaf = makeDetailedLeafGroup(true, effectiveSev, prof, highlightParts);
        infectedLeaf.position.set(2.0, 0.1, 0);
        infectedLeaf.rotation.z = -0.06;
        scene.add(infectedLeaf);

        // Crawling 3D bacteria / insect vectors right over the infected leaf blade
        const pestCount = sprayOn ? 1 : Math.max(3, Math.round((effectiveSev / 100) * 11));
        for (let i = 0; i < pestCount; i++) {
          const pest = new THREE.Mesh(
            new THREE.SphereGeometry(0.065, 10, 10),
            new THREE.MeshStandardMaterial({ color: prof.pestHex, emissive: highlightParts ? 0x991b1b : 0x000000 })
          );
          pest.userData = { angle: (i / pestCount) * Math.PI * 2, height: 0.34 + (i % 2) * 0.1, radius: 0.32 + (i % 3) * 0.28, centerX: 2.0 };
          scene.add(pest);
          animatedRefs.pests!.push(pest);
        }

        // Spray mist directly over right infected leaf
        if (sprayOn) {
          const pts = new Float32Array(200 * 3);
          for (let i = 0; i < 200; i++) {
            pts[i * 3] = 2.0 + (Math.random() - 0.5) * 2.2;
            pts[i * 3 + 1] = Math.random() * 2.2 + 0.3;
            pts[i * 3 + 2] = (Math.random() - 0.5) * 2.6;
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
          const mist = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.08, transparent: true, opacity: 0.85 }));
          scene.add(mist);
          animatedRefs.spray = mist;
        }
      } else {
        camera.position.set(0, 2.8, 6.2);
        controls.target.set(0, 1.0, 0);

        const floor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 3.6), new THREE.MeshStandardMaterial({ color: 0x4f3d2d }));
        floor.position.y = -0.18;
        scene.add(floor);

        // Healthy Plant (left)
        const healthy = makePlantGroup(2.1, 0x16a34a, 0);
        healthy.position.set(-1.7, 0, 0);
        scene.add(healthy);

        // Diseased Plant (right) — scales infected leaves upward with Spread Day!
        const diseased = makePlantGroup(2.0, 0x65a30d, effectiveSev);
        diseased.position.set(1.7, 0, 0);
        scene.add(diseased);

        // Highlight pulsing rings on infected zones (lower leaves -> mid -> canopy)
        if (highlightParts) {
          const heights = [0.65, 1.25, 1.75];
          const zones = effectiveSev >= 65 ? 3 : effectiveSev >= 35 ? 2 : 1;
          for (let i = 0; i < zones; i++) {
            const ring = new THREE.Mesh(
              new THREE.RingGeometry(0.55, 0.68, 28),
              new THREE.MeshBasicMaterial({ color: i === 0 ? 0xef4444 : 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
            );
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(1.7, heights[i], 0);
            scene.add(ring);
            animatedRefs.hotspots!.push(ring);
          }
        }

        // Animated rising spore / bacteria spread particles climbing up the plant!
        if (!sprayOn && spreadDay >= 2) {
          const spCount = Math.min(180, 30 + spreadDay * 6);
          const sPts = new Float32Array(spCount * 3);
          for (let i = 0; i < spCount; i++) {
            sPts[i * 3] = 1.7 + (Math.random() - 0.5) * 1.3;
            sPts[i * 3 + 1] = Math.random() * 2.1 + 0.1;
            sPts[i * 3 + 2] = (Math.random() - 0.5) * 1.3;
          }
          const sGeo = new THREE.BufferGeometry();
          sGeo.setAttribute('position', new THREE.BufferAttribute(sPts, 3));
          const spores = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: prof.haloHex, size: 0.065, transparent: true, opacity: 0.8 }));
          scene.add(spores);
          animatedRefs.spores = spores;
        }

        // Animated 3D Pest Models orbiting diseased plant
        const pestCount = sprayOn ? 1 : Math.max(2, Math.round((effectiveSev / 100) * 10));
        for (let i = 0; i < pestCount; i++) {
          const pest = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshStandardMaterial({ color: prof.pestHex, emissive: 0x7c2d12 }));
          pest.userData = { angle: (i / pestCount) * Math.PI * 2, height: 0.85 + (i % 3) * 0.45, radius: 0.62 + (i % 2) * 0.25, centerX: 1.7 };
          scene.add(pest);
          animatedRefs.pests!.push(pest);
        }

        if (sprayOn) {
          const pts = new Float32Array(220 * 3);
          for (let i = 0; i < 220; i++) {
            pts[i * 3] = 1.7 + (Math.random() - 0.5) * 1.4;
            pts[i * 3 + 1] = Math.random() * 2.5 + 0.5;
            pts[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
          const mist = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.08, transparent: true, opacity: 0.85 }));
          scene.add(mist);
          animatedRefs.spray = mist;
        }
      }
    } else if (tab === 'sim') {
      camera.position.set(0, 4.4, 8.8);
      controls.target.set(0, 0.6, 0);

      const sA = simRes?.scenarioA;
      const sB = simRes?.scenarioB;
      const base = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.38, 4.6), new THREE.MeshStandardMaterial({ color: 0x4b3828 }));
      base.position.y = -0.19;
      scene.add(base);

      [
        { x: -2.6, sim: sA },
        { x: 2.6, sim: sB },
      ].forEach((slot) => {
        const col = slot.sim ? HEALTH_HEX[slot.sim.healthColor] : 0x16a34a;
        const hf = slot.sim?.heightFactor ?? 0.9;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.1, 3.8), new THREE.MeshStandardMaterial({ color: slot.sim?.healthColor === 'red' ? 0x5c2424 : 0x264b2c }));
        pad.position.set(slot.x, 0.05, 0);
        scene.add(pad);
        for (let r = -1.2; r <= 1.2; r += 0.8) {
          for (let c = -1.4; c <= 1.4; c += 0.7) {
            const p = makePlantGroup(0.55 + hf * 1.15, col, diseaseRisk === 'severe' ? 65 : diseaseRisk === 'moderate' ? 30 : 0);
            p.position.set(slot.x + c, 0.1, r);
            scene.add(p);
            animatedRefs.sway!.push(p);
          }
        }
      });
    }

    // Animation loop
    let frameId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      controls.update();

      animatedRefs.sway?.forEach((p, idx) => {
        p.rotation.z = Math.sin(t * 1.6 + idx * 0.5) * 0.04;
      });
      animatedRefs.hotspots?.forEach((h) => {
        const s = 1 + Math.sin(t * 3.5) * 0.18;
        h.scale.set(s, s, 1);
      });
      animatedRefs.pests?.forEach((pest) => {
        const d = pest.userData;
        const a = d.angle + t * 1.8;
        pest.position.set((d.centerX ?? 1.7) + Math.cos(a) * d.radius, d.height + Math.sin(t * 3 + d.angle) * 0.08, Math.sin(a) * d.radius);
      });
      if (animatedRefs.spores) {
        const pos = animatedRefs.spores.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) + 0.012;
          if (y > 2.3) y = 0.1;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
      if (animatedRefs.spray) {
        const pos = animatedRefs.spray.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) - 0.045;
          if (y < 0.1) y = 2.9;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
      if (animatedRefs.waterDrops) {
        const pos = animatedRefs.waterDrops.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) - 0.015;
          if (y < -2.3) y = 0.0;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      controls.dispose();
      renderer.dispose();
    };
  }, [userGps, tab, sceneData, selectedPlotId, twinFocusReal, twinSownBigha, twinCrop, growthProgress, growthCropA, growthCropB, diseaseViewMode, diseaseKey, spreadDay, highlightParts, severityPct, sprayOn, soilMoisture, rootDepthPct, simRes, diseaseRisk]);

  const selectedPlot = sceneData?.plots.find((p) => p.id === selectedPlotId) || sceneData?.plots[0];
  const liveViewLat = selectedPlot?.isRealGpsPolygon ? selectedPlot.gpsLat : userGps?.lat ?? null;
  const liveViewLng = selectedPlot?.isRealGpsPolygon ? selectedPlot.gpsLng : userGps?.lng ?? null;
  const liveSowingPct = selectedPlot && selectedPlot.areaBigha > 0 ? Math.min(100, Math.round((twinSownBigha / selectedPlot.areaBigha) * 1000) / 10) : 0;
  const liveRemainingBigha = selectedPlot ? Math.max(0, Number((selectedPlot.areaBigha - twinSownBigha).toFixed(3))) : 0;
  const activeGrowthA = sceneData?.growthProfiles.find((g) => g.crop === growthCropA);
  const stageIdx = Math.min(5, Math.floor(growthProgress * 6));

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="VIEW · Dedicated 3D Interactive Farm Portal (Your Chosen GPS + Live View + Real ML)"
        title="View — 3D Farm Digital Twin, Growth, Disease, Soil & Simulator"
        subtitle="First pick your exact GPS location (Live GPS, Village Search, or Google Maps Lat/Lng) — we never auto-load a fake location. Then view live satellite, weather & 3D twin right at your khet."
        actions={
          userGps && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowGpsPicker((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#DCE4DC] hover:border-[#0A2F1F] px-3 py-2 text-xs font-bold text-[#0A2F1F]"
              >
                <MapPin className="h-3.5 w-3.5 text-[#059669]" /> {showGpsPicker ? 'Hide GPS Picker' : 'Change My GPS'}
              </button>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${liveViewLat ?? userGps.lat},${liveViewLng ?? userGps.lng}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] px-3.5 py-2 text-xs font-bold text-white shadow"
              >
                <MapPin className="h-3.5 w-3.5" /> Open in Google Maps <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )
        }
      />

      {/* Unified 3D Portal Module Switcher (Growth+Soil MERGED + New Machinery/Combine Tab!) */}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 border border-[#DCE4DC] shadow-sm">
        {[
          { id: 'layout', label: '★ 3D Farm Layout, Pump & Records', icon: Box },
          { id: 'growth_soil', label: '2. 3D Growth, Harvest & Soil Roots', icon: Sprout },
          { id: 'machinery', label: '3. 3D Machinery & Live Combine', icon: Tractor },
          { id: 'twin', label: '1. GPS Farm Digital Twin', icon: MapPin },
          { id: 'disease', label: '4. 3D Disease & Pest', icon: Bug },
          { id: 'sim', label: '5. 3D Smart Simulator', icon: SlidersHorizontal },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                tab === item.id ? 'bg-[#0A2F1F] text-white shadow-sm' : 'text-[#46574E] hover:bg-[#ECF1EC]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'layout' ? (
        <FarmLayout3dTab />
      ) : tab === 'growth_soil' ? (
        <GrowthSoilMerged3dTab
          soilInfo={
            sceneData
              ? {
                  fertilityClass: sceneData.soil.analysis.fertilityClass,
                  healthScore: sceneData.soil.analysis.healthScore,
                  fertilityEngine: sceneData.soil.analysis.fertilityEngine,
                  npk: `${sceneData.soil.inputs.nitrogen} / ${sceneData.soil.inputs.phosphorus} / ${sceneData.soil.inputs.potassium}`,
                  ph: sceneData.soil.inputs.ph,
                  oc: sceneData.soil.inputs.organicCarbon,
                  ec: sceneData.soil.inputs.ec,
                  moisture: sceneData.soil.inputs.moisture,
                  deficienciesCount: sceneData.soil.analysis.deficiencies.length,
                }
              : null
          }
        />
      ) : tab === 'machinery' ? (
        <Machinery3dTab />
      ) : (
        <>
      {/* User-controlled GPS selector: mandatory before showing GPS-linked live views, collapsible afterwards */}
      {(!userGps || showGpsPicker) && (
        <UserGpsPicker
          value={userGps}
          onSelect={(loc) => {
            setUserGps(loc);
            setShowGpsPicker(false);
          }}
          onClear={() => {
            setUserGps(null);
            setSceneData(null);
            setSelectedPlotId(null);
          }}
          title={!userGps ? 'Step 1: Choose Your Exact Khet GPS Location First' : 'Change Your Active GPS Location'}
          subtitle="Apna exact location khud choose karein (Live GPS, Village/City Search, ya Google Maps se Lat/Lng paste karke) — uske baad hi yaha ka live satellite aur 3D view dikhega."
        />
      )}

      {!userGps ? (
        <div className="rounded-2xl border border-dashed border-[#A7F3D0] bg-[#F4FAF5] p-6 text-center space-y-2">
          <div className="text-sm font-extrabold text-[#0A2F1F]">No GPS Location Selected Yet</div>
          <p className="text-xs text-[#46574E] max-w-xl mx-auto">
            Hum apne se koi hardcoded/fake location (jaise Malihabad demo pin) load nahi kar rahe hain. Upar diye gaye <strong>Option 1 (Use My Live GPS)</strong>, <strong>Option 2 (Search Village / City)</strong>, ya <strong>Option 3 (Paste Lat, Lng)</strong> se apni location select karein — ya bina GPS ke seedha <strong>★ 3D Farm Layout, Pump &amp; Records</strong> tab use karein!
          </p>
        </div>
      ) : (
        <>
          <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs text-[#065F46] flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">
              Live View Locked To: <span className="text-[#0A2F1F]">{userGps.label}</span> ({userGps.lat.toFixed(6)}°N, {userGps.lng.toFixed(6)}°E)
            </span>
            <Link to="/land-measurer" className="inline-flex items-center gap-1 font-extrabold text-[#0369A1] hover:underline">
              <Ruler className="h-3.5 w-3.5" /> Walk / Draw Exact Field Border at This GPS →
            </Link>
          </div>

      {/* Main 3D Viewport + Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-3">
          <div className="relative rounded-2xl overflow-hidden border border-[#C7D3C7] shadow-lg bg-[#0D2419]">
            <div ref={mountRef} className="w-full h-[290px] sm:h-[380px] lg:h-[430px]" />
            <div className="absolute top-3 left-3 flex flex-wrap gap-2 pointer-events-none">
              <span className="rounded-full bg-black/65 backdrop-blur px-3 py-1 text-[10px] font-bold text-white">
                {tab === 'twin' ? 'Drag to Orbit · Scroll to Zoom' : tab === 'disease' ? (sprayOn ? 'Bio-IPM Spray Active' : 'Healthy vs Diseased') : 'Live Yield ML Twin'}
              </span>
              {sceneData && (
                <span className="rounded-full bg-[#0A2F1F]/80 px-3 py-1 text-[10px] font-bold text-emerald-200">
                  Live {sceneData.weather.tempC}°C · RH {sceneData.weather.humidityPct}%
                </span>
              )}
            </div>
          </div>

          {/* Geo-Tag Google Satellite Preview strip inside Module 1 */}
          {tab === 'twin' && userGps && liveViewLat !== null && liveViewLng !== null && (
            <div className="rounded-2xl border border-[#DCE4DC] bg-white p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center text-xs">
              <iframe
                key={`${liveViewLat.toFixed(5)},${liveViewLng.toFixed(5)}`}
                title="GPS Geotag Satellite"
                src={`https://maps.google.com/maps?q=${liveViewLat},${liveViewLng}&t=k&z=19&output=embed`}
                className="w-full h-[145px] rounded-xl border border-[#DCE4DC] sm:col-span-1"
                loading="lazy"
              />
              <div className="sm:col-span-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-[#0A2F1F] text-sm">
                    {selectedPlot?.isRealGpsPolygon ? selectedPlot.name : userGps.label}
                  </div>
                  <StatusBadge variant={selectedPlot?.isRealGpsPolygon ? 'good' : 'info'}>
                    {selectedPlot?.isRealGpsPolygon ? 'Real GPS Polygon Verified' : 'Your Chosen GPS Live View'}
                  </StatusBadge>
                </div>
                <div className="text-[#46574E] tabular-nums">
                  GPS: <code>{liveViewLat.toFixed(5)}°N, {liveViewLng.toFixed(5)}°E</code> · <strong>{selectedPlot?.areaBigha ?? '—'} Bigha</strong> ({selectedPlot?.areaAcres ?? '—'} ac · {Math.round(selectedPlot?.sqMeters ?? 0).toLocaleString('en-IN')} m² · Perim {selectedPlot?.perimeterM ?? 0} m)
                </div>
                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-2.5 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[#065F46]">Standing Crop & Live Sowing Status</div>
                    <div className="text-xs font-extrabold text-[#0A2F1F]">
                      {twinCrop} · {twinSownBigha.toFixed(2)} / {selectedPlot?.areaBigha ?? 0} Bigha ({liveSowingPct}%) Complete
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-1 rounded-full">
                    {liveRemainingBigha.toFixed(2)} Bigha Remaining
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span className={`font-bold ${selectedPlot?.diseaseHotspot ? 'text-[#B91C1C]' : 'text-[#059669]'}`}>{selectedPlot?.diseaseNote}</span>
                  <button
                    onClick={() => setTwinFocusReal((v) => !v)}
                    className="rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] hover:bg-[#E4F2E8] px-2.5 py-1 text-[11px] font-bold text-[#0A2F1F]"
                  >
                    {twinFocusReal ? 'Show All 4 Plots View' : 'Focus Exact Field Polygon'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Side Context Panel per 3D Module */}
        <div className="lg:col-span-4 space-y-4">
          {tab === 'twin' && (
            <SectionCard title="1. Your Real Field & Sowing Tracker" subtitle="Standing crop + sown Bigha live in 3D">
              <div className="space-y-3 text-xs">
                <div className="space-y-2 max-h-[190px] overflow-y-auto pr-1">
                  {(sceneData?.plots || []).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => handleSelectPlot(p)}
                      className={`w-full text-left rounded-xl border p-2.5 transition-all ${
                        p.id === selectedPlotId ? 'border-[#0A2F1F] bg-[#E4F2E8]' : 'border-[#DCE4DC] bg-[#F4F7F4]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-[#0A2F1F] truncate">{p.name}</span>
                        <StatusBadge variant={p.isRealGpsPolygon ? 'good' : p.healthColor === 'yellow' ? 'warn' : p.healthColor === 'red' ? 'risk' : 'info'}>
                          {p.isRealGpsPolygon ? 'GPS' : `${p.healthScore}/100`}
                        </StatusBadge>
                      </div>
                      <div className="text-[11px] text-[#46574E] mt-0.5 tabular-nums">
                        {p.crop} · {p.areaBigha} Bigha · {p.sowingPct}% sown
                      </div>
                    </button>
                  ))}
                </div>

                {selectedPlot && (
                  <div className="rounded-xl border border-[#C6E6CE] bg-[#F4FAF5] p-3 space-y-2.5">
                    <div className="font-extrabold text-[#0A2F1F]">Update Live Sowing Progress</div>
                    <div>
                      <label className="text-[11px] font-bold text-[#46574E]">Standing Crop in Khet</label>
                      <select
                        value={twinCrop}
                        onChange={(e) => setTwinCrop(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 font-bold"
                      >
                        {['Wheat', 'Mustard', 'Potato', 'Maize', 'Rice (Paddy)', 'Sugarcane', 'Tomato'].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] mb-1 tabular-nums">
                        <span className="font-bold text-[#46574E]">Completed Sowing (Bigha)</span>
                        <strong className="text-[#059669]">{twinSownBigha.toFixed(2)} / {selectedPlot.areaBigha} Bigha ({liveSowingPct}%)</strong>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max={Math.max(0.1, selectedPlot.areaBigha)}
                        step="0.05"
                        value={twinSownBigha}
                        onChange={(e) => setTwinSownBigha(Number(e.target.value))}
                        className="w-full accent-[#059669]"
                      />
                      <div className="flex justify-between text-[10px] text-[#5B6D62] tabular-nums">
                        <span>Green rows = Sown</span>
                        <span>Brown furrows = {liveRemainingBigha.toFixed(2)} Bigha left</span>
                      </div>
                    </div>
                    <button
                      onClick={saveSowingProgress}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2 text-xs font-bold text-white"
                    >
                      <Save className="h-3.5 w-3.5" /> Save Sowing Progress (SQLite)
                    </button>
                    {sowingToast && (
                      <div className="rounded-lg bg-[#DCFCE7] border border-[#86EFAC] px-2.5 py-1.5 text-[11px] font-bold text-[#14532D] flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{sowingToast}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {tab === 'disease' && (() => {
            const prof = DISEASE_PROFILES[diseaseKey] || DISEASE_PROFILES.late_blight;
            const lossEst = sprayOn ? Math.max(5, Math.round((spreadDay / 21) * 18)) : Math.min(82, Math.round(severityPct * 0.35 + (spreadDay / 21) * 48));
            return (
              <SectionCard title="3. 3D Crop Disease & Pest Visualization" subtitle="Left: Healthy · Right: Infected + Spread">
                <canvas ref={camCanvasRef} className="hidden" />
                <div className="space-y-3 text-xs">
                  {/* Macro Leaf vs Whole Plant toggle */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#ECF1EC] p-1">
                    <button onClick={() => setDiseaseViewMode('leaf')} className={`rounded-lg py-1.5 font-bold ${diseaseViewMode === 'leaf' ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}>Macro Leaf View</button>
                    <button onClick={() => setDiseaseViewMode('plant')} className={`rounded-lg py-1.5 font-bold ${diseaseViewMode === 'plant' ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}>Whole Plant Spread</button>
                  </div>

                  {/* Disease Selector */}
                  <div>
                    <label className="text-[11px] font-bold text-[#46574E]">Disease / Bacteria / Pest Profile</label>
                    <select value={diseaseKey} onChange={(e) => setDiseaseKey(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 font-bold">
                      {Object.entries(DISEASE_PROFILES).map(([k, v]) => (
                        <option key={k} value={k}>{v.name}</option>
                      ))}
                    </select>
                  </div>

                  {/* Spread Timeline (Day 0 → Day 21) */}
                  <div className="rounded-xl bg-[#FAF8F3] border border-[#E3DDD0] p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">Spread Timeline: Day {spreadDay} / 21</span>
                      <button onClick={() => setSpreadPlaying((v) => !v)} className="inline-flex items-center gap-1 rounded-lg bg-[#0A2F1F] text-white px-2.5 py-1 text-[10px] font-bold">
                        {spreadPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        {spreadPlaying ? 'Pause' : 'Play Spread'}
                      </button>
                    </div>
                    <input type="range" min="1" max="21" value={spreadDay} onChange={(e) => { setSpreadPlaying(false); setSpreadDay(Number(e.target.value)); }} className="w-full accent-[#DC2626]" />
                    <div className="flex items-center justify-between text-[10px]">
                      <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                        <input type="checkbox" checked={highlightParts} onChange={(e) => setHighlightParts(e.target.checked)} className="accent-[#DC2626]" />
                        Highlight Infected Parts
                      </label>
                      <span className={`font-extrabold ${lossEst >= 45 ? 'text-[#B91C1C]' : 'text-[#D97706]'}`}>Est. Crop Risk: {lossEst}%</span>
                    </div>
                  </div>

                  {/* Treatment Spray Button */}
                  <button
                    onClick={() => setSprayOn((v) => !v)}
                    className={`w-full rounded-xl py-2 font-bold text-white shadow ${sprayOn ? 'bg-[#0369A1]' : 'bg-[#059669] hover:bg-[#047857]'}`}
                  >
                    {sprayOn ? 'Stop Bio-IPM Spray (Risk Reduced)' : 'Animate Treatment Spray (Stop Spread)'}
                  </button>

                  {/* Live Camera Bacteria/Pest Scanner right inside 3D View */}
                  <div className="rounded-xl border border-[#C6E6CE] bg-[#F4FAF5] p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[#0A2F1F]">Scan Leaf: Bacteria &amp; Pests</span>
                      {!camActive ? (
                        <div className="flex gap-1">
                          <button onClick={() => startDiseaseCam('environment')} className="inline-flex items-center gap-1 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white px-2 py-1 text-[10px] font-bold cursor-pointer">
                            <Camera className="h-3 w-3" /> Back
                          </button>
                          <button onClick={() => startDiseaseCam('user')} className="inline-flex items-center gap-1 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white px-2 py-1 text-[10px] font-bold cursor-pointer">
                            <Camera className="h-3 w-3" /> Front
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-1">
                          <button onClick={() => startDiseaseCam(camFacing3d === 'environment' ? 'user' : 'environment')} className="rounded-lg bg-white border border-[#DCE4DC] text-[#0A2F1F] px-2 py-1 text-[10px] font-bold cursor-pointer">
                            {camFacing3d === 'environment' ? 'Front' : 'Back'}
                          </button>
                          <button onClick={stopDiseaseCam} className="inline-flex items-center gap-1 rounded-lg bg-[#B91C1C] text-white px-2 py-1 text-[10px] font-bold cursor-pointer">
                            <StopCircle className="h-3 w-3" /> Stop
                          </button>
                        </div>
                      )}
                    </div>
                    {camErr && <div className="text-[10px] text-[#B91C1C] font-semibold">{camErr}</div>}
                    {camActive && (
                      <div className="space-y-1.5">
                        <video ref={camVideoRef} autoPlay playsInline muted className="w-full h-[120px] object-cover rounded-lg bg-black" />
                        <button onClick={scanLeafIn3d} disabled={camBusy} className="w-full rounded-lg bg-[#0A2F1F] text-white py-1.5 text-[11px] font-bold">
                          {camBusy ? 'Running Leaf Gate + 5-View AI…' : 'Analyze Leaf & Sync to 3D'}
                        </button>
                      </div>
                    )}
                    {camResult && (
                      <div className={`rounded-lg p-2 text-[10px] space-y-0.5 border ${camResult.isLeaf ? 'bg-white border-[#A7F3D0]' : 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'}`}>
                        <div className="font-extrabold">{camResult.diseaseName} · {camResult.confidencePct}%</div>
                        <div>{camResult.hindiName} · {camResult.damageRisk}</div>
                        {camResult.isLeaf && <div className="text-[#5B6D62]">Affected: {camResult.affectedAreaPct}% · TTA {camResult.ttaAgreement}/{camResult.ttaViews}</div>}
                      </div>
                    )}
                  </div>

                  {/* Symptoms, Spread Mechanism & Treatment Guidance */}
                  <div className="rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-3 space-y-1.5 text-[11px]">
                    <div className="font-extrabold text-[#0A2F1F]">{prof.name}</div>
                    <div className="text-[#5B6D62] italic">{prof.pathogen} · Parts: {prof.parts}</div>
                    <div><strong>Symptoms:</strong> {prof.symptoms}</div>
                    <div><strong>How it spreads:</strong> {prof.spreadHow}</div>
                    <div className="text-[#059669]"><strong>Organic:</strong> {prof.organic}</div>
                    <div className="text-[#92400E]"><strong>Chemical:</strong> {prof.chemical}</div>
                    <div className="text-[10px] text-[#5B6D62] pt-1 border-t border-[#DCE4DC]">
                      Honest note: Live scan uses trained PlantDoc 28-class PyTorch 5-view TTA (40.95% outdoor val acc) + OpenCV Leaf Gate. Real bacteria/pest microscopic detection requires dedicated labeled lab photos.
                    </div>
                  </div>
                </div>
              </SectionCard>
            );
          })()}

          {tab === 'sim' && (
            <SectionCard title="5. 3D Smart Farming Simulator" subtitle="Live yield_model.pkl + economics" right={<Sparkles className="h-4 w-4 text-[#D97706]" />}>
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="font-bold">Scenario A</label><select value={simCropA} onChange={(e) => setSimCropA(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-semibold">{['wheat', 'mustard', 'maize', 'potato'].map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}</select></div>
                  <div><label className="font-bold">Scenario B</label><select value={simCropB} onChange={(e) => setSimCropB(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-semibold">{['wheat', 'mustard', 'maize', 'potato'].map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}</select></div>
                </div>
                <div>
                  <div className="flex justify-between mb-1"><span className="font-bold">Fertilizer Dose</span><strong className="tabular-nums">{fertFactor.toFixed(1)}×</strong></div>
                  <input type="range" min="0.5" max="1.5" step="0.1" value={fertFactor} onChange={(e) => setFertFactor(Number(e.target.value))} className="w-full accent-[#059669]" />
                </div>
                <div>
                  <div className="flex justify-between mb-1"><span className="font-bold">Irrigation (mm)</span><strong className="tabular-nums">{irrMm} mm</strong></div>
                  <input type="range" min="100" max="1000" step="20" value={irrMm} onChange={(e) => setIrrMm(Number(e.target.value))} className="w-full accent-[#0284C7]" />
                </div>
                <select value={diseaseRisk} onChange={(e) => setDiseaseRisk(e.target.value as typeof diseaseRisk)} className="w-full rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-1.5 font-bold">
                  <option value="none">Disease Risk: None (0% loss)</option>
                  <option value="moderate">Disease Risk: Moderate (-22% yield)</option>
                  <option value="severe">Disease Risk: Severe (-48% yield)</option>
                </select>
                {simRes && (
                  <div className="rounded-xl bg-[#0D2419] text-white p-3.5 space-y-2 tabular-nums">
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg bg-white/10 p-2"><div className="font-bold text-[#94C9A9]">{simRes.scenarioA.cropName}</div><div>{simRes.scenarioA.totalYieldQ} q</div><div className="font-extrabold text-[#FBBF24]">{formatInr(simRes.scenarioA.profitInr)}</div></div>
                      <div className="rounded-lg bg-white/10 p-2"><div className="font-bold text-[#94C9A9]">{simRes.scenarioB.cropName}</div><div>{simRes.scenarioB.totalYieldQ} q</div><div className="font-extrabold text-[#FBBF24]">{formatInr(simRes.scenarioB.profitInr)}</div></div>
                    </div>
                    <div className="text-[11px] text-emerald-300 font-bold">Winner: {simRes.winner} (+{formatInr(simRes.deltaProfitInr)})</div>
                  </div>
                )}
              </div>
            </SectionCard>
          )}
        </div>
      </div>

      {/* Quick Live Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="3D Engine" value="Three.js WebGL" hint="Interactive 60fps orbit" icon={<Box className="h-4 w-4" />} tone="green" />
        <StatCard label="Soil ML Connected" value={sceneData?.soil.analysis.fertilityClass || '—'} hint={sceneData?.soil.analysis.fertilityEngine || '880-row real lab RF'} icon={<FlaskConical className="h-4 w-4" />} tone="sky" />
        <StatCard label="Live Weather" value={`${sceneData?.weather.tempC ?? '--'}°C`} hint={sceneData?.weather.source || 'Open-Meteo'} tone="amber" />
        <StatCard label="Plots Visualized" value={String(sceneData?.plots.length ?? 0)} hint="Green / Yellow / Red zones" tone="default" />
      </div>
        </>
      )}
        </>
      )}
    </div>
  );
};
