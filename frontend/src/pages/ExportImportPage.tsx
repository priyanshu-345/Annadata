import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Download, FileText, Globe2, Plane, Printer, QrCode, Save, Ship } from 'lucide-react';
import { EXPORT_DESTINATIONS } from '../data/farmData';
import { useApp } from '../context/AppContext';
import { useUserGps } from '../components/UserGpsPicker';
import { formatInr, PageHeader, SectionCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';
import { API_BASE_URL } from '../config/apiBase';

interface SavedQrRow {
  batch_id: string;
  crop: string;
  variety: string;
  farmer_name: string;
  farmer_phone?: string;
  fpo_name: string;
  district: string;
  origin_gps?: string;
  bigha?: number;
  yield_per_bigha?: number;
  quantity_q: number;
  price_per_q?: number;
  total_value_inr?: number;
  grade: string;
  moisture_pct: number;
  harvest_date?: string;
  pesticide_note?: string;
  destination: string;
  status: string;
}

export const ExportImportPage: React.FC = () => {
  const { addBatch, activeFarm, t } = useApp();
  const { userGps } = useUserGps();
  const qrWrapRef = useRef<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<'export' | 'import' | 'qr'>('qr');
  const [selectedCountry, setSelectedCountry] = useState(EXPORT_DESTINATIONS[0].country);
  const [tonnes, setTonnes] = useState(10);
  const [checkedDocs, setCheckedDocs] = useState<string[]>(['APEDA Registration (RCMC)']);
  const [showDocPreview, setShowDocPreview] = useState(false);

  // Import Landed Cost State
  const [importFobUsd, setImportFobUsd] = useState(420);
  const [usdInr, setUsdInr] = useState(84);
  const [importDutyPct, setImportDutyPct] = useState(10);
  const [freightPerTInr, setFreightPerTInr] = useState(5500);
  const [domesticPricePerT, setDomesticPricePerT] = useState(41000);

  // LIVE FARMER-TO-BUYER QR BUILDER STATE (updates QR code live on every edit!)
  const [batchId, setBatchId] = useState(`ANX-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`);
  const [cropName, setCropName] = useState(activeFarm.currentCrop || 'Wheat');
  const [variety, setVariety] = useState('Certified HD-3086');
  const [bigha, setBigha] = useState(3.0);
  const [yieldPerBigha, setYieldPerBigha] = useState(11.5);
  const [quantityQ, setQuantityQ] = useState(34.5);
  const [pricePerQ, setPricePerQ] = useState(2650);
  const [grade, setGrade] = useState('A+ Export');
  const [moisturePct, setMoisturePct] = useState(11.2);
  const [harvestDate, setHarvestDate] = useState(new Date().toISOString().slice(0, 10));
  const [origin, setOrigin] = useState(`${activeFarm.village}, ${activeFarm.district}, ${activeFarm.state}`);
  const [originGps, setOriginGps] = useState('');
  const [farmerName, setFarmerName] = useState('');
  const [farmerPhone, setFarmerPhone] = useState('');
  const [fpoName, setFpoName] = useState('Awadh Kisan FPO');
  const [pesticideNote, setPesticideNote] = useState('Balanced IPM · No restricted residue');
  const [destination, setDestination] = useState(EXPORT_DESTINATIONS[0].country);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [savedQrList, setSavedQrList] = useState<SavedQrRow[]>([]);

  const [verifyBatchInput, setVerifyBatchInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<{ ok: boolean; text: string } | null>(null);

  const loadSavedBatches = () => {
    fetch(`${API_BASE_URL}/api/harvest/batches`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.batches) setSavedQrList(d.batches); })
      .catch(() => {});
  };

  useEffect(() => {
    loadSavedBatches();
  }, []);

  const dest = EXPORT_DESTINATIONS.find((d) => d.country === selectedCountry) || EXPORT_DESTINATIONS[0];
  const kgTotal = tonnes * 1000;
  const grossExportInr = kgTotal * dest.fobPricePerKgInr;
  const freightInr = kgTotal * dest.freightPerKgInr;
  const packAndTestInr = tonnes * 6200;
  const netRealization = grossExportInr - freightInr - packAndTestInr;

  const importBaseInr = importFobUsd * usdInr;
  const importDutyInr = (importBaseInr + freightPerTInr) * (importDutyPct / 100);
  const landedCostPerT = Math.round(importBaseInr + freightPerTInr + importDutyInr);

  const totalSellingValue = Math.round(quantityQ * pricePerQ);
  const pricePerKg = Number((pricePerQ / 100).toFixed(2));
  const totalKgBatch = Math.round(quantityQ * 100);

  // Live QR JSON payload updated automatically on EVERY keystroke!
  const liveQrPayload = useMemo(
    () =>
      JSON.stringify({
        batchId,
        crop: cropName,
        variety,
        bigha,
        yieldPerBighaQ: yieldPerBigha,
        qtyQ: quantityQ,
        qtyKg: totalKgBatch,
        pricePerQInr: pricePerQ,
        pricePerKgInr: pricePerKg,
        totalValueInr: totalSellingValue,
        grade,
        moisturePct,
        harvestDate,
        origin,
        gps: originGps || (userGps ? `${userGps.lat.toFixed(5)},${userGps.lng.toFixed(5)}` : ''),
        farmer: farmerName || 'Pending Farmer Name',
        phone: farmerPhone,
        fpo: fpoName,
        note: pesticideNote,
        dest: destination,
      }),
    [batchId, cropName, variety, bigha, yieldPerBigha, quantityQ, totalKgBatch, pricePerQ, pricePerKg, totalSellingValue, grade, moisturePct, harvestDate, origin, originGps, userGps, farmerName, farmerPhone, fpoName, pesticideNote, destination]
  );

  const toggleDoc = (doc: string) => {
    setCheckedDocs((prev) => (prev.includes(doc) ? prev.filter((x) => x !== doc) : [...prev, doc]));
  };

  const handleSaveQrBatch = async () => {
    const newId = batchId.trim() || `ANX-${Date.now()}`;
    const gpsStr = originGps || (userGps ? `${userGps.lat.toFixed(5)},${userGps.lng.toFixed(5)}` : '');
    addBatch({
      batchId: newId,
      crop: cropName,
      variety,
      farmerName: farmerName || 'Farmer',
      fpoName,
      district: origin,
      harvestDate,
      quantityQ,
      grade: grade.startsWith('A+') ? 'A+' : grade.startsWith('B') ? 'B' : 'A',
      moisturePct,
      pesticideRecord: pesticideNote,
      storageTempC: cropName.toLowerCase().includes('mango') ? '12.5°C Cold Chain' : '21°C Dry Hermetic',
      certifications: ['Farmer QR Passport', `₹${pricePerQ}/q`, `Grade ${grade}`],
      destination,
      status: 'Harvested',
    });
    try {
      const res = await fetch(`${API_BASE_URL}/api/harvest/batches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batchId: newId,
          crop: cropName,
          variety,
          farmerName: farmerName || 'Farmer',
          farmerPhone,
          fpoName,
          district: origin,
          originGps: gpsStr,
          bigha,
          yieldPerBigha,
          quantityQ,
          pricePerQ,
          totalValueInr: totalSellingValue,
          grade,
          moisturePct,
          harvestDate,
          pesticideNote,
          destination,
        }),
      });
      if (res.ok) {
        setVerifyBatchInput(newId);
        loadSavedBatches();
        setSaveToast(`Saved QR Batch ${newId} (${quantityQ} q @ ${formatInr(pricePerQ)}/q = ${formatInr(totalSellingValue)}) to SQLite!`);
        setTimeout(() => setSaveToast(null), 5000);
      }
    } catch {
      setSaveToast('Could not reach backend port 8010 to save in SQLite (QR still works locally).');
    }
  };

  const handleDownloadQrPng = () => {
    const svg = qrWrapRef.current?.querySelector('svg');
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
      a.download = `${batchId || 'farmer-batch'}-QR.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
    };
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
  };

  const handleVerifyBatch = async () => {
    setVerifyResult(null);
    const id = verifyBatchInput.trim();
    if (!id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/traceability/${encodeURIComponent(id)}`);
      const d = await res.json();
      if (!res.ok) {
        setVerifyResult({ ok: false, text: d.detail || 'Batch QR record not found in SQLite registry.' });
        return;
      }
      const b = d.batch;
      setVerifyResult({
        ok: true,
        text: `VERIFIED: ${b.crop} (${b.variety}) · ${b.bigha || 0} Bigha (${b.yield_per_bigha || 0} q/Bigha) · ${b.quantity_q} q @ ₹${b.price_per_q || 0}/q (Total ₹${Math.round(b.total_value_inr || 0).toLocaleString('en-IN')}) · Grade ${b.grade} · Farmer: ${b.farmer_name} ${b.farmer_phone ? `(${b.farmer_phone})` : ''} · Origin: ${b.district} → ${b.destination}`,
      });
    } catch {
      setVerifyResult({ ok: false, text: 'Backend API unreachable on port 8010.' });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module 17 · Category K (Problems 93–100) · Innovation 5"
        title={t('Export-Import Hub & Farm-to-Export QR Traceability', 'निर्यात-आयात हब व QR ट्रेसेबिलिटी')}
        subtitle={t(
          'Dedicated global trade workbench: APEDA/IEC/phytosanitary checklists, export realization calculator, import landed cost, and scannable batch QR passports.',
          'APEDA/DGFT नियम, एक्सपोर्ट मार्जिन, इम्पोर्ट ड्यूटी और असली स्कैन होने वाला QR ट्रेसेबिलिटी पासपोर्ट।'
        )}
        actions={
          <div className="flex rounded-xl bg-[#EFECE3] p-1 border border-[#DDD7C8]">
            {[
              { id: 'export', label: 'Export Hub', icon: Plane },
              { id: 'import', label: 'Import Intel', icon: Ship },
              { id: 'qr', label: 'QR Traceability', icon: QrCode },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id as typeof tab)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    tab === item.id ? 'bg-[#14532D] text-white' : 'text-[#4A5A50]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        }
      />

      <SolvedProblemsStrip problemNumbers={[90, 93, 94, 95, 96, 97, 98, 99, 100]} title="Complete Category K Export/Import, Value Addition, APEDA/DGFT Docs & QR Traceability (#90, #93–#100)" />

      {tab === 'export' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Export Margin & Destination Planner" subtitle="Country demand, cold-chain, freight & net realization" right={<Globe2 className="h-5 w-5 text-[#14532D]" />} className="lg:col-span-7">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
              {EXPORT_DESTINATIONS.map((d) => (
                <button
                  key={d.country}
                  onClick={() => setSelectedCountry(d.country)}
                  className={`rounded-xl border p-3 text-left transition-all ${
                    d.country === selectedCountry
                      ? 'border-[#14532D] bg-[#E4F2E8]'
                      : 'border-[#E3DDD0] bg-[#FAF8F3]'
                  }`}
                >
                  <div className="text-xs font-extrabold text-[#14231B]">{d.country}</div>
                  <div className="text-[11px] text-[#14532D] font-bold mt-0.5 tabular-nums">Demand {d.demandIndex}/100</div>
                  <div className="text-[10px] text-[#647369]">{d.transitDays}d transit</div>
                </button>
              ))}
            </div>

            <div className="mb-4 text-xs">
              <div className="flex justify-between mb-1"><span className="font-bold">Shipment Volume (Tonnes)</span><strong className="tabular-nums">{tonnes} tonnes ({kgTotal.toLocaleString('en-IN')} kg)</strong></div>
              <input type="range" min="1" max="50" value={tonnes} onChange={(e) => setTonnes(Number(e.target.value))} className="w-full accent-[#14532D]" />
            </div>

            <div className="rounded-2xl bg-[#0D2419] text-white p-5 space-y-2.5 text-xs tabular-nums">
              <div className="flex justify-between"><span>Indicative Realization (₹{dest.fobPricePerKgInr}/kg)</span><strong>{formatInr(grossExportInr)}</strong></div>
              <div className="flex justify-between text-[#FCA5A5]"><span>Est. Freight & Cold-Chain (₹{dest.freightPerKgInr}/kg)</span><strong>-{formatInr(freightInr)}</strong></div>
              <div className="flex justify-between text-[#FCA5A5]"><span>Packhouse, MRL Test & Docs</span><strong>-{formatInr(packAndTestInr)}</strong></div>
              <div className="flex justify-between pt-2.5 border-t border-white/15 text-base">
                <span className="font-bold text-[#FBBF24]">Est. Net Realization</span>
                <strong className="font-extrabold text-emerald-300">{formatInr(netRealization)}</strong>
              </div>
              <div className="text-[11px] text-[#94C9A9]">
                Top Crops: {dest.topCrops.join(', ')} · Target Import Duty: {dest.dutyPct}% · Note: Actual transactions require authorized exporters, customs brokers & NPPO inspection.
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title={`Compliance Checklist · ${dest.country}`}
            subtitle="Track mandatory APEDA, DGFT, IEC & phytosanitary readiness"
            right={<FileText className="h-5 w-5 text-[#D97706]" />}
            className="lg:col-span-5"
          >
            <div className="space-y-2 mb-4">
              {dest.compliance.map((doc) => {
                const done = checkedDocs.includes(doc);
                return (
                  <button
                    key={doc}
                    onClick={() => toggleDoc(doc)}
                    className={`w-full text-left rounded-xl border p-3 text-xs flex items-center gap-2.5 transition-colors ${
                      done ? 'border-[#14532D] bg-[#E4F2E8] text-[#14532D] font-bold' : 'border-[#E3DDD0] bg-[#FAF8F3] text-[#14231B]'
                    }`}
                  >
                    <CheckCircle2 className={`h-4 w-4 shrink-0 ${done ? 'text-[#14532D]' : 'text-[#9E9787]'}`} />
                    <span>{doc}</span>
                  </button>
                );
              })}
            </div>
            <div className="rounded-xl bg-[#FAF8F3] border border-[#E3DDD0] p-3 text-[11px] text-[#4A5A50]">
              <strong>Auto-Generated Preview Ready:</strong> Commercial Invoice · Packing List · FPO Declaration · TraceNet Batch ID. Always validate final filings with licensed CHA / customs broker.
            </div>
            <button
              onClick={() => setShowDocPreview(!showDocPreview)}
              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#14532D] hover:bg-[#1E6B3E] py-2.5 text-xs font-bold text-white"
            >
              <Printer className="h-4 w-4" />
              {showDocPreview ? 'Hide Draft Invoice & Packing List' : 'Preview Draft Commercial Invoice & Packing List (#96)'}
            </button>
            {showDocPreview && (
              <div className="mt-3 rounded-xl border-2 border-[#14532D] bg-white p-4 text-[11px] font-mono space-y-1.5">
                <div className="font-extrabold text-[#14532D] text-xs">DRAFT EXPORT COMMERCIAL INVOICE · ANX-INV-2026-041</div>
                <div>Exporter: Awadh Kisan FPO Federation (Lucknow, UP)</div>
                <div>Destination: {dest.country} ({dest.transitDays}d transit)</div>
                <div>Cargo: {tonnes} MT {dest.topCrops[0]} · Grade A+</div>
                <div>FOB Value: {formatInr(grossExportInr)} · Cold Chain: {dest.coldChainRequired ? 'Yes (12.5°C)' : 'Dry'}</div>
                <div className="text-[#B45309] font-sans font-semibold pt-1">Draft for preparation only — requires IEC, APEDA RCMC & NPPO phytosanitary sign-off.</div>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {tab === 'import' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Import Intelligence & Landed-Cost Calculator" subtitle="Compare imported commodity landed cost vs. domestic market price" className="lg:col-span-6">
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold">FOB Price (USD / Tonne)</label>
                  <input type="number" value={importFobUsd} onChange={(e) => setImportFobUsd(Number(e.target.value) || 0)} className="mt-1 w-full rounded-lg border border-[#DDD7C8] bg-white px-3 py-2 font-bold tabular-nums" />
                </div>
                <div>
                  <label className="font-bold">USD / INR Rate</label>
                  <input type="number" value={usdInr} onChange={(e) => setUsdInr(Number(e.target.value) || 84)} className="mt-1 w-full rounded-lg border border-[#DDD7C8] bg-white px-3 py-2 font-bold tabular-nums" />
                </div>
                <div>
                  <label className="font-bold">Import Duty / Tariff (%)</label>
                  <input type="number" value={importDutyPct} onChange={(e) => setImportDutyPct(Number(e.target.value) || 0)} className="mt-1 w-full rounded-lg border border-[#DDD7C8] bg-white px-3 py-2 font-bold tabular-nums" />
                </div>
                <div>
                  <label className="font-bold">Freight + Port (₹/Tonne)</label>
                  <input type="number" value={freightPerTInr} onChange={(e) => setFreightPerTInr(Number(e.target.value) || 0)} className="mt-1 w-full rounded-lg border border-[#DDD7C8] bg-white px-3 py-2 font-bold tabular-nums" />
                </div>
              </div>
              <div>
                <label className="font-bold">Domestic Benchmark Price (₹/Tonne)</label>
                <input type="number" value={domesticPricePerT} onChange={(e) => setDomesticPricePerT(Number(e.target.value) || 0)} className="mt-1 w-full rounded-lg border border-[#DDD7C8] bg-white px-3 py-2 font-bold tabular-nums" />
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Domestic vs. Import Arbitrage Result" className="lg:col-span-6">
            <div className="space-y-3 text-sm tabular-nums">
              <div className="flex justify-between py-2 border-b border-[#EFECE3]"><span>Base FOB (INR/t)</span><strong>{formatInr(importBaseInr)}</strong></div>
              <div className="flex justify-between py-2 border-b border-[#EFECE3]"><span>Freight & Port Handling</span><strong>{formatInr(freightPerTInr)}</strong></div>
              <div className="flex justify-between py-2 border-b border-[#EFECE3]"><span>Duty & Tariff ({importDutyPct}%)</span><strong>{formatInr(importDutyInr)}</strong></div>
              <div className="rounded-xl bg-[#0D2419] text-white p-4 flex items-center justify-between">
                <span className="font-bold">Total Landed Cost / Tonne</span>
                <span className="text-2xl font-extrabold text-[#FBBF24]">{formatInr(landedCostPerT)}</span>
              </div>
              <StatusBadge variant={landedCostPerT > domesticPricePerT ? 'good' : 'warn'}>
                {landedCostPerT > domesticPricePerT
                  ? `Domestic produce is cheaper by ${formatInr(landedCostPerT - domesticPricePerT)}/t`
                  : `Imports undercut domestic by ${formatInr(domesticPricePerT - landedCostPerT)}/t`}
              </StatusBadge>
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'qr' && (
        <div className="space-y-5">
          {saveToast && (
            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-bold text-[#065F46] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {saveToast}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEFT: Complete Live Farmer Produce Input Form */}
            <SectionCard
              title="Live Farmer Produce → QR Code Generator"
              subtitle="Fill crop, yield/bigha, quantity, selling price, origin, farmer details & grade — QR updates LIVE!"
              className="lg:col-span-7"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-bold">Batch ID (Auto / Custom)</label>
                  <input value={batchId} onChange={(e) => setBatchId(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-3 py-2 font-mono font-bold" />
                </div>
                <div>
                  <label className="font-bold">Crop Name *</label>
                  <input value={cropName} onChange={(e) => setCropName(e.target.value)} placeholder="Wheat / Rice / Mango / Potato" className="mt-1 w-full rounded-lg border border-[#059669] bg-white px-3 py-2 font-bold" />
                </div>
                <div>
                  <label className="font-bold">Variety / Quality Type</label>
                  <input value={variety} onChange={(e) => setVariety(e.target.value)} placeholder="e.g. HD-3086 / GI Dasheri" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
                </div>
                <div>
                  <label className="font-bold">Quality Grade *</label>
                  <select value={grade} onChange={(e) => setGrade(e.target.value)} className="mt-1 w-full rounded-lg border border-[#D97706] bg-[#FFFBEB] px-3 py-2 font-extrabold text-[#92400E]">
                    <option>A+ Export</option>
                    <option>A Premium</option>
                    <option>B Standard</option>
                    <option>C Processing</option>
                    <option>FAQ Mandi</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold">Total Field (Bigha)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    value={bigha}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      setBigha(val);
                      setQuantityQ(Number((val * yieldPerBigha).toFixed(1)));
                    }}
                    className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="font-bold">Yield / Bigha (q/Bigha)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={yieldPerBigha}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      setYieldPerBigha(val);
                      setQuantityQ(Number((bigha * val).toFixed(1)));
                    }}
                    className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="font-bold">Total Quantity (Quintal) *</label>
                  <input type="number" step="0.5" value={quantityQ} onChange={(e) => setQuantityQ(Number(e.target.value) || 0)} className="mt-1 w-full rounded-lg border border-[#059669] bg-[#ECFDF5] px-3 py-2 font-extrabold tabular-nums" />
                  <div className="text-[10px] text-[#5B6D62] mt-0.5 tabular-nums">= {totalKgBatch.toLocaleString('en-IN')} kg</div>
                </div>
                <div>
                  <label className="font-bold">Farmer Selling Price (₹ / Quintal) *</label>
                  <input type="number" step="50" value={pricePerQ} onChange={(e) => setPricePerQ(Number(e.target.value) || 0)} className="mt-1 w-full rounded-lg border border-[#D97706] bg-[#FFFBEB] px-3 py-2 font-extrabold tabular-nums" />
                  <div className="text-[10px] text-[#92400E] mt-0.5 tabular-nums">= ₹{pricePerKg}/kg · Total {formatInr(totalSellingValue)}</div>
                </div>

                <div>
                  <label className="font-bold">Farmer Full Name *</label>
                  <input value={farmerName} onChange={(e) => setFarmerName(e.target.value)} placeholder="Enter farmer name" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
                </div>
                <div>
                  <label className="font-bold">Farmer Phone / WhatsApp</label>
                  <input value={farmerPhone} onChange={(e) => setFarmerPhone(e.target.value)} placeholder="10-digit mobile number" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
                </div>

                <div>
                  <label className="font-bold">FPO / Group Name</label>
                  <input value={fpoName} onChange={(e) => setFpoName(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
                </div>
                <div>
                  <label className="font-bold">Moisture % / Harvest Date</label>
                  <div className="mt-1 flex gap-2">
                    <input type="number" step="0.1" value={moisturePct} onChange={(e) => setMoisturePct(Number(e.target.value) || 0)} className="w-20 rounded-lg border border-[#DCE4DC] px-2 py-2 font-bold tabular-nums" />
                    <input type="date" value={harvestDate} onChange={(e) => setHarvestDate(e.target.value)} className="flex-1 rounded-lg border border-[#DCE4DC] px-2 py-2 font-semibold" />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold">Origin (Village, District, State) *</label>
                    {userGps && (
                      <button
                        type="button"
                        onClick={() => {
                          setOrigin(userGps.label);
                          setOriginGps(`${userGps.lat.toFixed(5)},${userGps.lng.toFixed(5)}`);
                        }}
                        className="text-[10px] font-bold text-[#0284C7] hover:underline"
                      >
                        Use Active GPS ({userGps.lat.toFixed(3)}, {userGps.lng.toFixed(3)})
                      </button>
                    )}
                  </div>
                  <input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Village, District, State" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
                </div>

                <div>
                  <label className="font-bold">Destination Market / Country</label>
                  <input value={destination} onChange={(e) => setDestination(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
                </div>
                <div>
                  <label className="font-bold">Organic / Chemical Note</label>
                  <input value={pesticideNote} onChange={(e) => setPesticideNote(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={handleSaveQrBatch} className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] px-4 py-2.5 text-xs font-extrabold text-white shadow">
                  <Save className="h-4 w-4" /> Save Batch to SQLite Registry
                </button>
                <button
                  onClick={() => setBatchId(`ANX-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`)}
                  className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] px-3.5 py-2.5 text-xs font-bold text-[#0A2F1F]"
                >
                  New Batch ID
                </button>
              </div>
            </SectionCard>

            {/* RIGHT: LIVE SCANNABLE QR PASSPORT */}
            <SectionCard title="Live Scannable Farmer QR Passport" subtitle="Scan with any mobile camera — updates instantaneously" className="lg:col-span-5">
              <div className="flex flex-col items-center text-center space-y-3">
                <div ref={qrWrapRef} className="rounded-2xl border-2 border-[#0A2F1F] bg-white p-4 shadow-md">
                  <QRCodeSVG value={liveQrPayload} size={200} level="M" fgColor="#0D2419" />
                </div>
                <div className="font-mono text-sm font-extrabold text-[#059669]">{batchId}</div>
                <div className="w-full rounded-xl bg-[#0D2419] text-white p-4 text-left text-xs space-y-1 tabular-nums">
                  <div className="flex justify-between"><span>Crop / Grade</span><strong className="text-[#FBBF24]">{cropName} · {grade}</strong></div>
                  <div className="flex justify-between"><span>Field / Per Bigha</span><strong>{bigha} Bigha ({yieldPerBigha} q/Bigha)</strong></div>
                  <div className="flex justify-between"><span>Quantity</span><strong>{quantityQ} q ({totalKgBatch.toLocaleString('en-IN')} kg)</strong></div>
                  <div className="flex justify-between"><span>Selling Price</span><strong className="text-emerald-300">{formatInr(pricePerQ)}/q (₹{pricePerKg}/kg)</strong></div>
                  <div className="flex justify-between border-t border-white/15 pt-1 mt-1"><span>Total Value</span><strong className="text-sm text-[#FBBF24]">{formatInr(totalSellingValue)}</strong></div>
                  <div className="text-[11px] text-[#B7C9BE] pt-1">
                    <strong>Farmer:</strong> {farmerName || '—'} {farmerPhone ? `(${farmerPhone})` : ''} · {fpoName}
                  </div>
                  <div className="text-[11px] text-[#B7C9BE]"><strong>Origin:</strong> {origin} {originGps ? `(${originGps})` : ''}</div>
                </div>
                <div className="flex flex-wrap justify-center gap-2 w-full">
                  <button onClick={handleDownloadQrPng} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2.5 text-xs font-extrabold text-white">
                    <Download className="h-4 w-4" /> Download QR PNG
                  </button>
                  <button onClick={() => window.print()} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] py-2.5 text-xs font-extrabold text-[#0A2F1F]">
                    <Printer className="h-4 w-4" /> Print Passport
                  </button>
                </div>
              </div>
            </SectionCard>
          </div>

          {/* Public Verifier + Saved SQLite QR Registry */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <SectionCard title="Public SQLite QR Batch Verifier" subtitle="GET /api/traceability/{batchId}" className="lg:col-span-5">
              <div className="flex gap-2">
                <input
                  value={verifyBatchInput}
                  onChange={(e) => setVerifyBatchInput(e.target.value)}
                  placeholder="Enter Batch ID (e.g. ANX-2026-1234)"
                  className="flex-1 rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-3 py-2 text-xs font-mono font-semibold"
                />
                <button onClick={handleVerifyBatch} className="rounded-lg bg-[#0A2F1F] px-4 py-2 text-xs font-bold text-white">
                  Verify
                </button>
              </div>
              {verifyResult && (
                <div className={`mt-3 rounded-xl px-3 py-2.5 text-xs font-semibold ${verifyResult.ok ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46]' : 'bg-[#FEE2E2] text-[#991B1B]'}`}>
                  {verifyResult.text}
                </div>
              )}
            </SectionCard>

            <SectionCard title={`Saved QR Batches (${savedQrList.length})`} subtitle="Click any batch to reload into the Live QR Passport" className="lg:col-span-7">
              <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1 text-xs">
                {savedQrList.map((b) => (
                  <button
                    key={b.batch_id}
                    onClick={() => {
                      setBatchId(b.batch_id);
                      setCropName(b.crop);
                      setVariety(b.variety || '');
                      setFarmerName(b.farmer_name || '');
                      setFarmerPhone(b.farmer_phone || '');
                      setFpoName(b.fpo_name || '');
                      setOrigin(b.district || '');
                      setOriginGps(b.origin_gps || '');
                      setBigha(b.bigha || 0);
                      setYieldPerBigha(b.yield_per_bigha || 0);
                      setQuantityQ(b.quantity_q);
                      setPricePerQ(b.price_per_q || 0);
                      setGrade(b.grade || 'A');
                      setMoisturePct(b.moisture_pct || 11.4);
                      setHarvestDate(b.harvest_date || '');
                      setPesticideNote(b.pesticide_note || '');
                      setDestination(b.destination || '');
                      setVerifyBatchInput(b.batch_id);
                    }}
                    className="w-full text-left rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] hover:bg-[#ECFDF5] p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-mono font-extrabold text-[#059669]">{b.batch_id}</div>
                      <div className="font-bold text-[#0A2F1F]">{b.crop} · {b.quantity_q} q · Grade {b.grade} {b.price_per_q ? `· ${formatInr(b.price_per_q)}/q` : ''}</div>
                      <div className="text-[10px] text-[#5B6D62]">{b.farmer_name} · {b.district} → {b.destination}</div>
                    </div>
                    <StatusBadge variant="good">{b.status}</StatusBadge>
                  </button>
                ))}
              </div>
            </SectionCard>
          </div>
        </div>
      )}
    </div>
  );
};
