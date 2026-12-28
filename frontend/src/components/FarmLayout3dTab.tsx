import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CheckCircle2, Droplets, FlaskConical, Home, Pencil, Save, Trash2, Wallet, Zap } from 'lucide-react';
import { formatInr, SectionCard, StatCard, StatusBadge } from './ui';
import { API_BASE_URL } from '../config/apiBase';

interface CropZone {
  name: string;
  crop: string;
  sharePct: number;
}

interface LayoutLog {
  id: string;
  logType: 'water' | 'fertilizer' | 'labour' | 'electricity';
  dateStr: string;
  timeStr: string;
  liters: number;
  durationHrs: number;
  fertilizerName: string;
  fertilizerKg: number;
  costInr: number;
  labourCostInr: number;
  electricityCostInr: number;
  zoneName: string;
  notes: string;
}

interface LayoutPayload {
  id: string;
  plotName: string;
  inputValue: number;
  inputUnit: 'bigha' | 'acre';
  sqMeters: number;
  areaBigha: number;
  areaAcres: number;
  lengthM: number;
  widthM: number;
  pumpHp: number;
  pumpLph: number;
  waterDepthMm: number;
  electricityRateInr: number;
  labourRatePerIrr: number;
  plantSpacingCm: number;
  rowSpacingCm: number;
  zones: CropZone[];
  waterCalc: {
    totalLitersPerIrrigation: number;
    durationHours: number;
    durationText: string;
    litersPerBigha: number;
    litersPerAcre: number;
    estimatedElectricityKwh: number;
    oneTimeElectricityInr: number;
    oneTimeLabourInr: number;
    oneTimeTotalInr: number;
  };
  budget: {
    fertilizerSpendInr: number;
    labourSpendInr: number;
    electricitySpendInr: number;
    grandTotalSpendInr: number;
    fertilizerCostByType: Record<string, number>;
  };
  summary: {
    lastWaterDate: string | null;
    lastWaterTime: string | null;
    lastWaterLiters: number;
    totalWaterGivenLiters: number;
    totalWaterHours: number;
    lastFertName: string | null;
    lastFertKg: number;
    lastFertDate: string | null;
    fertilizerTotalsKg: Record<string, number>;
    totalFertilizerKg: number;
  };
  logs: LayoutLog[];
}

const API = `${API_BASE_URL}/api/view`;

const CROP_COLORS: Record<string, { soil: number; leaf: number; top?: number; h: number }> = {
  Wheat: { soil: 0x3b4d2a, leaf: 0x16a34a, top: 0xeab308, h: 0.72 },
  Mustard: { soil: 0x454d27, leaf: 0x15803d, top: 0xfacc15, h: 0.92 },
  Potato: { soil: 0x4c3624, leaf: 0x14532d, h: 0.42 },
  Maize: { soil: 0x3a4a2a, leaf: 0x22c55e, top: 0xf59e0b, h: 1.25 },
  'Rice (Paddy)': { soil: 0x284e54, leaf: 0x10b981, top: 0xd97706, h: 0.78 },
  Tomato: { soil: 0x4a3525, leaf: 0x15803d, top: 0xef4444, h: 0.75 },
  Sugarcane: { soil: 0x3f4c2d, leaf: 0x059669, h: 1.48 },
};

const FERT_LIST = [
  'Urea (46% N)',
  'DAP (18-46-0)',
  'MOP (Potash)',
  'SSP (Single Super)',
  'NPK 12-32-16',
  'Nano Urea (Liquid)',
  'Organic FYM / Gobar Khad',
  'Vermicompost',
  'Zinc Sulphate',
];

const UP_BIGHA_SQM = 2529.285264;
const ACRE_SQM = 4046.856422;
const PUMP_LPH: Record<number, number> = { 3: 28000, 5: 45000, 7.5: 65000, 10: 85000 };

export const FarmLayout3dTab: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Farmer input state
  const [plotName, setPlotName] = useState('My Planned Khet');
  const [inputValue, setInputValue] = useState<number>(2);
  const [inputUnit, setInputUnit] = useState<'bigha' | 'acre'>('bigha');
  const [pumpHp, setPumpHp] = useState<number>(5);
  const [waterDepthMm, setWaterDepthMm] = useState<number>(50);
  const [elecRate, setElecRate] = useState<number>(7);
  const [labourRate, setLabourRate] = useState<number>(350);
  const [rowSpacingCm, setRowSpacingCm] = useState<number>(28);
  const [plantSpacingCm, setPlantSpacingCm] = useState<number>(22);
  const [pumpOn, setPumpOn] = useState<boolean>(true);
  const [zones, setZones] = useState<CropZone[]>([
    { name: 'Zone A', crop: 'Wheat', sharePct: 50 },
    { name: 'Zone B', crop: 'Mustard', sharePct: 25 },
    { name: 'Zone C', crop: 'Potato', sharePct: 25 },
  ]);

  const [savedLayout, setSavedLayout] = useState<LayoutPayload | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Recordbook log form (supports Create + Inline Edit!)
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const nowTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [logMode, setLogMode] = useState<'water' | 'fertilizer' | 'labour' | 'electricity'>('water');
  const [logDate, setLogDate] = useState(todayStr);
  const [logTime, setLogTime] = useState(nowTimeStr);
  const [logZone, setLogZone] = useState('Full Field');
  const [logNotes, setLogNotes] = useState('');
  const [fertName, setFertName] = useState(FERT_LIST[0]);
  const [fertKg, setFertKg] = useState<number>(45);
  const [entryCostInr, setEntryCostInr] = useState<number>(0);
  const [entryLabourInr, setEntryLabourInr] = useState<number>(350);
  const [entryElecInr, setEntryElecInr] = useState<number>(0);

  const showMsg = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(null), 4000);
  };

  // Exact live math preview
  const sqMeters = inputUnit === 'acre' ? inputValue * ACRE_SQM : inputValue * UP_BIGHA_SQM;
  const areaBigha = sqMeters / UP_BIGHA_SQM;
  const areaAcres = sqMeters / ACRE_SQM;
  const lengthM = Math.sqrt(Math.max(10, sqMeters) * 1.35);
  const widthM = Math.max(10, sqMeters) / lengthM;
  const activeLph = PUMP_LPH[pumpHp] || pumpHp * 9000;
  const estLiters = Math.round(sqMeters * waterDepthMm);
  const estHours = Number((estLiters / activeLph).toFixed(2));
  const estHrsInt = Math.floor(estHours);
  const estMinsInt = Math.round((estHours - estHrsInt) * 60);
  const estKwh = Number((estHours * pumpHp * 0.746).toFixed(1));
  const oneTimeElecInr = Math.round(estKwh * elecRate);
  const oneTimeWaterBudget = Math.round(oneTimeElecInr + labourRate);

  const [logLiters, setLogLiters] = useState<number>(estLiters);
  const [logHrs, setLogHrs] = useState<number>(estHours);

  useEffect(() => {
    if (!editingId) {
      setLogLiters(estLiters);
      setLogHrs(estHours);
      setEntryElecInr(oneTimeElecInr);
      setEntryLabourInr(labourRate);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estLiters, estHours, oneTimeElecInr, labourRate]);

  // Load saved layout & logs from SQLite on mount
  useEffect(() => {
    fetch(`${API}/layout`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const lay: LayoutPayload | null = d?.layout || null;
        if (!lay) return;
        setSavedLayout(lay);
        setPlotName(lay.plotName);
        setInputValue(lay.inputValue);
        setInputUnit(lay.inputUnit);
        setPumpHp(lay.pumpHp);
        setWaterDepthMm(lay.waterDepthMm);
        setElecRate(lay.electricityRateInr ?? 7);
        setLabourRate(lay.labourRatePerIrr ?? 350);
        setRowSpacingCm(lay.rowSpacingCm);
        setPlantSpacingCm(lay.plantSpacingCm);
        if (lay.zones?.length) setZones(lay.zones);
      })
      .catch(() => {});
  }, []);

  const saveLayout = async () => {
    const res = await fetch(`${API}/layout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plotName,
        inputValue,
        inputUnit,
        pumpHp,
        pumpLph: activeLph,
        waterDepthMm,
        electricityRateInr: elecRate,
        labourRatePerIrr: labourRate,
        plantSpacingCm,
        rowSpacingCm,
        zones,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setSavedLayout(d.layout);
      showMsg(`3D Field Ready & Saved: ${inputValue} ${inputUnit} (${Math.round(sqMeters)} m²) · 1-Time Water Budget ₹${oneTimeWaterBudget}!`);
    }
  };

  const resetLogForm = () => {
    setEditingId(null);
    setLogNotes('');
    setEntryCostInr(0);
    setLogLiters(estLiters);
    setLogHrs(estHours);
    setEntryElecInr(oneTimeElecInr);
    setEntryLabourInr(labourRate);
  };

  const submitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      layoutId: savedLayout?.id || 'active-layout',
      logType: logMode,
      dateStr: logDate,
      timeStr: logTime,
      liters: logMode === 'water' ? logLiters : 0,
      durationHrs: logMode === 'water' ? logHrs : 0,
      fertilizerName: logMode === 'fertilizer' ? fertName : '',
      fertilizerKg: logMode === 'fertilizer' ? fertKg : 0,
      costInr: logMode === 'water' ? 0 : entryCostInr,
      labourCostInr: logMode === 'water' || logMode === 'fertilizer' ? entryLabourInr : 0,
      electricityCostInr: logMode === 'water' ? entryElecInr : 0,
      zoneName: logZone,
      notes: logNotes,
    };
    const url = editingId ? `${API}/layout/log/${editingId}` : `${API}/layout/log`;
    const res = await fetch(url, {
      method: editingId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const d = await res.json();
      if (d.layout) setSavedLayout(d.layout);
      showMsg(editingId ? 'Record updated & budget recalculated!' : 'Record saved & shown below in same page!');
      resetLogForm();
    }
  };

  const startEditLog = (lg: LayoutLog) => {
    setEditingId(lg.id);
    setLogMode(lg.logType);
    setLogDate(lg.dateStr);
    setLogTime(lg.timeStr);
    setLogZone(lg.zoneName || 'Full Field');
    setLogNotes(lg.notes || '');
    setLogLiters(lg.liters || estLiters);
    setLogHrs(lg.durationHrs || estHours);
    setFertName(lg.fertilizerName || FERT_LIST[0]);
    setFertKg(lg.fertilizerKg || 0);
    setEntryCostInr(lg.costInr || 0);
    setEntryLabourInr(lg.labourCostInr || 0);
    setEntryElecInr(lg.electricityCostInr || 0);
  };

  const deleteLog = async (id: string) => {
    const res = await fetch(`${API}/layout/log/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const d = await res.json();
      if (d.layout) setSavedLayout(d.layout);
      if (editingId === id) resetLogForm();
      showMsg('Record deleted.');
    }
  };

  // THREE.JS SCENE: Dynamically scaled field + Corner Room w/ Terrace + Adjacent Motor Pump + Full-Field Pipelines & Crops!
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = 450;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcce7f6);
    scene.fog = new THREE.Fog(0xdceee8, 30, 72);

    // Keep plate filling the viewport cleanly while reflecting real 1.35:1 field aspect ratio
    const sizeScale = Math.max(0.92, Math.min(1.22, 0.88 + Math.sqrt(Math.max(0.25, areaBigha)) * 0.14));
    const fieldL = 13.6 * sizeScale;
    const fieldW = fieldL / 1.35;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 160);
    camera.position.set(fieldL * 0.62, fieldW * 0.92, fieldW * 1.15);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0.35, 0);
    controls.maxPolarAngle = Math.PI / 2 - 0.04;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x3b4f3a, 0.98));
    const sun = new THREE.DirectionalLight(0xfff4d6, 1.35);
    sun.position.set(12, 22, 10);
    sun.castShadow = true;
    scene.add(sun);

    const fLeft = -fieldL / 2;
    const fRight = fieldL / 2;
    const fTop = -fieldW / 2;
    const fBot = fieldW / 2;

    // ENTIRE 3D PLATE = THE FARM FIELD (full edge-to-edge slab!)
    const fieldBase = new THREE.Mesh(
      new THREE.BoxGeometry(fieldL, 0.55, fieldW),
      new THREE.MeshStandardMaterial({ color: 0x5d4027, roughness: 0.95 })
    );
    fieldBase.position.set(0, -0.1, 0);
    fieldBase.receiveShadow = true;
    scene.add(fieldBase);

    // Subtle earthen bund rim (Medh) tightly framing the entire plate edge
    const medhMat = new THREE.MeshStandardMaterial({ color: 0x6f4e32, roughness: 0.92 });
    const mN = new THREE.Mesh(new THREE.BoxGeometry(fieldL + 0.12, 0.24, 0.22), medhMat); mN.position.set(0, 0.2, fTop + 0.05); scene.add(mN);
    const mS = new THREE.Mesh(new THREE.BoxGeometry(fieldL + 0.12, 0.24, 0.22), medhMat); mS.position.set(0, 0.2, fBot - 0.05); scene.add(mS);
    const mW = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, fieldW + 0.12), medhMat); mW.position.set(fLeft + 0.05, 0.2, 0); scene.add(mW);
    const mE = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, fieldW + 0.12), medhMat); mE.position.set(fRight - 0.05, 0.2, 0); scene.add(mE);

    // 1. Boundary Fence tightly on the perimeter of the FULL plate
    const postMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7 });
    const postCoords: Array<[number, number]> = [];
    for (let x = fLeft + 0.08; x <= fRight - 0.05; x += (fieldL - 0.16) / 6) {
      postCoords.push([x, fTop + 0.08], [x, fBot - 0.08]);
    }
    for (let z = fTop + fieldW / 4; z < fBot - 0.15; z += fieldW / 4) {
      postCoords.push([fLeft + 0.08, z], [fRight - 0.08, z]);
    }
    postCoords.forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.92, 0.11), postMat);
      post.position.set(px, 0.52, pz);
      scene.add(post);
    });
    const borderPts = [
      new THREE.Vector3(fLeft + 0.08, 0.82, fTop + 0.08),
      new THREE.Vector3(fRight - 0.08, 0.82, fTop + 0.08),
      new THREE.Vector3(fRight - 0.08, 0.82, fBot - 0.08),
      new THREE.Vector3(fLeft + 0.08, 0.82, fBot - 0.08),
    ];
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(borderPts), new THREE.LineBasicMaterial({ color: 0xfbbf24 })));
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(borderPts.map((v) => new THREE.Vector3(v.x, 0.48, v.z))), new THREE.LineBasicMaterial({ color: 0xe5e7eb })));

    // 2. KISAN ROOM + TERRACE neatly inside the NW CORNER of the plate!
    const roomW = 2.65;
    const roomD = 2.7;
    const rx = fLeft + roomW / 2 + 0.28;
    const rz = fTop + roomD / 2 + 0.28;
    const court = new THREE.Mesh(new THREE.BoxGeometry(roomW + 1.85, 0.1, roomD + 0.55), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.88 }));
    court.position.set(fLeft + (roomW + 1.85) / 2 + 0.14, 0.21, rz);
    court.receiveShadow = true;
    scene.add(court);

    const room = new THREE.Mesh(new THREE.BoxGeometry(roomW, 1.9, roomD), new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.85 }));
    room.position.set(rx, 1.18, rz);
    room.castShadow = true;
    scene.add(room);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.66), new THREE.MeshStandardMaterial({ color: 0x7c2d12 }));
    door.position.set(rx + roomW / 2 + 0.02, 0.82, rz + 0.42);
    scene.add(door);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.62), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25 }));
    win.position.set(rx + roomW / 2 + 0.02, 1.38, rz - 0.52);
    scene.add(win);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.3, 0.18, roomD + 0.3), new THREE.MeshStandardMaterial({ color: 0xd1d5db }));
    roof.position.set(rx, 2.22, rz);
    scene.add(roof);
    const paraMat = new THREE.MeshStandardMaterial({ color: 0xd97706 });
    const pN = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.3, 0.38, 0.12), paraMat); pN.position.set(rx, 2.5, rz - roomD / 2 - 0.09); scene.add(pN);
    const pS = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.3, 0.38, 0.12), paraMat); pS.position.set(rx, 2.5, rz + roomD / 2 + 0.09); scene.add(pS);
    const pW = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, roomD + 0.3), paraMat); pW.position.set(rx - roomW / 2 - 0.09, 2.5, rz); scene.add(pW);
    const pE = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, roomD + 0.3), paraMat); pE.position.set(rx + roomW / 2 + 0.09, 2.5, rz); scene.add(pE);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.82, 16), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    tank.position.set(rx - 0.5, 2.72, rz - 0.5);
    scene.add(tank);
    for (let s = 0; s < 5; s++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.38, 0.32), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
      st.position.set(rx - 0.25, 0.42 + s * 0.38, rz + roomD / 2 + 0.26 + (4 - s) * 0.14);
      scene.add(st);
    }

    const cutRight = fLeft + roomW + 2.02;
    const cutBot = fTop + roomD + 0.65;

    // 3. MOTOR PUMP SET neatly inside the NW corner right beside the room!
    const px = rx + roomW / 2 + 0.88;
    const pz = rz + 0.1;
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16), new THREE.MeshStandardMaterial({ color: pumpOn ? 0x0284c7 : 0x475569, emissive: pumpOn ? 0x0c4a6e : 0x000000, metalness: 0.45, roughness: 0.35 }));
    motor.rotation.z = Math.PI / 2;
    motor.position.set(px, 0.56, pz);
    scene.add(motor);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 12), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    bore.position.set(px + 0.38, 0.62, pz);
    scene.add(bore);
    const starterPole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.08), new THREE.MeshStandardMaterial({ color: 0x64748b }));
    starterPole.position.set(px - 0.35, 0.9, pz - 0.72);
    scene.add(starterPole);
    const starter = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.14), new THREE.MeshStandardMaterial({ color: pumpOn ? 0x22c55e : 0xdc2626 }));
    starter.position.set(px - 0.35, 1.35, pz - 0.64);
    scene.add(starter);

    // 4. FULL-FIELD IRRIGATION PIPELINE covering 100% of the plate edge-to-edge!
    const pipeMat = new THREE.MeshStandardMaterial({ color: pumpOn ? 0x0ea5e9 : 0x64748b, roughness: 0.25, metalness: 0.25 });
    const riserLen = Math.max(0.4, pz - (fTop + 0.38));
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, riserLen, 10), pipeMat);
    riser.rotation.x = Math.PI / 2;
    riser.position.set(px + 0.38, 0.38, fTop + 0.38 + riserLen / 2);
    scene.add(riser);
    const hdrStart = px + 0.25;
    const hdrLen = fRight - 0.22 - hdrStart;
    const header = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, hdrLen, 12), pipeMat);
    header.rotation.z = Math.PI / 2;
    header.position.set(hdrStart + hdrLen / 2, 0.38, fTop + 0.38);
    scene.add(header);
    const westLen = fBot - 0.28 - (fTop + 0.38);
    const westPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, westLen, 10), pipeMat);
    westPipe.rotation.x = Math.PI / 2;
    westPipe.position.set(cutRight - 0.15, 0.32, (fTop + 0.38 + fBot - 0.28) / 2);
    scene.add(westPipe);
    const botPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, fieldL - 0.56, 10), pipeMat);
    botPipe.rotation.z = Math.PI / 2;
    botPipe.position.set(0, 0.26, fBot - 0.28);
    scene.add(botPipe);

    const latCount = Math.max(7, Math.min(13, Math.round(fieldL * 0.85)));
    const lateralXs: number[] = [];
    for (let i = 0; i < latCount; i++) {
      const lx = fLeft + 0.45 + (i * (fieldL - 0.9)) / (latCount - 1);
      lateralXs.push(lx);
      const latStartZ = lx < cutRight ? cutBot + 0.1 : fTop + 0.38;
      const latLen = Math.max(0.5, fBot - 0.28 - latStartZ);
      const lat = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, latLen, 8), pipeMat);
      lat.rotation.x = Math.PI / 2;
      lat.position.set(lx, 0.26, latStartZ + latLen / 2);
      scene.add(lat);
    }
    const midPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, fieldL - 0.56, 8), pipeMat);
    midPipe.rotation.z = Math.PI / 2;
    midPipe.position.set(0, 0.26, 0.45);
    scene.add(midPipe);

    // 5. CROPS FILLING 100% OF THE ENTIRE PLATE (outside the NW corner room pad!)
    const totalShare = Math.max(1, zones.reduce((a, b) => a + Math.max(1, b.sharePct), 0));
    let cursorX = fLeft + 0.16;
    const stepX = Math.max(0.42, Math.min(0.92, (rowSpacingCm / 28) * 0.52));
    const stepZ = Math.max(0.42, Math.min(0.92, (plantSpacingCm / 22) * 0.52));

    zones.forEach((z) => {
      const frac = Math.max(1, z.sharePct) / totalShare;
      const zWidth = (fieldL - 0.32) * frac;
      const cfg = CROP_COLORS[z.crop] || CROP_COLORS.Wheat;
      const zCenterX = cursorX + zWidth / 2;

      const padMesh = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.2, zWidth - 0.04), 0.06, fieldW - 0.32),
        new THREE.MeshStandardMaterial({ color: cfg.soil, roughness: 0.94 })
      );
      padMesh.position.set(zCenterX, 0.18, 0);
      padMesh.receiveShadow = true;
      scene.add(padMesh);

      const stemMat = new THREE.MeshStandardMaterial({ color: cfg.leaf, roughness: 0.65 });
      const topMat = cfg.top ? new THREE.MeshStandardMaterial({ color: cfg.top, roughness: 0.5 }) : null;
      for (let x = cursorX + 0.22; x <= cursorX + zWidth - 0.18; x += stepX) {
        for (let zPos = fTop + 0.38; zPos <= fBot - 0.34; zPos += stepZ) {
          if (x < cutRight && zPos < cutBot) continue;
          const st = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.046, cfg.h, 5), stemMat);
          st.position.set(x, 0.21 + cfg.h / 2, zPos);
          scene.add(st);
          if (topMat) {
            const tp = new THREE.Mesh(new THREE.SphereGeometry(0.082, 6, 6), topMat);
            tp.position.set(x, 0.21 + cfg.h + 0.02, zPos);
            scene.add(tp);
          }
        }
      }
      cursorX += zWidth;
    });

    let waterPts: THREE.Points | null = null;
    if (pumpOn) {
      const ptsList: number[] = [];
      for (let i = 0; i < 420; i++) {
        const lx = lateralXs[i % lateralXs.length];
        const minZ = lx < cutRight ? cutBot + 0.15 : fTop + 0.45;
        const z = minZ + Math.random() * Math.max(0.2, fBot - 0.38 - minZ);
        ptsList.push(lx + (Math.random() - 0.5) * 0.55, 0.28 + Math.random() * 0.64, z);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ptsList), 3));
      waterPts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.085, transparent: true, opacity: 0.92 }));
      scene.add(waterPts);
    }

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      controls.update();
      if (waterPts) {
        const pos = waterPts.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) - 0.024;
          if (y < 0.2) y = 0.92;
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
  }, [areaBigha, pumpOn, zones, rowSpacingCm, plantSpacingCm]);

  const updateZone = (idx: number, patch: Partial<CropZone>) => {
    setZones((prev) => prev.map((z, i) => (i === idx ? { ...z, ...patch } : z)));
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-bold text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {toast}
        </div>
      )}

      {/* Primary KPIs: Size + Water + 1-Time Irrigation Budget + Grand Recorded Budget */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Field Size (Exact)"
          value={`${areaBigha.toFixed(2)} Bigha`}
          hint={`${areaAcres.toFixed(2)} ac · ${Math.round(sqMeters).toLocaleString('en-IN')} m² (${lengthM.toFixed(0)}×${widthM.toFixed(0)} m)`}
          icon={<Home className="h-4 w-4" />}
          tone="green"
        />
        <StatCard
          label="Water & Time / 1 Irrigation"
          value={`${estHrsInt}h ${estMinsInt}m`}
          hint={`${(estLiters / 1000).toFixed(1)}k L · ${pumpHp} HP (~${estKwh} kWh)`}
          icon={<Droplets className="h-4 w-4" />}
          tone="sky"
        />
        <StatCard
          label="1-Time Water Supply Budget"
          value={formatInr(oneTimeWaterBudget)}
          hint={`Bijli ${formatInr(oneTimeElecInr)} + Labour ${formatInr(labourRate)}`}
          icon={<Zap className="h-4 w-4" />}
          tone="amber"
        />
        <StatCard
          label="Total Recorded Spend (All)"
          value={formatInr(savedLayout?.budget.grandTotalSpendInr ?? 0)}
          hint={`Fert: ${savedLayout?.summary.totalFertilizerKg ?? 0} kg · ${savedLayout?.logs.length ?? 0} entries`}
          icon={<Wallet className="h-4 w-4" />}
          tone="default"
        />
      </div>

      {/* Main 3D Scene + Layout Planner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-3">
          <div className="relative rounded-2xl overflow-hidden border border-[#C7D3C7] shadow-lg bg-[#0D2419]">
            <div ref={mountRef} className="w-full h-[290px] sm:h-[390px] lg:h-[450px]" />
            <div className="absolute top-3 left-3 flex flex-wrap gap-2 pointer-events-none">
              <span className="rounded-full bg-black/70 backdrop-blur px-3 py-1 text-[10px] font-bold text-white">
                Corner Room + Terrace · Adjacent Motor Pump · Full-Field Pipes &amp; Crops
              </span>
              <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${pumpOn ? 'bg-sky-600/90 text-white' : 'bg-slate-700/90 text-slate-200'}`}>
                {pumpOn ? `Pump ON · ${(activeLph / 1000).toFixed(0)}k L/hr` : 'Pump OFF'}
              </span>
            </div>
            <button
              onClick={() => setPumpOn((v) => !v)}
              className={`absolute bottom-3 right-3 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-lg ${pumpOn ? 'bg-[#0284C7] hover:bg-[#0369A1]' : 'bg-[#059669] hover:bg-[#047857]'}`}
            >
              {pumpOn ? 'Stop Water Pump' : 'Start Water Pump'}
            </button>
          </div>
          <div className="rounded-xl border border-[#DCE4DC] bg-white px-3.5 py-2.5 text-[11px] text-[#46574E] flex flex-wrap items-center justify-between gap-2">
            <span><strong>Auto-Scaled 3D Field:</strong> {inputValue} {inputUnit} → full edge-to-edge crops, looped main + lateral irrigation pipes, NW corner terrace room &amp; motor pump.</span>
            <StatusBadge variant="good">{areaBigha.toFixed(2)} Bigha Ready</StatusBadge>
          </div>
        </div>

        {/* Right Controls */}
        <SectionCard title="1. Field Size, Pump & Budget Rates" subtitle="Enter exact Bigha/Acre & ₹ rates" className="lg:col-span-4">
          <div className="space-y-2.5 text-xs">
            <div>
              <label className="font-bold text-[#46574E]">Field Name</label>
              <input value={plotName} onChange={(e) => setPlotName(e.target.value)} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 font-semibold" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold text-[#46574E]">Field Size</label>
                <input type="number" step="0.25" min="0.1" max="200" value={inputValue} onChange={(e) => setInputValue(Math.max(0.1, Number(e.target.value) || 0.5))} className="mt-0.5 w-full rounded-lg border border-[#059669] bg-[#ECFDF5] px-2.5 py-1.5 font-extrabold tabular-nums" />
              </div>
              <div>
                <label className="font-bold text-[#46574E]">Unit</label>
                <select value={inputUnit} onChange={(e) => setInputUnit(e.target.value as 'bigha' | 'acre')} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] bg-white px-2 py-1.5 font-bold">
                  <option value="bigha">UP Pucca Bigha</option>
                  <option value="acre">Acre</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold text-[#46574E]">Motor Pump (HP)</label>
                <select value={pumpHp} onChange={(e) => setPumpHp(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] bg-white px-2 py-1.5 font-bold">
                  <option value={3}>3 HP (28k LPH)</option>
                  <option value={5}>5 HP (45k LPH)</option>
                  <option value={7.5}>7.5 HP (65k LPH)</option>
                  <option value={10}>10 HP (85k LPH)</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-[#46574E]">Water Depth (mm)</label>
                <input type="number" min="10" max="120" step="5" value={waterDepthMm} onChange={(e) => setWaterDepthMm(Math.max(10, Number(e.target.value) || 50))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 font-bold tabular-nums" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold text-[#46574E]">Electricity ₹/Unit</label>
                <input type="number" min="0" step="0.5" value={elecRate} onChange={(e) => setElecRate(Math.max(0, Number(e.target.value) || 0))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 font-bold tabular-nums" />
              </div>
              <div>
                <label className="font-bold text-[#46574E]">Labour ₹/Irrigation</label>
                <input type="number" min="0" step="50" value={labourRate} onChange={(e) => setLabourRate(Math.max(0, Number(e.target.value) || 0))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 font-bold tabular-nums" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between"><span>Row Gap</span><strong>{rowSpacingCm} cm</strong></div>
                <input type="range" min="16" max="60" value={rowSpacingCm} onChange={(e) => setRowSpacingCm(Number(e.target.value))} className="w-full accent-[#059669]" />
              </div>
              <div>
                <div className="flex justify-between"><span>Plant Gap</span><strong>{plantSpacingCm} cm</strong></div>
                <input type="range" min="12" max="50" value={plantSpacingCm} onChange={(e) => setPlantSpacingCm(Number(e.target.value))} className="w-full accent-[#0284C7]" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="font-bold text-[#46574E]">Crop Zones (fills 100% field)</div>
              {zones.map((z, idx) => (
                <div key={z.name} className="grid grid-cols-12 gap-1.5 items-center">
                  <span className="col-span-3 font-bold text-[#0A2F1F]">{z.name}</span>
                  <select value={z.crop} onChange={(e) => updateZone(idx, { crop: e.target.value })} className="col-span-6 rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-2 py-1 font-semibold">
                    {Object.keys(CROP_COLORS).map((c) => <option key={c}>{c}</option>)}
                  </select>
                  <input type="number" min="5" max="100" value={z.sharePct} onChange={(e) => updateZone(idx, { sharePct: Math.max(5, Number(e.target.value) || 20) })} className="col-span-3 rounded-lg border border-[#DCE4DC] px-2 py-1 text-center font-bold tabular-nums" />
                </div>
              ))}
            </div>
            <button onClick={saveLayout} className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2.5 text-xs font-extrabold text-white shadow">
              <Save className="h-3.5 w-3.5" /> Ready &amp; Save 3D Layout + Budget
            </button>
          </div>
        </SectionCard>
      </div>

      {/* Budget Breakdown Banner (Same Page Summary!) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
        <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-3">
          <div className="text-[10px] font-bold uppercase text-[#1D4ED8]">Total Electricity Bill</div>
          <div className="text-lg font-extrabold text-[#1E3A8A]">{formatInr(savedLayout?.budget.electricitySpendInr ?? 0)}</div>
          <div className="text-[10px] text-[#3B82F6]">1-time est: {formatInr(oneTimeElecInr)} ({estKwh} kWh)</div>
        </div>
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3">
          <div className="text-[10px] font-bold uppercase text-[#065F46]">Total Fertilizer Spend</div>
          <div className="text-lg font-extrabold text-[#0A2F1F]">{formatInr(savedLayout?.budget.fertilizerSpendInr ?? 0)}</div>
          <div className="text-[10px] text-[#059669]">Total Qty: {savedLayout?.summary.totalFertilizerKg ?? 0} kg</div>
        </div>
        <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] p-3">
          <div className="text-[10px] font-bold uppercase text-[#92400E]">Total Labour Charge</div>
          <div className="text-lg font-extrabold text-[#78350F]">{formatInr(savedLayout?.budget.labourSpendInr ?? 0)}</div>
          <div className="text-[10px] text-[#B45309]">1-time water labour: {formatInr(labourRate)}</div>
        </div>
        <div className="rounded-xl bg-[#0D2419] text-white p-3">
          <div className="text-[10px] font-bold uppercase text-[#FBBF24]">Grand Total Budget Spent</div>
          <div className="text-lg font-extrabold">{formatInr(savedLayout?.budget.grandTotalSpendInr ?? 0)}</div>
          <div className="text-[10px] text-[#94C9A9]">Water + Fert + Labour + Bijli</div>
        </div>
      </div>

      {/* Recordbook Form (Add / Edit) + Same-Page Live History Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard
          title={editingId ? '2. Edit Saved Record' : '2. Add Water / Fertilizer / Labour / Bijli Record'}
          subtitle="Save karne ke baad turant right side mein show & update hota hai"
          className="lg:col-span-5"
        >
          <form onSubmit={submitLog} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-xl bg-[#ECF1EC] p-1 text-[11px]">
              {[
                { id: 'water', label: 'Water' },
                { id: 'fertilizer', label: 'Khad' },
                { id: 'labour', label: 'Labour' },
                { id: 'electricity', label: 'Bijli' },
              ].map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setLogMode(m.id as typeof logMode)}
                  className={`rounded-lg py-1.5 font-bold ${logMode === m.id ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="font-bold">Date</label><input type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-semibold" required /></div>
              <div><label className="font-bold">Time</label><input type="time" value={logTime} onChange={(e) => setLogTime(e.target.value)} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-semibold" required /></div>
            </div>

            {logMode === 'water' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="font-bold">Liters Given</label><input type="number" value={logLiters} onChange={(e) => setLogLiters(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-bold tabular-nums" /></div>
                  <div><label className="font-bold">Motor Hours</label><input type="number" step="0.1" value={logHrs} onChange={(e) => setLogHrs(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-bold tabular-nums" /></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="font-bold">Electricity Cost (₹)</label><input type="number" value={entryElecInr} onChange={(e) => setEntryElecInr(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-bold tabular-nums" /></div>
                  <div><label className="font-bold">Labour Charge (₹)</label><input type="number" value={entryLabourInr} onChange={(e) => setEntryLabourInr(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-bold tabular-nums" /></div>
                </div>
              </>
            )}

            {logMode === 'fertilizer' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold">Fertilizer Type</label>
                    <select value={fertName} onChange={(e) => setFertName(e.target.value)} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] bg-white px-2 py-1.5 font-bold">
                      {FERT_LIST.map((f) => <option key={f}>{f}</option>)}
                    </select>
                  </div>
                  <div><label className="font-bold">Quantity (kg)</label><input type="number" step="0.5" min="0.5" value={fertKg} onChange={(e) => setFertKg(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-bold tabular-nums" /></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="font-bold">Fertilizer Cost (₹)</label><input type="number" value={entryCostInr} onChange={(e) => setEntryCostInr(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-bold tabular-nums" /></div>
                  <div><label className="font-bold">Labour Charge (₹)</label><input type="number" value={entryLabourInr} onChange={(e) => setEntryLabourInr(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-bold tabular-nums" /></div>
                </div>
              </>
            )}

            {(logMode === 'labour' || logMode === 'electricity') && (
              <div>
                <label className="font-bold">{logMode === 'labour' ? 'Labour Charge Amount (₹)' : 'Electricity Bill Amount (₹)'}</label>
                <input type="number" min="0" value={entryCostInr} onChange={(e) => setEntryCostInr(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-bold tabular-nums" required />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold">Field Zone</label>
                <select value={logZone} onChange={(e) => setLogZone(e.target.value)} className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] bg-white px-2 py-1.5 font-semibold">
                  <option>Full Field</option>
                  {zones.map((z) => <option key={z.name}>{z.name} ({z.crop})</option>)}
                </select>
              </div>
              <div><label className="font-bold">Notes / Work</label><input value={logNotes} onChange={(e) => setLogNotes(e.target.value)} placeholder="e.g. Weeding / CRI" className="mt-0.5 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5" /></div>
            </div>

            <div className="flex gap-2">
              <button type="submit" className="flex-1 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2.5 text-xs font-extrabold text-white">
                {editingId ? 'Update Saved Record' : `Save ${logMode.toUpperCase()} Record`}
              </button>
              {editingId && (
                <button type="button" onClick={resetLogForm} className="rounded-xl border border-[#DCE4DC] bg-white px-3 py-2 text-xs font-bold">
                  Cancel
                </button>
              )}
            </div>
          </form>
        </SectionCard>

        <SectionCard
          title="3. Same-Page Recordbook & Total Fertilizer Breakdown"
          subtitle={savedLayout?.summary.lastWaterDate ? `Last Watered: ${savedLayout.summary.lastWaterDate} ${savedLayout.summary.lastWaterTime} (${savedLayout.summary.lastWaterLiters.toLocaleString('en-IN')} L) · Total Water: ${savedLayout.summary.totalWaterGivenLiters.toLocaleString('en-IN')} L` : 'Every saved entry displays instantly here'}
          right={<FlaskConical className="h-4 w-4 text-[#059669]" />}
          className="lg:col-span-7"
        >
          {/* Total Fertilizer & Type Breakdown Chips */}
          {savedLayout && Object.keys(savedLayout.summary.fertilizerTotalsKg).length > 0 && (
            <div className="mb-3 rounded-xl bg-[#F4FAF5] border border-[#C6E6CE] p-2.5 space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase text-[#065F46]">Total Fertilizer Used by Type (kg &amp; ₹)</div>
              <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                {Object.entries(savedLayout.summary.fertilizerTotalsKg).map(([nm, kg]) => (
                  <span key={nm} className="rounded-full bg-white border border-[#A7F3D0] px-2.5 py-1 font-bold text-[#0A2F1F]">
                    {nm}: <strong className="text-[#059669]">{kg} kg</strong> ({formatInr(savedLayout.budget.fertilizerCostByType?.[nm] ?? 0)})
                  </span>
                ))}
              </div>
            </div>
          )}

          {!savedLayout?.logs?.length ? (
            <p className="text-xs text-[#5B6D62] py-8 text-center">No records saved yet — add Water, Fertilizer, Labour, or Electricity bill on the left to see live totals &amp; budget here!</p>
          ) : (
            <div className="space-y-2 max-h-[310px] overflow-y-auto pr-1 text-xs">
              {savedLayout.logs.map((lg) => {
                const rowTotal = (lg.costInr || 0) + (lg.labourCostInr || 0) + (lg.electricityCostInr || 0);
                return (
                  <div key={lg.id} className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${editingId === lg.id ? 'border-[#059669] bg-[#ECFDF5]' : 'border-[#DCE4DC] bg-[#F4F7F4]'}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge variant={lg.logType === 'water' ? 'info' : lg.logType === 'fertilizer' ? 'good' : lg.logType === 'labour' ? 'warn' : 'neutral'}>
                          {lg.logType.toUpperCase()}
                        </StatusBadge>
                        <span className="font-extrabold text-[#0A2F1F] tabular-nums">
                          {lg.logType === 'water'
                            ? `${lg.liters.toLocaleString('en-IN')} L · ${lg.durationHrs} hrs`
                            : lg.logType === 'fertilizer'
                            ? `${lg.fertilizerKg} kg · ${lg.fertilizerName}`
                            : lg.logType === 'labour'
                            ? `Labour Work`
                            : `Electricity Bill`}
                        </span>
                        {rowTotal > 0 && (
                          <span className="rounded bg-[#0A2F1F] text-[#FBBF24] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
                            {formatInr(rowTotal)}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#5B6D62] mt-0.5 tabular-nums">
                        {lg.dateStr} at {lg.timeStr} · {lg.zoneName}
                        {lg.electricityCostInr > 0 ? ` · Bijli ${formatInr(lg.electricityCostInr)}` : ''}
                        {lg.labourCostInr > 0 ? ` · Labour ${formatInr(lg.labourCostInr)}` : ''}
                        {lg.notes ? ` · ${lg.notes}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button onClick={() => startEditLog(lg)} className="rounded-lg bg-white border border-[#DCE4DC] hover:border-[#059669] p-1.5 text-[#0A2F1F]" title="Edit & Update">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => deleteLog(lg.id)} className="rounded-lg bg-white border border-[#DCE4DC] hover:border-[#DC2626] p-1.5 text-[#7C8B81] hover:text-[#B91C1C]" title="Delete">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
};
