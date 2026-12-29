import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, QrCode, ShoppingBag, Sparkles, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../config/apiBase';
import { CameraUploadCapture } from '../components/CameraUploadCapture';
import { formatInr, PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';

const API = `${API_BASE_URL}/api/quality-grading`;

interface GradingResult {
  batchId: string;
  crop: string;
  stages: {
    stage1ObjectCount: number;
    stage1Detected: boolean;
    stage2Size: string;
    stage3ColourUniformityPct: number;
    stage3Ripeness: string;
    stage4VisibleDefectPct: number;
    stage5SuggestedGrade: string;
    stage5ConfidencePct: number;
  };
  passportHash: string;
  qrPayload: string;
  annotatedPreview: string;
  baseRatePerQ: number;
  disclaimer: string;
}

interface BuyerRow {
  rank: number;
  name: string;
  category: string;
  distanceKm: number;
  rateQ: number;
  transportInr: number;
  grossRevenueInr: number;
  netProfitInr: number;
  netPerQ: number;
  reliability: string;
}

export const CropQualityGradingPage: React.FC = () => {
  const { activeFarm, t } = useApp();
  const { user } = useAuth();
  const [crop, setCrop] = useState('Tomato');
  const [farmerName, setFarmerName] = useState(user?.name || activeFarm.name || 'Farmer');
  const [location, setLocation] = useState(activeFarm.district || 'Uttar Pradesh');
  const [quantityQ, setQuantityQ] = useState(50);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GradingResult | null>(null);
  const [buyers, setBuyers] = useState<BuyerRow[]>([]);
  const [buyerNote, setBuyerNote] = useState('');
  const [batches, setBatches] = useState<Array<{ batch_id: string; crop: string; suggested_grade: string; size_class: string; defect_pct: number; quantity_q: number; passport_hash: string; created_at: string }>>([]);

  const loadBatches = async () => {
    try {
      const d = await fetch(`${API}/batches`).then((r) => r.json());
      setBatches(d.batches || []);
    } catch {}
  };

  useEffect(() => {
    loadBatches();
  }, []);

  const matchBuyers = async (cName: string, grade: string, qty: number, baseRate = 0) => {
    try {
      const d = await fetch(`${API}/match-buyers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ crop: cName, grade, quantityQ: qty, baseRatePerQ: baseRate }),
      }).then((r) => r.json());
      setBuyers(d.buyers || []);
      setBuyerNote(d.honestNote || '');
    } catch {}
  };

  const handleCapture = async (blob: Blob) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', blob, `${crop.toLowerCase()}.jpg`);
      fd.append('crop', crop);
      fd.append('farmerName', farmerName);
      fd.append('location', location);
      fd.append('quantityQ', String(quantityQ));
      const r = await fetch(`${API}/analyze`, { method: 'POST', body: fd });
      if (r.ok) {
        const d: GradingResult = await r.json();
        setResult(d);
        await matchBuyers(d.crop, d.stages.stage5SuggestedGrade, quantityQ, d.baseRatePerQ);
        loadBatches();
      }
    } finally {
      setBusy(false);
    }
  };

  const deleteBatch = async (id: string) => {
    await fetch(`${API}/batches/${id}`, { method: 'DELETE' });
    loadBatches();
  };

  const qrImgUrl = result
    ? `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(result.qrPayload)}`
    : '';

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="PART 2 · FEATURE 6 · AI PRODUCE GRADING & BUYER INTELLIGENCE"
        title={t('AI Crop Quality Grading & Smart Buyer Matching', 'फसल क्वालिटी ग्रेडिंग व स्मार्ट खरीदार मिलान')}
        subtitle={t(
          '6-Stage OpenCV grading (Object Detection → Size → Colour/Ripeness → Defects → Grade → Digital Produce Passport QR) + Net Profit Buyer Ranking.',
          'फ़ोटो से 6-स्टेज ग्रेडिंग, डिजिटल प्रोड्यूस पासपोर्ट QR और सबसे ज़्यादा शुद्ध मुनाफ़े वाले खरीदार की तुलना।'
        )}
        actions={<StatusBadge variant="info">6-Stage Pipeline</StatusBadge>}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Camera / Upload + Batch Form */}
        <SectionCard title="1. Capture / Upload Produce Photo" subtitle="Front & back camera supported" className="lg:col-span-5 space-y-3">
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="font-bold">Crop</span>
              <select value={crop} onChange={(e) => setCrop(e.target.value)} className="w-full rounded-lg border border-[#DCE4DC] px-2.5 py-2 font-bold">
                {['Tomato', 'Potato', 'Onion', 'Mango', 'Apple', 'Banana'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold">Quantity (Quintals)</span>
              <input type="number" min="1" value={quantityQ} onChange={(e) => setQuantityQ(Math.max(1, Number(e.target.value) || 1))} className="w-full rounded-lg border border-[#DCE4DC] px-2.5 py-2 font-bold" />
            </label>
            <input value={farmerName} onChange={(e) => setFarmerName(e.target.value)} placeholder="Farmer Name" className="rounded-lg border border-[#DCE4DC] px-2.5 py-2" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="District / Location" className="rounded-lg border border-[#DCE4DC] px-2.5 py-2" />
          </div>
          <CameraUploadCapture
            title={busy ? 'Analyzing 6 Stages…' : `Scan ${crop} Photo`}
            captureLabel={`Grade ${crop} Photo`}
            onCapture={({ blob }) => handleCapture(blob)}
          />
        </SectionCard>

        {/* Right: 6-Stage Quality Report + Passport QR */}
        <SectionCard title="2. AI Quality Report & Digital Produce Passport" className="lg:col-span-7 space-y-4">
          {!result ? (
            <p className="text-xs text-[#5B6D62] py-8 text-center">Upload or capture a produce photo on the left to run all 6 quality grading stages and match top buyers.</p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                <img src={result.annotatedPreview} alt="Graded Produce" className="sm:col-span-6 w-full rounded-2xl border border-[#DCE4DC] object-cover max-h-56" />
                <div className="sm:col-span-6 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-[#0A2F1F]">Batch {result.batchId}</span>
                    <StatusBadge variant={result.stages.stage5SuggestedGrade === 'Grade A' ? 'good' : result.stages.stage5SuggestedGrade === 'Grade B' ? 'info' : 'warn'}>
                      <Award className="h-3 w-3 mr-1" /> {result.stages.stage5SuggestedGrade}
                    </StatusBadge>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <StatCard label="Objects" value={String(result.stages.stage1ObjectCount)} hint={result.stages.stage1Detected ? 'Detected' : 'Frame ROI'} tone="default" />
                    <StatCard label="Size" value={result.stages.stage2Size} hint="Approx. visual" tone="sky" />
                    <StatCard label="Colour / Ripeness" value={`${result.stages.stage3ColourUniformityPct}%`} hint={result.stages.stage3Ripeness} tone="green" />
                    <StatCard label="Visible Defects" value={`${result.stages.stage4VisibleDefectPct}%`} hint={`Conf ${result.stages.stage5ConfidencePct}%`} tone={result.stages.stage4VisibleDefectPct <= 5 ? 'green' : 'amber'} />
                  </div>
                </div>
              </div>

              {/* Digital Produce Passport QR */}
              <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 flex flex-wrap items-center gap-4 text-xs">
                <img src={qrImgUrl} alt="Produce Passport QR" className="h-24 w-24 rounded-xl border border-white bg-white p-1 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="font-extrabold text-[#065F46] inline-flex items-center gap-1.5"><QrCode className="h-4 w-4" /> Digital Produce Passport (SHA-256 Verified)</div>
                  <div className="text-[11px] text-[#047857] break-all font-mono">Hash: {result.passportHash.slice(0, 32)}…</div>
                  <div className="text-[11px] text-[#46574E]">{result.disclaimer}</div>
                </div>
              </div>
            </>
          )}
        </SectionCard>
      </div>

      {/* Smart Buyer Matching & Net Profit Comparison */}
      {buyers.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title={`3. Smart Buyer Ranking (${quantityQ} quintals)`} subtitle={buyerNote} className="lg:col-span-7">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#DCE4DC] text-[#5B6D62]">
                    <th className="py-2 pr-2">#</th><th className="pr-2">Buyer</th><th className="pr-2">Rate/q</th><th className="pr-2">Transport</th><th className="pr-2">Net Payout</th><th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {buyers.map((b) => (
                    <tr key={b.name} className={`border-b border-[#F1F5F1] ${b.rank === 1 ? 'bg-[#ECFDF5]' : ''}`}>
                      <td className="py-2 pr-2 font-black">{b.rank === 1 ? '⭐1' : b.rank}</td>
                      <td className="pr-2"><div className="font-extrabold">{b.name}</div><div className="text-[10px] text-[#5B6D62]">{b.category} · {b.distanceKm} km</div></td>
                      <td className="pr-2 tabular-nums font-bold">{formatInr(b.rateQ)}</td>
                      <td className="pr-2 tabular-nums">{formatInr(b.transportInr)}</td>
                      <td className="pr-2 tabular-nums font-extrabold text-[#065F46]">{formatInr(b.netProfitInr)}</td>
                      <td><StatusBadge variant={b.rank === 1 ? 'good' : 'info'}>{b.reliability}</StatusBadge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
          <SectionCard title="Net Profit Comparison Chart" className="lg:col-span-5">
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={buyers.map((b) => ({ name: b.category.split(' ')[0], Net: b.netProfitInr }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE5" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v: number) => formatInr(v)} />
                  <Bar dataKey="Net" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>
      )}

      {/* Saved Passports */}
      <SectionCard title={`Saved Digital Produce Passports (${batches.length})`} right={<ShoppingBag className="h-4 w-4 text-[#059669]" />}>
        {batches.length === 0 ? (
          <p className="text-xs text-[#5B6D62]">No produce grading passports saved yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {batches.map((bt) => (
              <div key={bt.batch_id} className="rounded-xl border border-[#DCE4DC] bg-[#F8FAF8] p-3 flex justify-between items-start gap-2">
                <div className="min-w-0">
                  <div className="font-extrabold text-[#0A2F1F]">{bt.batch_id} · {bt.crop}</div>
                  <div className="text-[11px] text-[#5B6D62]">{bt.suggested_grade} · {bt.size_class} · {bt.defect_pct}% defect · {bt.quantity_q} q</div>
                  <div className="text-[10px] font-mono text-[#059669] truncate">SHA: {bt.passport_hash.slice(0, 16)}…</div>
                </div>
                <button onClick={() => deleteBatch(bt.batch_id)} className="text-red-600 p-1 hover:bg-red-50 rounded cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
