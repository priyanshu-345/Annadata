import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Lock,
  MapPin,
  PackagePlus,
  Printer,
  QrCode,
  ScanLine,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { CameraUploadCapture } from '../components/CameraUploadCapture';
import { UserGpsPicker, useUserGps } from '../components/UserGpsPicker';
import { PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { API_BASE_URL } from '../config/apiBase';

interface HerbOption {
  name: string;
  hindi: string;
  botanical: string;
  part: string;
  gtin: string;
}

const DEFAULT_HERBS: HerbOption[] = [
  { name: 'Gudmar', hindi: 'गुड़मार', botanical: 'Gymnema sylvestre', part: 'Leaves', gtin: '8901234567011' },
  { name: 'Punarnava', hindi: 'पुनर्नवा', botanical: 'Boerhavia diffusa', part: 'Root / Whole Plant', gtin: '8901234567028' },
  { name: 'Jatamansi', hindi: 'जटामांसी', botanical: 'Nardostachys jatamansi', part: 'Rhizome / Root', gtin: '8901234567035' },
  { name: 'Ashwagandha', hindi: 'अश्वगंधा', botanical: 'Withania somnifera', part: 'Dried Root', gtin: '8901234567042' },
  { name: 'Haritaki', hindi: 'हरीतकी (हरड़)', botanical: 'Terminalia chebula', part: 'Fruit', gtin: '8901234567059' },
  { name: 'Amla', hindi: 'आंवला', botanical: 'Phyllanthus emblica', part: 'Fresh / Dried Fruit', gtin: '8901234567066' },
  { name: 'Brahmi', hindi: 'ब्राह्मी', botanical: 'Bacopa monnieri', part: 'Whole Herb / Leaf', gtin: '8901234567073' },
  { name: 'Giloy', hindi: 'गिलोय', botanical: 'Tinospora cordifolia', part: 'Stem', gtin: '8901234567080' },
  { name: 'Turmeric', hindi: 'हल्दी', botanical: 'Curcuma longa', part: 'Rhizome', gtin: '8901234567097' },
  { name: 'Tulsi', hindi: 'तुलसी', botanical: 'Ocimum tenuiflorum', part: 'Leaves / Aerial', gtin: '8901234567103' },
  { name: 'Shatavari', hindi: 'शतावरी', botanical: 'Asparagus racemosus', part: 'Tuberous Root', gtin: '8901234567110' },
];

interface GacpItem {
  id: string;
  type: string;
  required: boolean;
  title: string;
  description: string;
}

interface VtMeta {
  appName: string;
  packageName: string;
  apkDownloadUrl: string;
  apkSizeMb: number;
  framework: string;
  userRoles: string[];
  custodyEventTypes: string[];
  medicinalHerbs?: HerbOption[];
  gacpChecklist: GacpItem[];
  defaultZkPolygon: number[][];
}

interface VtBatch {
  id: string;
  gs1_id: string;
  gtin: string;
  batch_number: string;
  species: string;
  variety: string;
  quantity_kg: number;
  harvest_date: string;
  expiry_date: string;
  origin_label: string;
  lat: number;
  lng: number;
  geohash: string;
  zk_inside_zone: number;
  created_by_role: string;
  created_by_name: string;
  farmer_phone?: string;
  village?: string;
  tehsil?: string;
  district?: string;
  state?: string;
  pincode?: string;
  fpo_name?: string;
  gps_accuracy_m?: number;
  bigha_standard?: string;
  field_bigha?: number;
  field_biswa?: number;
  field_acres?: number;
  block_index?: number;
  block_hash?: string;
  photo_data_url?: string;
  root_hash: string;
  complianceIds: string[];
  eventsCount?: number;
  compliance: {
    completedCount: number;
    totalCount: number;
    requiredCompleted: number;
    requiredTotal: number;
    scorePct: number;
    requiredPassed: boolean;
  };
}

interface VtEvent {
  id: string;
  batch_id: string;
  event_type: string;
  user_role: string;
  actor_name: string;
  location: string;
  geohash: string;
  notes: string;
  prev_hash: string;
  event_hash: string;
  timestamp: string;
}

type VtTab = 'dashboard' | 'batches' | 'capture' | 'verify' | 'compliance' | 'zk' | 'blockchain';

const BIGHA_FACTOR: Record<string, { sqm: number; per: number }> = {
  'UP Pucca Bigha': { sqm: 2529.285264, per: 20 },
  'UP Kachha Bigha': { sqm: 843.095, per: 20 },
  'Rajasthan / MP Bigha': { sqm: 2529.285264, per: 20 },
  'Bihar / Jharkhand Bigha': { sqm: 2529.285264, per: 20 },
  'Punjab / Haryana (Killa)': { sqm: 4046.856422, per: 8 },
  'Gujarat Bigha': { sqm: 1618.742569, per: 16 },
  'West Bengal / Assam Bigha': { sqm: 1337.803776, per: 20 },
};

const API = `${API_BASE_URL}/api/veridian`;

export const VeridianTracePortalPage: React.FC = () => {
  const { userGps, setUserGps } = useUserGps();
  const qrCaptureRef = useRef<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<VtTab>('capture');
  const [meta, setMeta] = useState<VtMeta | null>(null);
  const [activeRole, setActiveRole] = useState<string>('farmer');
  const [summary, setSummary] = useState({ totalBatches: 0, totalEvents: 0, avgCompliancePct: 0, zkVerifiedCount: 0 });
  const [batches, setBatches] = useState<VtBatch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<VtBatch | null>(null);
  const [selectedEvents, setSelectedEvents] = useState<VtEvent[]>([]);
  const [chainValid, setChainValid] = useState<boolean>(true);
  const [toast, setToast] = useState<string | null>(null);

  // Create Batch / Capture Harvest Form
  const [selectedHerb, setSelectedHerb] = useState<string>('Ashwagandha');
  const [gtin, setGtin] = useState('8901234567042');
  const [batchNumber, setBatchNumber] = useState(`LOT-${Math.floor(1000 + Math.random() * 8999)}`);
  const [species, setSpecies] = useState('Ashwagandha (Withania somnifera)');
  const [variety, setVariety] = useState('Dried Root');
  const [qtyValue, setQtyValue] = useState(50);
  const [qtyUnit, setQtyUnit] = useState<'kg' | 'g' | 'quintal'>('kg');
  const [herbPhotoUrl, setHerbPhotoUrl] = useState<string>('');
  const [originLabel, setOriginLabel] = useState('Registered Herb Farm');
  const [actorName, setActorName] = useState('Farmer Operator');
  const [farmerPhone, setFarmerPhone] = useState('');
  const [village, setVillage] = useState('');
  const [tehsil, setTehsil] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('Uttar Pradesh');
  const [pincode, setPincode] = useState('');
  const [fpoName, setFpoName] = useState('Awadh Herbal FPO');
  const [bighaStandard, setBighaStandard] = useState('UP Pucca Bigha');
  const [fieldBigha, setFieldBigha] = useState(2.5);
  const bStd = BIGHA_FACTOR[bighaStandard] || BIGHA_FACTOR['UP Pucca Bigha'];
  const fieldBiswa = Number((fieldBigha * bStd.per).toFixed(2));
  const fieldAcres = Number(((fieldBigha * bStd.sqm) / 4046.856422).toFixed(3));
  const fieldSqm = Math.round(fieldBigha * bStd.sqm);

  const [chainBlocks, setChainBlocks] = useState<Array<{ block_index: number; timestamp: string; tx_type: string; batch_id: string; payload_hash: string; prev_block_hash: string; nonce: number; block_hash: string; payload: Record<string, unknown> }>>([]);
  const [chainNote, setChainNote] = useState('');
  const [chainNetwork, setChainNetwork] = useState('Annadata Veridian Local PoW Blockchain (SHA-256, Difficulty=2)');
  const [chainVerifyRes, setChainVerifyRes] = useState<{ chainValid: boolean; checkedBlocks: number; tamperedBlockIndex: number | null; reason: string } | null>(null);

  const loadBlockchain = () => {
    fetch(`${API}/blockchain`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d?.blocks) {
        setChainBlocks(d.blocks);
        setChainNote(d.honestNote || '');
        setChainNetwork(d.network || '');
      }
    }).catch(() => {});
  };

  const runVerifyChain = async () => {
    const r = await fetch(`${API}/blockchain/verify`);
    if (r.ok) setChainVerifyRes(await r.json());
  };

  const [createdCard, setCreatedCard] = useState<{
    id: string;
    gs1Id: string;
    geohash: string;
    species: string;
    variety: string;
    qtyKg: number;
    origin: string;
    photoUrl: string;
    rootHash: string;
    harvestDate: string;
    blockIndex?: number;
    blockHash?: string;
  } | null>(null);

  const qtyKg = qtyUnit === 'kg' ? qtyValue : qtyUnit === 'g' ? Number((qtyValue / 1000).toFixed(3)) : Number((qtyValue * 100).toFixed(2));
  const herbsList = meta?.medicinalHerbs?.length ? meta.medicinalHerbs : DEFAULT_HERBS;

  const chooseHerb = (h: HerbOption) => {
    setSelectedHerb(h.name);
    setSpecies(`${h.name} (${h.botanical})`);
    setVariety(h.part);
    setGtin(h.gtin);
  };

  // Add Custody Event Form
  const [evtType, setEvtType] = useState('processing');
  const [evtLoc, setEvtLoc] = useState('Processing Unit');
  const [evtNotes, setEvtNotes] = useState('Cleaned, dried & QC sampled.');

  // Verify Tab
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyDetail, setVerifyDetail] = useState<{ batch: VtBatch; events: VtEvent[]; chainValid: boolean } | null>(null);
  const [verifyErr, setVerifyErr] = useState<string | null>(null);

  // ZK Geofence Tester
  const [zkLat, setZkLat] = useState(18.6);
  const [zkLon, setZkLon] = useState(73.9);
  const [zkRes, setZkRes] = useState<{ insidePermittedZone: boolean; proofHash: string; coarseGeohash: string; note: string } | null>(null);

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 4000);
  };

  const refreshBatches = () => {
    fetch(`${API}/batches`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setSummary(d.summary);
        setBatches(d.batches);
        if (!selectedBatch && d.batches.length > 0) {
          openBatchDetail(d.batches[0].id);
        }
      })
      .catch(() => {});
  };

  const openBatchDetail = (id: string) => {
    fetch(`${API}/batches/${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setSelectedBatch(d.batch);
        setSelectedEvents(d.events || []);
        setChainValid(Boolean(d.chainValid));
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetch(`${API}/meta`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setMeta(d); }).catch(() => {});
    refreshBatches();
    loadBlockchain();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateBatch = async () => {
    const lat = userGps?.lat ?? zkLat;
    const lng = userGps?.lng ?? zkLon;
    const originText = userGps?.label || originLabel;
    const res = await fetch(`${API}/batches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gtin,
        batchNumber,
        species,
        variety,
        quantityKg: qtyKg,
        originLabel: originText,
        lat,
        lng,
        gpsAccuracyM: userGps?.accuracyM ?? 0,
        farmerPhone,
        village,
        tehsil,
        district,
        state: stateName,
        pincode,
        fpoName,
        bighaStandard,
        fieldBigha,
        fieldBiswa,
        fieldAcres,
        createdByRole: activeRole,
        createdByName: actorName,
        photoDataUrl: herbPhotoUrl,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setCreatedCard({
        id: d.id,
        gs1Id: d.gs1Id,
        geohash: d.geohash,
        species,
        variety,
        qtyKg,
        origin: originText,
        photoUrl: herbPhotoUrl,
        rootHash: d.rootHash,
        harvestDate: new Date().toISOString().slice(0, 10),
        blockIndex: d.blockIndex,
        blockHash: d.blockHash,
      });
      setBatchNumber(`LOT-${Math.floor(1000 + Math.random() * 8999)}`);
      refreshBatches();
      loadBlockchain();
      openBatchDetail(d.id);
      setVerifyInput(d.id);
      notify(`Harvest Batch ${d.id} mined into Blockchain Block #${d.blockIndex}!`);
    }
  };

  const downloadCaptureQrPng = () => {
    const svg = qrCaptureRef.current?.querySelector('svg');
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 512, 512);
      ctx.drawImage(img, 24, 24, 464, 464);
      const a = document.createElement('a');
      a.download = `${createdCard?.id || 'herb-batch'}-QR.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
    };
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
  };

  const handleAddEvent = async () => {
    if (!selectedBatch) {
      notify('Select or create a batch first.');
      return;
    }
    const res = await fetch(`${API}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        batchId: selectedBatch.id,
        eventType: evtType,
        userRole: activeRole,
        actorName,
        location: userGps?.label || evtLoc,
        lat: userGps?.lat ?? selectedBatch.lat,
        lng: userGps?.lng ?? selectedBatch.lng,
        notes: evtNotes,
      }),
    });
    if (res.ok) {
      openBatchDetail(selectedBatch.id);
      refreshBatches();
      notify(`Added "${evtType}" custody event with SHA-256 hash chain!`);
    }
  };

  const handleToggleCompliance = async (itemId: string) => {
    if (!selectedBatch) {
      notify('Select a batch first inside Batches tab.');
      return;
    }
    const cur = new Set(selectedBatch.complianceIds || []);
    if (cur.has(itemId)) cur.delete(itemId);
    else cur.add(itemId);
    const nextIds = Array.from(cur);
    const res = await fetch(`${API}/batches/${selectedBatch.id}/compliance`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ complianceIds: nextIds }),
    });
    if (res.ok) {
      openBatchDetail(selectedBatch.id);
      refreshBatches();
    }
  };

  const handleVerify = async () => {
    setVerifyErr(null);
    setVerifyDetail(null);
    let q = verifyInput.trim();
    if (!q) return;
    // Allow pasting full GS1 JSON QR payload!
    try {
      const parsed = JSON.parse(q);
      q = parsed.batchId || parsed.id || parsed.lot || q;
    } catch {}
    const res = await fetch(`${API}/batches/${encodeURIComponent(q)}`);
    if (!res.ok) {
      setVerifyErr('Batch ID / GS1 QR not found in Veridian Trace registry.');
      return;
    }
    setVerifyDetail(await res.json());
  };

  const runZkCheck = async () => {
    const res = await fetch(`${API}/zk-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: zkLat, lon: zkLon }),
    });
    if (res.ok) setZkRes(await res.json());
  };

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Integrated APK Portal · com.example.veridian_trace (Flutter Android)"
        title="Veridian Trace — GS1 Chain-of-Custody, GACP & ZK Portal"
        subtitle="Complete web mirror of every screen & service extracted from your uploaded app-debug.apk (48 MB): GS1 Batch QR, 7 Custody Events, 8 Stakeholder Roles, 18-item GACP Compliance, Consumer Verify & ZK Geofence Proof."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE4DC] bg-white px-2.5 py-1.5 text-xs font-bold">
              <UserCheck className="h-3.5 w-3.5 text-[#059669]" />
              <select value={activeRole} onChange={(e) => setActiveRole(e.target.value)} className="bg-transparent focus:outline-none">
                {(meta?.userRoles || ['farmer', 'aggregator', 'processor', 'distributor', 'retailer', 'consumer']).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <a
              href="/veridian-trace-app-debug.apk"
              download="veridian-trace-app-debug.apk"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] px-3.5 py-2 text-xs font-extrabold text-white shadow"
            >
              <Download className="h-4 w-4" /> Download APK (48 MB)
            </a>
          </div>
        }
      />

      {toast && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-bold text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {toast}
        </div>
      )}

      {/* Navigation Tabs mirroring Veridian Trace APK screens */}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 border border-[#DCE4DC]">
        {[
          { id: 'dashboard', label: 'Dashboard', icon: Smartphone },
          { id: 'batches', label: `Batches & GS1 QR (${batches.length})`, icon: QrCode },
          { id: 'capture', label: 'Capture & Custody Event', icon: PackagePlus },
          { id: 'verify', label: 'Scan & Consumer Verify', icon: ScanLine },
          { id: 'compliance', label: 'GACP Compliance (18)', icon: ClipboardCheck },
          { id: 'zk', label: 'ZK Geofence Proof', icon: Lock },
          { id: 'blockchain', label: `Blockchain Ledger (${chainBlocks.length})`, icon: ShieldCheck },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as VtTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors ${tab === item.id ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'}`}
            >
              <Icon className="h-3.5 w-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Active GS1 Batches" value={String(summary.totalBatches)} hint="veridian_trace SQLite" icon={<QrCode className="h-4 w-4" />} tone="green" />
        <StatCard label="Custody Events" value={String(summary.totalEvents)} hint="SHA-256 hash-chained" icon={<ShieldCheck className="h-4 w-4" />} tone="sky" />
        <StatCard label="Avg GACP Compliance" value={`${summary.avgCompliancePct}%`} hint="18-point checklist" icon={<ClipboardCheck className="h-4 w-4" />} tone="amber" />
        <StatCard label="ZK Zone Verified" value={String(summary.zkVerifiedCount)} hint="Ray-casting geofence" icon={<Lock className="h-4 w-4" />} tone="default" />
      </div>

      {tab === 'dashboard' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Extracted APK Architecture (app-debug.apk)" subtitle="com.example.veridian_trace · 32 Dart source modules" className="lg:col-span-7">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                { title: 'GS1 Service (gs1_service.dart)', desc: 'Generates 01{GTIN14}10{BATCH20}17{YYMMDD} IDs, geohash & JSON QR payloads.' },
                { title: 'Chain of Custody (chain_of_custody.dart)', desc: '7 event stages: harvest, aggregation, processing, packaging, transportation, storage, retail.' },
                { title: 'GACP Compliance (compliance_service.dart)', desc: 'Full 18-item checklist (H001–H006, P001–P004, S001–S003, T001–T002, D001–D003).' },
                { title: 'ZK Permission Geofence (permission_zk.dart)', desc: 'Ray-casting point-in-polygon proof hiding raw coordinates with SHA-256 hash.' },
                { title: '8 Stakeholder Roles (user_models.dart)', desc: 'wildCollector, farmer, aggregator, processor, manufacturer, distributor, retailer, consumer.' },
                { title: 'Consumer Verify & QR Scanner', desc: 'Tamper-evident hash chain verification & printable consumer provenance card.' },
              ].map((f) => (
                <div key={f.title} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3">
                  <div className="font-extrabold text-[#0A2F1F]">{f.title}</div>
                  <div className="text-[11px] text-[#46574E] mt-1">{f.desc}</div>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Active Stakeholder Role & Quick Start" className="lg:col-span-5">
            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-[#0D2419] text-white p-4">
                <div className="text-[10px] uppercase text-[#94C9A9]">Signed-In Role</div>
                <div className="text-xl font-extrabold text-[#FBBF24]">{activeRole}</div>
                <div className="text-[11px] text-[#C8DFD1] mt-1">All created batches & custody handoffs tag this role + geohash + SHA-256 chain.</div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setTab('capture')} className="rounded-xl bg-[#059669] py-2.5 font-extrabold text-white">+ New GS1 Batch</button>
                <button onClick={() => setTab('verify')} className="rounded-xl bg-[#0284C7] py-2.5 font-extrabold text-white">Verify QR</button>
                <button onClick={() => setTab('compliance')} className="rounded-xl bg-[#D97706] py-2.5 font-extrabold text-white">GACP 18 Checks</button>
                <button onClick={() => setTab('zk')} className="rounded-xl bg-[#0A2F1F] py-2.5 font-extrabold text-white">ZK Geofence</button>
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'batches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="GS1 Traceability Batches" className="lg:col-span-5">
            {batches.length === 0 ? (
              <p className="text-xs text-[#5B6D62] py-8 text-center">No batches yet. Go to <strong>Capture &amp; Custody Event</strong> to create your first GS1 batch!</p>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 text-xs">
                {batches.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => openBatchDetail(b.id)}
                    className={`w-full text-left rounded-xl border p-3 ${selectedBatch?.id === b.id ? 'bg-[#ECFDF5] border-[#059669]' : 'bg-[#F4F7F4] border-[#DCE4DC]'}`}
                  >
                    <div className="flex justify-between font-mono font-extrabold text-[#059669]">
                      <span>{b.id}</span>
                      <StatusBadge variant={b.compliance.scorePct >= 75 ? 'good' : 'warn'}>{b.compliance.scorePct}% GACP</StatusBadge>
                    </div>
                    <div className="font-bold text-[#0A2F1F] mt-1">{b.species} · {b.quantity_kg} kg</div>
                    <div className="text-[10px] text-[#5B6D62]">Geohash: {b.geohash} · {b.eventsCount ?? 1} event(s)</div>
                  </button>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Batch Detail, GS1 QR & Custody Timeline" className="lg:col-span-7">
            {!selectedBatch ? (
              <p className="text-xs text-[#5B6D62] py-12 text-center">Select a batch on the left (or create one first).</p>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="flex flex-col sm:flex-row gap-4 items-center rounded-2xl bg-[#0D2419] text-white p-4">
                  <div className="bg-white p-2.5 rounded-xl shrink-0">
                    <QRCodeSVG
                      value={JSON.stringify({
                        batchId: selectedBatch.gs1_id,
                        id: selectedBatch.id,
                        gtin: selectedBatch.gtin,
                        lot: selectedBatch.batch_number,
                        species: selectedBatch.species,
                        quantity: selectedBatch.quantity_kg,
                        geohash: selectedBatch.geohash,
                      })}
                      size={130}
                      fgColor="#0D2419"
                    />
                  </div>
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="font-mono text-[10px] text-[#FDE68A] break-all">GS1: {selectedBatch.gs1_id}</div>
                    <div className="text-base font-extrabold">{selectedBatch.species}</div>
                    <div>{selectedBatch.variety} · <strong>{selectedBatch.quantity_kg} kg</strong></div>
                    <div>Origin: {selectedBatch.origin_label} · Geohash <code>{selectedBatch.geohash}</code></div>
                    {(selectedBatch.village || selectedBatch.district) && (
                      <div className="text-[11px] text-[#C8DFD1]">Farmer: {selectedBatch.created_by_name} {selectedBatch.farmer_phone ? `(${selectedBatch.farmer_phone})` : ''} · {selectedBatch.village}, {selectedBatch.tehsil}, {selectedBatch.district}, {selectedBatch.state} {selectedBatch.pincode}</div>
                    )}
                    {(selectedBatch.field_bigha || 0) > 0 && (
                      <div className="text-[11px] text-[#FDE68A]">Field: {selectedBatch.field_bigha} {selectedBatch.bigha_standard} ({selectedBatch.field_biswa} Visha · {selectedBatch.field_acres} ac)</div>
                    )}
                    {selectedBatch.block_hash && (
                      <div className="text-[10px] font-mono text-emerald-300 truncate">Block #{selectedBatch.block_index}: {selectedBatch.block_hash.slice(0, 24)}…</div>
                    )}
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${selectedBatch.lat},${selectedBatch.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block text-[10px] font-bold text-sky-300 hover:underline mt-0.5"
                    >
                      Verify Geo-Tag on Google Maps →
                    </a>
                    {selectedBatch.photo_data_url && (
                      <img src={selectedBatch.photo_data_url} alt={selectedBatch.species} className="mt-2 h-20 w-28 object-cover rounded-lg border border-white/20" />
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <StatusBadge variant={chainValid ? 'good' : 'risk'}>{chainValid ? 'SHA-256 Chain Intact' : 'Chain Broken!'}</StatusBadge>
                      <StatusBadge variant={selectedBatch.zk_inside_zone ? 'good' : 'warn'}>{selectedBatch.zk_inside_zone ? 'ZK Zone Inside' : 'ZK Zone Outside'}</StatusBadge>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="font-extrabold text-[#0A2F1F] mb-2">Chain-of-Custody Timeline ({selectedEvents.length})</div>
                  <div className="space-y-2 border-l-2 border-[#059669] pl-4">
                    {selectedEvents.map((ev) => (
                      <div key={ev.id} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-2.5">
                        <div className="flex justify-between font-bold text-[#0A2F1F]">
                          <span className="uppercase text-[#059669]">{ev.event_type}</span>
                          <span className="text-[10px] text-[#5B6D62]">{ev.user_role}</span>
                        </div>
                        <div className="text-[11px]">{ev.actor_name} · {ev.location} (<code>{ev.geohash}</code>)</div>
                        {ev.notes && <div className="text-[10px] text-[#5B6D62]">{ev.notes}</div>}
                        <div className="text-[9px] font-mono text-[#64748B] truncate mt-1">hash: {ev.event_hash}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {tab === 'capture' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <SectionCard
              title="1. Capture Harvest — Select Herb, Net Quantity & Photo"
              subtitle="All 11 medicinal herbs: Gudmar, Punarnava, Jatamansi, Ashwagandha, Haritaki, Amla, Brahmi, Giloy, Turmeric, Tulsi & Shatavari"
              className="lg:col-span-7"
            >
              {/* 11 Medicinal Herbs Quick Picker */}
              <div className="mb-4">
                <div className="text-[11px] font-bold uppercase text-[#065F46] mb-2">Select Medicinal Herb</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-xs">
                  {herbsList.map((h) => (
                    <button
                      key={h.name}
                      type="button"
                      onClick={() => chooseHerb(h)}
                      className={`text-left rounded-xl border p-2.5 transition-all ${
                        selectedHerb === h.name ? 'bg-[#ECFDF5] border-[#059669] shadow-sm' : 'bg-[#F4F7F4] border-[#DCE4DC] hover:bg-[#ECF1EC]'
                      }`}
                    >
                      <div className="font-extrabold text-[#0A2F1F]">{h.name}</div>
                      <div className="text-[10px] text-[#059669] font-semibold">{h.hindi}</div>
                      <div className="text-[9px] text-[#5B6D62] italic truncate">{h.botanical}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="font-bold">Selected Herb / Botanical Species</label>
                  <input value={species} onChange={(e) => setSpecies(e.target.value)} className="mt-1 w-full rounded-lg border border-[#059669] bg-white px-3 py-2 font-bold" />
                </div>
                <div>
                  <label className="font-bold">Plant Part / Variety</label>
                  <input value={variety} onChange={(e) => setVariety(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2 font-semibold" />
                </div>
                <div>
                  <label className="font-bold">Net Quantity *</label>
                  <div className="mt-1 flex gap-2">
                    <input type="number" step="0.5" min="0.1" value={qtyValue} onChange={(e) => setQtyValue(Number(e.target.value) || 0)} className="flex-1 rounded-lg border border-[#D97706] bg-[#FFFBEB] px-3 py-2 font-extrabold tabular-nums" />
                    <select value={qtyUnit} onChange={(e) => setQtyUnit(e.target.value as 'kg' | 'g' | 'quintal')} className="rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold">
                      <option value="kg">kg</option>
                      <option value="g">g</option>
                      <option value="quintal">quintal</option>
                    </select>
                  </div>
                  <div className="text-[10px] text-[#5B6D62] mt-0.5 tabular-nums">= {qtyKg} kg net weight</div>
                </div>
                <div><label className="font-bold">GTIN-14</label><input value={gtin} onChange={(e) => setGtin(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2 font-mono font-bold" /></div>
                <div><label className="font-bold">Lot / Batch Number</label><input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2 font-mono font-bold" /></div>
                <div><label className="font-bold">Collector / Farmer Name *</label><input value={actorName} onChange={(e) => setActorName(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2 font-semibold" /></div>
                <div><label className="font-bold">Farmer Phone / WhatsApp</label><input value={farmerPhone} onChange={(e) => setFarmerPhone(e.target.value)} placeholder="10-digit mobile" className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2 font-semibold" /></div>
                <div><label className="font-bold">Village / Gram</label><input value={village} onChange={(e) => setVillage(e.target.value)} placeholder="Village name" className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2" /></div>
                <div><label className="font-bold">Tehsil / Block</label><input value={tehsil} onChange={(e) => setTehsil(e.target.value)} placeholder="Tehsil / Block" className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2" /></div>
                <div><label className="font-bold">District / Zila</label><input value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="District" className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2" /></div>
                <div><label className="font-bold">State &amp; PIN</label><div className="mt-1 flex gap-2"><input value={stateName} onChange={(e) => setStateName(e.target.value)} className="flex-1 rounded-lg border border-[#DCE4DC] px-2.5 py-2" /><input value={pincode} onChange={(e) => setPincode(e.target.value)} placeholder="PIN" className="w-24 rounded-lg border border-[#DCE4DC] px-2 py-2 font-mono" /></div></div>
                <div><label className="font-bold">FPO / SHG Name</label><input value={fpoName} onChange={(e) => setFpoName(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2" /></div>
                <div><label className="font-bold">Origin / Harvest Site Label</label><input value={originLabel} onChange={(e) => setOriginLabel(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2 font-semibold" /></div>
              </div>

              <div className="mt-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 text-xs space-y-2">
                <div className="font-extrabold text-[#065F46] uppercase text-[11px]">Geo-Tagged Field Area (Bigha &amp; Biswa / Visha)</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select value={bighaStandard} onChange={(e) => setBighaStandard(e.target.value)} className="rounded-lg border border-[#059669] bg-white px-2.5 py-2 font-bold">
                    {Object.keys(BIGHA_FACTOR).map((k) => <option key={k}>{k}</option>)}
                  </select>
                  <input type="number" step="0.25" min="0.1" value={fieldBigha} onChange={(e) => setFieldBigha(Number(e.target.value) || 0)} className="rounded-lg border border-[#059669] bg-white px-3 py-2 font-extrabold tabular-nums" placeholder="Bigha" />
                  <div className="rounded-lg bg-white border border-[#A7F3D0] px-2.5 py-2 font-extrabold text-[#065F46] tabular-nums flex items-center justify-center text-[11px]">
                    {fieldBigha} Bigha = {fieldBiswa} Visha ({fieldAcres} ac)
                  </div>
                </div>
                <div className="text-[10px] text-[#065F46] tabular-nums">Total: {fieldSqm.toLocaleString('en-IN')} m² · {fieldAcres} acres · {fieldBiswa} Biswa/Visha</div>
              </div>

              <div className="mt-3">
                <UserGpsPicker value={userGps} onSelect={(loc) => { setUserGps(loc); setOriginLabel(loc.label); }} onClear={() => setUserGps(null)} compact title="Geo-Tag Harvest GPS Location (Lat / Lng)" />
              </div>

              <div className="mt-4">
                <div className="text-[11px] font-bold uppercase text-[#065F46] mb-1.5">Click Herb Photo (Camera / Upload)</div>
                <CameraUploadCapture
                  captureLabel={`Click ${selectedHerb} Photo`}
                  previewUrl={herbPhotoUrl || null}
                  heightClass="h-[190px]"
                  onCapture={({ dataUrl }) => setHerbPhotoUrl(dataUrl)}
                />
              </div>

              <button onClick={handleCreateBatch} className="mt-4 w-full rounded-xl bg-[#059669] hover:bg-[#047857] py-3 text-sm font-extrabold text-white shadow">
                Generate Batch ID &amp; Live Herb QR Passport
              </button>
            </SectionCard>

            {/* Right: Instant Generated Batch ID + QR Passport + Custody Handoff */}
            <div className="lg:col-span-5 space-y-5">
              <SectionCard title="Generated Batch ID & QR Passport" subtitle={createdCard ? 'Saved to SQLite & ready to scan!' : 'Fill herb, net quantity & photo, then click Generate'}>
                <div className="flex flex-col items-center text-center space-y-3 text-xs">
                  {((createdCard?.photoUrl || herbPhotoUrl)) && (
                    <img
                      src={createdCard?.photoUrl || herbPhotoUrl}
                      alt={createdCard?.species || species}
                      className="w-full h-36 object-cover rounded-xl border border-[#DCE4DC]"
                    />
                  )}
                  <div ref={qrCaptureRef} className="rounded-2xl border-2 border-[#0A2F1F] bg-white p-3.5 shadow">
                    <QRCodeSVG
                      value={JSON.stringify({
                        batchId: createdCard?.id || 'PREVIEW',
                        gs1Id: createdCard?.gs1Id || `01${gtin.padStart(14, '0')}10${batchNumber}`,
                        herb: createdCard?.species || species,
                        part: createdCard?.variety || variety,
                        netQtyKg: createdCard?.qtyKg ?? qtyKg,
                        origin: createdCard?.origin || originLabel,
                        geohash: createdCard?.geohash || 'pending',
                        collector: actorName,
                        role: activeRole,
                        harvestDate: createdCard?.harvestDate || new Date().toISOString().slice(0, 10),
                      })}
                      size={180}
                      level="M"
                      fgColor="#0D2419"
                    />
                  </div>
                  <div className="w-full rounded-xl bg-[#0D2419] text-white p-3.5 text-left space-y-1 tabular-nums">
                    <div className="flex justify-between"><span>Batch ID</span><strong className="font-mono text-[#FBBF24]">{createdCard?.id || 'Click Generate →'}</strong></div>
                    <div className="flex justify-between"><span>Herb</span><strong className="text-emerald-300 truncate ml-2">{createdCard?.species || species}</strong></div>
                    <div className="flex justify-between"><span>Part / Form</span><strong>{createdCard?.variety || variety}</strong></div>
                    <div className="flex justify-between"><span>Net Quantity</span><strong className="text-[#FBBF24]">{createdCard?.qtyKg ?? qtyKg} kg</strong></div>
                    <div className="text-[10px] font-mono text-[#94C9A9] break-all pt-1">GS1: {createdCard?.gs1Id || '(generated on save)'}</div>
                    {createdCard && (
                      <div className="text-[10px] text-[#B7C9BE]">Origin: {createdCard.origin} · Geohash: <code>{createdCard.geohash}</code></div>
                    )}
                    {createdCard?.blockHash && (
                      <div className="text-[10px] font-mono text-emerald-300 break-all">Block #{createdCard.blockIndex}: {createdCard.blockHash.slice(0, 28)}…</div>
                    )}
                    <div className="text-[10px] text-[#FDE68A]">Field: {fieldBigha} Bigha ({fieldBiswa} Visha / {fieldAcres} ac)</div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 w-full">
                    <button onClick={downloadCaptureQrPng} className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#0A2F1F] py-2 font-extrabold text-white">
                      <Download className="h-3.5 w-3.5" /> Download QR
                    </button>
                    <button onClick={() => window.print()} className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] py-2 font-extrabold text-[#0A2F1F]">
                      <Printer className="h-3.5 w-3.5" /> Print Label
                    </button>
                  </div>
                </div>
              </SectionCard>

              <SectionCard title="2. Add Custody Event Handoff" subtitle={selectedBatch ? `Active Batch: ${selectedBatch.id}` : 'Select a batch first'}>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="font-bold">Custody Event Type (7 stages)</label>
                    <select value={evtType} onChange={(e) => setEvtType(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-bold">
                      {(meta?.custodyEventTypes || ['harvest', 'aggregation', 'processing', 'packaging', 'transportation', 'storage', 'retail']).map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div><label className="font-bold">Facility / Location</label><input value={evtLoc} onChange={(e) => setEvtLoc(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2" /></div>
                  <div><label className="font-bold">Notes / QC / Temp</label><textarea rows={2} value={evtNotes} onChange={(e) => setEvtNotes(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2" /></div>
                  <button onClick={handleAddEvent} disabled={!selectedBatch} className="w-full rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-40 py-2.5 text-xs font-extrabold text-white shadow">
                    Append Hash-Chained Event ({activeRole})
                  </button>
                </div>
              </SectionCard>
            </div>
          </div>
        </div>
      )}

      {tab === 'verify' && (
        <SectionCard title="Consumer Verify & GS1 QR Scanner" subtitle="Paste Batch ID (VT-...), Lot Number, or raw GS1 JSON payload from QR scan">
          <div className="flex gap-2 text-xs mb-4">
            <input value={verifyInput} onChange={(e) => setVerifyInput(e.target.value)} placeholder="VT-XXXXXX or paste GS1 JSON..." className="flex-1 rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] px-3 py-2.5 font-mono font-semibold" />
            <button onClick={handleVerify} className="rounded-xl bg-[#0A2F1F] px-5 py-2.5 font-extrabold text-white">Verify Provenance</button>
          </div>
          {verifyErr && <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 text-xs font-bold text-[#991B1B]">{verifyErr}</div>}
          {verifyDetail && (
            <div className="rounded-2xl border-2 border-[#059669] bg-[#ECFDF5] p-5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-base font-extrabold text-[#065F46]">{verifyDetail.batch.species} — {verifyDetail.batch.id}</div>
                <StatusBadge variant={verifyDetail.chainValid ? 'good' : 'risk'}>{verifyDetail.chainValid ? 'Verified Tamper-Evident Chain' : 'Integrity Warning'}</StatusBadge>
              </div>
              <div><strong>GS1 ID:</strong> <code>{verifyDetail.batch.gs1_id}</code></div>
              <div><strong>Quantity:</strong> {verifyDetail.batch.quantity_kg} kg · <strong>Compliance:</strong> {verifyDetail.batch.compliance.scorePct}% ({verifyDetail.batch.compliance.completedCount}/18)</div>
              <div><strong>Events Verified:</strong> {verifyDetail.events.length} custody handoff(s)</div>
            </div>
          )}
        </SectionCard>
      )}

      {tab === 'compliance' && (
        <SectionCard title="18-Item GACP Compliance Checklist (compliance_service.dart)" subtitle={selectedBatch ? `Active Batch: ${selectedBatch.id} (${selectedBatch.compliance.scorePct}%)` : 'Select a batch inside Batches tab first'}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            {(meta?.gacpChecklist || []).map((it) => {
              const checked = selectedBatch?.complianceIds?.includes(it.id) ?? false;
              return (
                <button
                  key={it.id}
                  onClick={() => handleToggleCompliance(it.id)}
                  className={`text-left rounded-xl border p-3 flex items-start gap-2.5 ${checked ? 'bg-[#ECFDF5] border-[#059669]' : 'bg-[#F4F7F4] border-[#DCE4DC]'}`}
                >
                  <CheckCircle2 className={`h-4 w-4 shrink-0 mt-0.5 ${checked ? 'text-[#059669]' : 'text-[#94A3B8]'}`} />
                  <div>
                    <div className="font-extrabold text-[#0A2F1F]">{it.id} · {it.title} {it.required && <span className="text-[9px] text-[#DC2626]">*REQ</span>}</div>
                    <div className="text-[11px] text-[#46574E]">{it.description}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </SectionCard>
      )}

      {tab === 'blockchain' && (
        <div className="space-y-4">
          <SectionCard
            title={chainNetwork}
            subtitle={chainNote || 'SHA-256 Proof-of-Work hash-linked ledger securing every harvest batch & custody handoff'}
            right={
              <button onClick={runVerifyChain} className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] px-4 py-2 text-xs font-extrabold text-white shadow">
                <ShieldCheck className="h-4 w-4" /> Verify Entire Chain Integrity
              </button>
            }
          >
            {chainVerifyRes && (
              <div className={`mb-4 rounded-xl border p-3 text-xs font-bold ${chainVerifyRes.chainValid ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'}`}>
                {chainVerifyRes.chainValid ? '✓ ' : '✕ '} {chainVerifyRes.reason}
              </div>
            )}
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1 text-xs font-mono">
              {chainBlocks.map((blk) => (
                <div key={blk.block_index} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3.5 space-y-1">
                  <div className="flex flex-wrap justify-between items-center gap-2 font-sans">
                    <span className="font-extrabold text-[#0A2F1F]">Block #{blk.block_index} · <StatusBadge variant={blk.tx_type === 'GENESIS' ? 'info' : 'good'}>{blk.tx_type}</StatusBadge></span>
                    <span className="text-[10px] text-[#5B6D62]">Nonce: <strong>{blk.nonce}</strong> · Batch: <strong>{blk.batch_id}</strong></span>
                  </div>
                  <div className="text-[10px] text-[#065F46] break-all"><strong>hash:</strong> {blk.block_hash}</div>
                  <div className="text-[10px] text-[#64748B] break-all"><strong>prev:</strong> {blk.prev_block_hash}</div>
                  <div className="text-[10px] text-[#46574E] break-all"><strong>data:</strong> {JSON.stringify(blk.payload)}</div>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'zk' && (
        <SectionCard title="Zero-Knowledge Geofence Permission Proof (permission_zk.dart)" subtitle="Ray-casting point-in-polygon check — outputs inside/outside proof hash without exposing raw GPS">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs items-end">
            <div><label className="font-bold">Latitude</label><input type="number" step="0.01" value={zkLat} onChange={(e) => setZkLat(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2 font-mono font-bold" /></div>
            <div><label className="font-bold">Longitude</label><input type="number" step="0.01" value={zkLon} onChange={(e) => setZkLon(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-3 py-2 font-mono font-bold" /></div>
            <button onClick={runZkCheck} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2F1F] py-2.5 font-extrabold text-white">
              <MapPin className="h-4 w-4 text-[#FBBF24]" /> Test Permitted Zone
            </button>
            {userGps && (
              <button onClick={() => { setZkLat(userGps.lat); setZkLon(userGps.lng); }} className="rounded-xl border border-[#0284C7] text-[#0284C7] py-2.5 font-bold">
                Use My GPS
              </button>
            )}
          </div>
          {zkRes && (
            <div className={`mt-4 rounded-2xl border p-4 text-xs space-y-1 ${zkRes.insidePermittedZone ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]' : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'}`}>
              <div className="text-sm font-extrabold">{zkRes.insidePermittedZone ? '✓ INSIDE Permitted Harvest Zone' : '✕ OUTSIDE Permitted Zone'}</div>
              <div><strong>ZK Selective-Disclosure Proof Hash:</strong> <code>{zkRes.proofHash}</code> · Coarse Geohash: <code>{zkRes.coarseGeohash}</code></div>
              <div className="text-[11px] opacity-90">{zkRes.note}</div>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
};
