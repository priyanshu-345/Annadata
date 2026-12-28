import React, { useEffect, useState } from 'react';
import {
  Bug,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  Leaf,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sprout,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { formatInr, PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';
import { API_BASE_URL } from '../config/apiBase';

interface Portal {
  name: string;
  url: string;
  type: string;
  covers: string;
}

interface SeedVariety {
  id: string;
  crop: string;
  name: string;
  developer: string;
  season: string;
  sowingWindow: string;
  soilFit: string[];
  waterNeed: string;
  durationDays: number;
  avgYieldQPerAcre: number;
  potentialYieldQPerAcre: number;
  seedRateKgPerAcre: number;
  pricePerKgInr: number;
  fpoPricePerKgInr: number;
  diseaseTrait: string;
  minGerminationPct: number;
  minPurityPct: number;
  maxMoisturePct: number;
  tagClass: string;
  seedTreatment: string;
  onlineUrl: string;
  matchScore?: number;
}

interface TagStd {
  class: string;
  tagColor: string;
  hex: string;
  size: string;
  desc: string;
}

interface ChemFert {
  id: string;
  name: string;
  grade: string;
  bagKg: number;
  mrpInr: number;
  scheme: string;
  note: string;
  url: string;
}

interface OrgFert {
  id: string;
  name: string;
  npk: string;
  dosePerAcre: string;
  costPerAcreInr: number;
  benefit: string;
  timing: string;
  url: string;
}

interface PesticideItem {
  crop: string;
  target: string;
  active: string;
  dosePerAcre: string;
  phiDays: number;
  group: string;
  organicIpm: string;
  safety: string;
  estCostAcre: number;
  source: string;
}

interface WeedicideItem {
  crop: string;
  type: string;
  weeds: string;
  active: string;
  timing: string;
  dosePerAcre: string;
  waterL: number;
  ecoAlt: string;
  safety: string;
  estCostAcre: number;
}

interface DosageResult {
  crop: string;
  strategy: string;
  areaAcres: number;
  areaHa: number;
  targetKgPerHa: { N: number; P: number; K: number };
  items: Array<{ name: string; qty: string; bags: string; costInr: number }>;
  totalFertCostInr: number;
  schedule: Array<{ stage: string; dayOffset: number; timing: string; application: string }>;
}

interface SavedPlan {
  id: string;
  crop: string;
  variety: string;
  areaAcres: number;
  strategy: string;
  totalCostInr: number;
  costPerAcre: number;
  createdAt: string;
}

export const SeedFertilizerPage: React.FC = () => {
  const { activeFarm, addLedgerEntry } = useApp();
  const { isAuthenticated } = useAuth();

  const [tab, setTab] = useState<'seeds' | 'fert_ai' | 'dosage' | 'protection' | 'cost'>('seeds');
  const [portals, setPortals] = useState<Portal[]>([]);
  const [varieties, setVarieties] = useState<SeedVariety[]>([]);
  const [tagStds, setTagStds] = useState<TagStd[]>([]);
  const [chemFerts, setChemFerts] = useState<ChemFert[]>([]);
  const [orgFerts, setOrgFerts] = useState<OrgFert[]>([]);
  const [pesticides, setPesticides] = useState<PesticideItem[]>([]);
  const [weedicides, setWeedicides] = useState<WeedicideItem[]>([]);
  const [priceNote, setPriceNote] = useState('');
  const [apiOnline, setApiOnline] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Feature 33: Seed Recommendation
  const [recCrop, setRecCrop] = useState('Wheat');
  const [recSeason, setRecSeason] = useState('Rabi');
  const [recSoil, setRecSoil] = useState<string>(activeFarm.soil.texture || 'Loamy');
  const [recWater, setRecWater] = useState('Medium');
  const [recommendedSeeds, setRecommendedSeeds] = useState<SeedVariety[]>([]);

  // Feature 34: IMSCS Seed Quality Checker
  const [qcCrop, setQcCrop] = useState('Wheat');
  const [qcGerm, setQcGerm] = useState(88);
  const [qcPurity, setQcPurity] = useState(98.5);
  const [qcMoist, setQcMoist] = useState(11.2);
  const [qcResult, setQcResult] = useState<{ passed: boolean; grade: string; issues: string[]; standards: { minGerminationPct: number; minPurityPct: number; maxMoisturePct: number } } | null>(null);

  // Feature 35: Variety Comparison selector
  const [cmpCropFilter, setCmpCropFilter] = useState('All');

  // Feature 36: Real ML Fertilizer Recommendation (/predict/fertilizer)
  const [mlTemp, setMlTemp] = useState(26);
  const [mlHumidity, setMlHumidity] = useState(55);
  const [mlMoisture, setMlMoisture] = useState(activeFarm.soil.moisture || 38);
  const [mlN, setMlN] = useState(32);
  const [mlP, setMlP] = useState(18);
  const [mlK, setMlK] = useState(12);
  const [mlSoilType, setMlSoilType] = useState('Loamy');
  const [mlCropType, setMlCropType] = useState('Wheat');
  const [mlFertOut, setMlFertOut] = useState<{ recommended: string; predictions: Array<{ label: string; confidence: number }> } | null>(null);
  const [mlLoading, setMlLoading] = useState(false);

  // Features 39 & 40: Exact NPK Dosage Calculator + Schedule
  const [calcCrop, setCalcCrop] = useState('Wheat');
  const [areaValue, setAreaValue] = useState(activeFarm.areaAcres || 2.4);
  const [areaUnit, setAreaUnit] = useState<'acre' | 'bigha_up' | 'hectare'>('acre');
  const [nStatus, setNStatus] = useState<'Low' | 'Medium' | 'High'>('Low');
  const [pStatus, setPStatus] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [kStatus, setKStatus] = useState<'Low' | 'Medium' | 'High'>('High');
  const [pSource, setPSource] = useState<'DAP' | 'SSP'>('DAP');
  const [strategy, setStrategy] = useState<'balanced' | 'organic'>('balanced');
  const [includeFym, setIncludeFym] = useState(true);
  const [useNanoUrea, setUseNanoUrea] = useState(false);
  const [sowingDate, setSowingDate] = useState(new Date().toISOString().slice(0, 10));
  const [dosageRes, setDosageRes] = useState<DosageResult | null>(null);

  // Features 41 & 42: Crop Filter
  const [protCrop, setProtCrop] = useState('All');

  // Feature 43: Input Cost Calculator & Saved Plans
  const [useFpoPricing, setUseFpoPricing] = useState(true);
  const [expectedPriceQ, setExpectedPriceQ] = useState(2425);
  const [labourCostAcre, setLabourCostAcre] = useState(950);
  const [selectedVarietyId, setSelectedVarietyId] = useState('sd-hd3086');
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>([]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  // Load verified online catalog on mount
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/module-d/catalog`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setApiOnline(true);
        setPortals(d.sources || []);
        setVarieties(d.seedVarieties || []);
        setTagStds(d.seedTagStandards || []);
        setChemFerts(d.chemicalFertilizers || []);
        setOrgFerts(d.organicFertilizers || []);
        setPesticides(d.pesticides || []);
        setWeedicides(d.weedicides || []);
        setPriceNote(d.priceVerifiedNote || '');
      })
      .catch(() => setApiOnline(false));
  }, []);

  // Load saved plans if authenticated
  const refreshPlans = () => {
    if (!isAuthenticated) return;
    apiRequest<{ plans: SavedPlan[] }>('/module-d/plans')
      .then((r) => setSavedPlans(r.plans || []))
      .catch(() => {});
  };

  useEffect(() => {
    refreshPlans();
  }, [isAuthenticated]);

  // Run seed recommendation when filters change
  const runSeedRecommend = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/module-d/seeds/recommend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ crop: recCrop, season: recSeason, soilTexture: recSoil, waterLevel: recWater }),
      });
      if (res.ok) {
        const d = await res.json();
        setRecommendedSeeds(d.recommendations || []);
      }
    } catch {}
  };

  useEffect(() => {
    if (apiOnline) runSeedRecommend();
  }, [apiOnline, recCrop, recSeason, recSoil, recWater]);

  // Run IMSCS seed quality check
  const runQualityCheck = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/module-d/seeds/check-quality`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ crop: qcCrop, germinationPct: qcGerm, purityPct: qcPurity, moisturePct: qcMoist }),
      });
      if (res.ok) setQcResult(await res.json());
    } catch {}
  };

  // Run real ML fertilizer recommendation (/predict/fertilizer)
  const runMlFertilizer = async (e: React.FormEvent) => {
    e.preventDefault();
    setMlLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/predict/fertilizer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          temperature: mlTemp,
          humidity: mlHumidity,
          moisture: mlMoisture,
          nitrogen: mlN,
          potassium: mlK,
          phosphorous: mlP,
          soil_type: mlSoilType,
          crop_type: mlCropType,
        }),
      });
      if (res.ok) {
        setMlFertOut(await res.json());
      } else {
        showToast('ML fertilizer API returned an error — verify FastAPI on port 8010.');
      }
    } catch {
      showToast('Could not reach http://localhost:8010/predict/fertilizer.');
    } finally {
      setMlLoading(false);
    }
  };

  // Run exact stoichiometric NPK dosage calculation
  const runDosageCalc = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/module-d/fertilizer/calculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          crop: calcCrop,
          areaValue,
          areaUnit,
          nStatus,
          pStatus,
          kStatus,
          pSource,
          strategy,
          includeFymCredit: includeFym,
          useNanoUreaSplit: useNanoUrea,
        }),
      });
      if (res.ok) setDosageRes(await res.json());
    } catch {}
  };

  useEffect(() => {
    if (apiOnline) runDosageCalc();
  }, [apiOnline, calcCrop, areaValue, areaUnit, nStatus, pStatus, kStatus, pSource, strategy, includeFym, useNanoUrea]);

  const pushScheduleToCalendar = async () => {
    if (!dosageRes) return;
    if (!isAuthenticated) {
      showToast('Sign in from Farmer Login (top bar) to push fertilizer schedule into your SQLite Farm Task Calendar.');
      return;
    }
    try {
      const r = await apiRequest<{ createdTasks: number }>('/module-d/schedule/push-tasks', {
        method: 'POST',
        body: JSON.stringify({ crop: dosageRes.crop, sowingDate, items: dosageRes.schedule }),
      });
      showToast(`Pushed ${r.createdTasks} stage reminders directly into your Farm Operations Calendar!`);
    } catch {
      showToast('Could not push schedule tasks — check auth session.');
    }
  };

  // Feature 43 computed full budget
  const selectedVariety = varieties.find((v) => v.id === selectedVarietyId) || varieties[0];
  const areaAcresComputed = dosageRes?.areaAcres || (areaUnit === 'bigha_up' ? areaValue / 1.6 : areaUnit === 'hectare' ? areaValue * 2.47105 : areaValue);
  const seedCostTotal = selectedVariety
    ? Math.round(selectedVariety.seedRateKgPerAcre * (useFpoPricing ? selectedVariety.fpoPricePerKgInr : selectedVariety.pricePerKgInr) * areaAcresComputed)
    : Math.round(areaAcresComputed * 1600);
  const fertCostTotal = dosageRes?.totalFertCostInr ?? Math.round(areaAcresComputed * 2600);
  const weedCostAcre = weedicides.find((w) => w.crop === calcCrop)?.estCostAcre ?? 520;
  const pestCostAcre = pesticides.find((p) => p.crop === calcCrop)?.estCostAcre ?? 420;
  const weedCostTotal = Math.round(weedCostAcre * areaAcresComputed);
  const pestCostTotal = Math.round(pestCostAcre * areaAcresComputed);
  const labourCostTotal = Math.round(labourCostAcre * areaAcresComputed);
  const grandTotalBudget = seedCostTotal + fertCostTotal + weedCostTotal + pestCostTotal + labourCostTotal;
  const costPerAcre = grandTotalBudget / Math.max(0.1, areaAcresComputed);
  const estYieldTotalQ = (selectedVariety?.avgYieldQPerAcre || 20) * areaAcresComputed;
  const costPerQuintal = grandTotalBudget / Math.max(0.1, estYieldTotalQ);
  const estGrossRevenue = estYieldTotalQ * expectedPriceQ;
  const estNetMargin = estGrossRevenue - grandTotalBudget;

  const savePlanAndLog = async () => {
    const labelVariety = selectedVariety?.name || `${calcCrop} Certified`;
    addLedgerEntry({
      date: new Date().toISOString().slice(0, 10),
      type: 'expense',
      category: 'Fertilizer',
      amountInr: grandTotalBudget,
      plotId: activeFarm.id,
      note: `Module D Plan: ${calcCrop} (${labelVariety}) · ${areaAcresComputed.toFixed(2)} ac`,
    });
    if (isAuthenticated) {
      try {
        await apiRequest('/module-d/plans', {
          method: 'POST',
          body: JSON.stringify({
            crop: calcCrop,
            variety: labelVariety,
            areaAcres: Number(areaAcresComputed.toFixed(2)),
            strategy,
            totalCostInr: grandTotalBudget,
            breakdown: { seedCostTotal, fertCostTotal, weedCostTotal, pestCostTotal, labourCostTotal },
          }),
        });
        refreshPlans();
        showToast(`Plan saved to SQLite (annadata.db) & ${formatInr(grandTotalBudget)} logged to your Farm Ledger!`);
        return;
      } catch {}
    }
    showToast(`Budget ${formatInr(grandTotalBudget)} logged locally (sign in to persist plan in SQLite).`);
  };

  const deletePlan = async (id: string) => {
    try {
      await apiRequest(`/module-d/plans/${id}`, { method: 'DELETE' });
      refreshPlans();
    } catch {}
  };

  const filteredCmpVarieties = cmpCropFilter === 'All' ? varieties : varieties.filter((v) => v.crop === cmpCropFilter);
  const filteredPests = protCrop === 'All' ? pesticides : pesticides.filter((p) => p.crop === protCrop);
  const filteredWeeds = protCrop === 'All' ? weedicides : weedicides.filter((w) => w.crop === protCrop);

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module D · Features 33–43 · Verified ICAR, GoI NBS & CIBRC Data"
        title="Seed & Fertilizer Management Hub (Complete)"
        subtitle="ICAR certified seed recommendation, IMSCS quality checker, real ML fertilizer prediction, GoI subsidized MRP rates (Urea ₹266.50, DAP ₹1,350, Nano Urea ₹225), NPK bag calculator, DAS schedule, CIBRC pesticides/weedicides & input budget planner."
        actions={
          <StatusBadge variant={apiOnline ? 'good' : 'warn'}>
            {apiOnline ? 'Live Backend + Verified Data' : 'API Offline (port 8010)'}
          </StatusBadge>
        }
      />

      <SolvedProblemsStrip
        problemNumbers={[11, 12, 13, 14, 15, 16, 17, 18, 19, 20]}
        title="All 11 Features of Module D (#33–#43) · Category B Input Cost, Seed Quality & Balanced Nutrition"
      />

      {toast && (
        <div className="rounded-xl bg-[#E4F2E8] border border-[#C6E6CE] px-4 py-3 text-xs font-bold text-[#14532D] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="ICAR Seed Varieties" value={String(varieties.length || 9)} hint="IARI · IIWBR · CPRI · CCSHAU" icon={<Sprout className="h-4 w-4" />} tone="green" />
        <StatCard label="Urea Statutory MRP" value="₹266.50" hint="45 kg bag · PoS Aadhaar" tone="amber" />
        <StatCard label="DAP Subsidized MRP" value="₹1,350" hint="50 kg bag · GoI NBS" tone="sky" />
        <StatCard label="CIBRC Ref Entries" value={String((pesticides.length + weedicides.length) || 16)} hint="Verified dosage & PHI" tone="green" />
      </div>

      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 border border-[#DCE4DC] shadow-sm">
        {[
          { id: 'seeds', label: '33–35 · Seeds & Quality', icon: Sprout },
          { id: 'fert_ai', label: '36–38 · ML, Organic & Chemical', icon: FlaskConical },
          { id: 'dosage', label: '39–40 · NPK Dosage & Schedule', icon: CalendarDays },
          { id: 'protection', label: '41–42 · Pesticide & Weedicide', icon: Bug },
          { id: 'cost', label: '43 · Input Cost & Saved Plans', icon: Calculator },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                tab === item.id ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: FEATURES 33, 34, 35 */}
      {tab === 'seeds' && (
        <div className="space-y-5">
          {/* 33. Seed Recommendation */}
          <SectionCard
            title="33. AI Seed Recommendation (ICAR Notified Varieties)"
            subtitle="Match crop, season, soil texture & irrigation availability"
            right={<Sparkles className="h-5 w-5 text-[#D97706]" />}
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 text-xs">
              <div>
                <label className="font-bold block mb-1">Crop</label>
                <select value={recCrop} onChange={(e) => setRecCrop(e.target.value)} className="w-full rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-2 font-semibold">
                  {['Wheat', 'Paddy', 'Potato', 'Mustard', 'Chickpea', 'Maize'].map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold block mb-1">Season</label>
                <select value={recSeason} onChange={(e) => setRecSeason(e.target.value)} className="w-full rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-2 font-semibold">
                  {['Rabi', 'Kharif', 'Zaid'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold block mb-1">Soil Texture</label>
                <select value={recSoil} onChange={(e) => setRecSoil(e.target.value)} className="w-full rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-2 font-semibold">
                  {['Loamy', 'Sandy Loam', 'Clayey', 'Alluvial', 'Black'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold block mb-1">Water Level</label>
                <select value={recWater} onChange={(e) => setRecWater(e.target.value)} className="w-full rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-2 font-semibold">
                  {['Very Low', 'Low', 'Medium', 'High'].map((w) => <option key={w}>{w}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {recommendedSeeds.slice(0, 3).map((v) => (
                <div key={v.id} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge variant="good">{v.matchScore}% Match</StatusBadge>
                    <span className="text-[10px] font-bold text-[#059669]">{v.season}</span>
                  </div>
                  <div className="font-extrabold text-sm text-[#0A2F1F]">{v.name}</div>
                  <div className="text-[11px] text-[#5B6D62]">{v.developer} · {v.sowingWindow}</div>
                  <div className="text-[11px]"><strong>Avg Yield:</strong> {v.avgYieldQPerAcre} q/ac (potential {v.potentialYieldQPerAcre})</div>
                  <div className="text-[11px]"><strong>Treatment:</strong> {v.seedTreatment}</div>
                  <div className="pt-2 flex items-center justify-between">
                    <span className="font-extrabold text-[#14532D] tabular-nums">₹{v.fpoPricePerKgInr}/kg FPO</span>
                    <a href={v.onlineUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0369A1] hover:underline">
                      Official Portal <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          {/* 34. Seed Quality Information (IMSCS + Interactive Checker) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <SectionCard title="34. IMSCS Seed Certification Tag Colors" subtitle="Indian Minimum Seed Certification Standards (Seeds Act 1966)" right={<ShieldCheck className="h-5 w-5 text-[#059669]" />} className="lg:col-span-6">
              <div className="space-y-2.5 text-xs">
                {tagStds.map((tg) => (
                  <div key={tg.class} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3 flex items-start gap-3">
                    <span className="h-6 w-6 rounded-md border border-black/15 shrink-0 mt-0.5" style={{ backgroundColor: tg.hex }} />
                    <div>
                      <div className="font-extrabold text-[#0A2F1F]">{tg.class} — <span className="text-[#46574E] font-semibold">{tg.tagColor} Tag ({tg.size})</span></div>
                      <div className="text-[#46574E] mt-0.5">{tg.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Seed Lot Quality Pass/Fail Checker" subtitle="Verify bag label against official IMSCS limits" className="lg:col-span-6">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-bold">Crop</label>
                  <select value={qcCrop} onChange={(e) => setQcCrop(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-semibold">
                    {['Wheat', 'Paddy', 'Mustard', 'Chickpea', 'Maize'].map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold">Germination (%)</label>
                  <input type="number" value={qcGerm} onChange={(e) => setQcGerm(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold tabular-nums" />
                </div>
                <div>
                  <label className="font-bold">Physical Purity (%)</label>
                  <input type="number" step="0.1" value={qcPurity} onChange={(e) => setQcPurity(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold tabular-nums" />
                </div>
                <div>
                  <label className="font-bold">Moisture (%)</label>
                  <input type="number" step="0.1" value={qcMoist} onChange={(e) => setQcMoist(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold tabular-nums" />
                </div>
              </div>
              <button onClick={runQualityCheck} className="mt-3 w-full rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2.5 text-xs font-bold text-white">
                Check Against IMSCS Standards
              </button>
              {qcResult && (
                <div className={`mt-3 rounded-xl border p-3 text-xs ${qcResult.passed ? 'bg-[#E4F2E8] border-[#C6E6CE] text-[#14532D]' : 'bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]'}`}>
                  <div className="font-extrabold flex items-center gap-1.5">
                    {qcResult.passed ? <CheckCircle2 className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
                    {qcResult.grade}
                  </div>
                  <div className="text-[11px] mt-1">
                    Min Germ {qcResult.standards.minGerminationPct}% · Min Purity {qcResult.standards.minPurityPct}% · Max Moisture {qcResult.standards.maxMoisturePct}%
                  </div>
                  {qcResult.issues.map((iss) => <div key={iss} className="mt-1 font-semibold">• {iss}</div>)}
                </div>
              )}
            </SectionCard>
          </div>

          {/* 35. Seed Variety Comparison Matrix */}
          <SectionCard
            title="35. Seed Variety Side-by-Side Comparison Matrix"
            subtitle="Verified duration, yield potential, disease tolerance, seed rate, IMSCS germination & retail vs FPO price"
            right={
              <select value={cmpCropFilter} onChange={(e) => setCmpCropFilter(e.target.value)} className="rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-1.5 text-xs font-bold">
                {['All', 'Wheat', 'Paddy', 'Potato', 'Mustard', 'Chickpea', 'Maize'].map((c) => <option key={c}>{c}</option>)}
              </select>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#ECF1EC] text-[#3F5146]">
                  <tr>
                    <th className="p-2.5 text-left">Crop</th>
                    <th className="p-2.5 text-left">Variety & Origin</th>
                    <th className="p-2.5 text-left">Duration</th>
                    <th className="p-2.5 text-right">Avg / Pot. Yield</th>
                    <th className="p-2.5 text-left">Water Need</th>
                    <th className="p-2.5 text-left">Disease / Trait</th>
                    <th className="p-2.5 text-right">Seed Rate</th>
                    <th className="p-2.5 text-right">IMSCS Germ</th>
                    <th className="p-2.5 text-right">Retail / FPO</th>
                    <th className="p-2.5 text-center">Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECF1EC] tabular-nums">
                  {filteredCmpVarieties.map((v) => (
                    <tr key={v.id} className="hover:bg-[#F4F7F4]">
                      <td className="p-2.5 font-bold">{v.crop}</td>
                      <td className="p-2.5">
                        <div className="font-bold text-[#0A2F1F]">{v.name}</div>
                        <div className="text-[10px] text-[#5B6D62]">{v.developer}</div>
                      </td>
                      <td className="p-2.5">{v.durationDays} d</td>
                      <td className="p-2.5 text-right font-bold text-[#059669]">{v.avgYieldQPerAcre} / {v.potentialYieldQPerAcre} q/ac</td>
                      <td className="p-2.5 text-[11px]">{v.waterNeed}</td>
                      <td className="p-2.5"><StatusBadge variant="good">{v.diseaseTrait}</StatusBadge></td>
                      <td className="p-2.5 text-right">{v.seedRateKgPerAcre} kg/ac</td>
                      <td className="p-2.5 text-right">≥{v.minGerminationPct}%</td>
                      <td className="p-2.5 text-right font-bold">₹{v.pricePerKgInr} / <span className="text-[#059669]">₹{v.fpoPricePerKgInr}</span></td>
                      <td className="p-2.5 text-center">
                        <a href={v.onlineUrl} target="_blank" rel="noreferrer" className="text-[#0369A1] hover:underline font-bold">↗</a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* TAB 2: FEATURES 36, 37, 38 */}
      {tab === 'fert_ai' && (
        <div className="space-y-5">
          {/* 36. Real ML Fertilizer Recommender */}
          <SectionCard
            title="36. ML Fertilizer Recommendation (Trained fertilizer_model.pkl)"
            subtitle="Live inference from POST /predict/fertilizer (RandomForest on fertilizer.csv · 99 rows, 7 classes — prototype benchmark, pair with Soil Health Card)"
            right={<FlaskConical className="h-5 w-5 text-[#059669]" />}
          >
            <form onSubmit={runMlFertilizer} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs items-end">
              <div><label className="font-bold">Temp °C</label><input type="number" value={mlTemp} onChange={(e) => setMlTemp(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold" /></div>
              <div><label className="font-bold">Humidity %</label><input type="number" value={mlHumidity} onChange={(e) => setMlHumidity(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold" /></div>
              <div><label className="font-bold">Moisture %</label><input type="number" value={mlMoisture} onChange={(e) => setMlMoisture(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold" /></div>
              <div><label className="font-bold">N</label><input type="number" value={mlN} onChange={(e) => setMlN(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold" /></div>
              <div><label className="font-bold">P</label><input type="number" value={mlP} onChange={(e) => setMlP(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold" /></div>
              <div><label className="font-bold">K</label><input type="number" value={mlK} onChange={(e) => setMlK(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold" /></div>
              <div>
                <label className="font-bold">Soil</label>
                <select value={mlSoilType} onChange={(e) => setMlSoilType(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2 py-1.5 font-semibold">
                  {['Loamy', 'Sandy', 'Clayey', 'Black', 'Red'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold">Crop</label>
                <select value={mlCropType} onChange={(e) => setMlCropType(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2 py-1.5 font-semibold">
                  {['Wheat', 'Paddy', 'Maize', 'Barley', 'Cotton', 'Sugarcane', 'Millets', 'Oil seeds', 'Pulses', 'Tobacco', 'Ground Nuts'].map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <button type="submit" disabled={mlLoading} className="col-span-2 sm:col-span-4 lg:col-span-8 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2.5 text-white font-bold">
                {mlLoading ? 'Running RandomForest Model...' : 'Predict Best Fertilizer (Real ML)'}
              </button>
            </form>

            {mlFertOut && (
              <div className="mt-4 rounded-xl bg-[#E4F2E8] border border-[#C6E6CE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="text-[11px] uppercase font-bold text-[#1E6B3E]">Top ML Recommendation</div>
                  <div className="text-xl font-extrabold text-[#14532D] mt-0.5">{mlFertOut.recommended}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {mlFertOut.predictions.map((p) => (
                    <span key={p.label} className="rounded-lg bg-white border border-[#C6E6CE] px-3 py-1.5 font-bold text-[#14532D] tabular-nums">
                      {p.label}: {(p.confidence * 100).toFixed(1)}%
                    </span>
                  ))}
                </div>
              </div>
            )}
          </SectionCard>

          {/* 37. Organic Fertilizer Suggestions & 38. Chemical Fertilizer Guidance */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <SectionCard title="37. Organic & Bio-Fertilizer Suggestions" subtitle="Build soil organic carbon & reduce Urea/DAP dependency" right={<Leaf className="h-5 w-5 text-[#059669]" />} className="lg:col-span-5">
              <div className="space-y-2.5 text-xs">
                {orgFerts.map((o) => (
                  <div key={o.id} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-extrabold text-[#0A2F1F]">{o.name}</div>
                      <StatusBadge variant="good">{o.npk}</StatusBadge>
                    </div>
                    <div className="text-[#46574E] mt-1">{o.benefit}</div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5B6D62]">
                      <span><strong>Dose:</strong> {o.dosePerAcre} · {o.timing}</span>
                      <a href={o.url} target="_blank" rel="noreferrer" className="font-bold text-[#0369A1] hover:underline">~{formatInr(o.costPerAcreInr)}/ac ↗</a>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="38. Chemical & Nano Fertilizers (Verified GoI MRP)" subtitle={priceNote} className="lg:col-span-7">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#ECF1EC] text-[#3F5146]">
                    <tr>
                      <th className="p-2.5 text-left">Fertilizer & Grade</th>
                      <th className="p-2.5 text-right">Pack</th>
                      <th className="p-2.5 text-right">MRP (₹)</th>
                      <th className="p-2.5 text-left">Subsidy / Guidance</th>
                      <th className="p-2.5 text-center">Buy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECF1EC] tabular-nums">
                    {chemFerts.map((f) => (
                      <tr key={f.id} className="hover:bg-[#F4F7F4]">
                        <td className="p-2.5">
                          <div className="font-bold text-[#0A2F1F]">{f.name}</div>
                          <div className="text-[10px] font-mono text-[#059669]">{f.grade}</div>
                        </td>
                        <td className="p-2.5 text-right">{f.bagKg} kg</td>
                        <td className="p-2.5 text-right font-extrabold text-[#14532D]">₹{f.mrpInr.toFixed(f.mrpInr % 1 === 0 ? 0 : 2)}</td>
                        <td className="p-2.5 text-[11px] text-[#46574E]">
                          <div className="font-bold text-[#0A2F1F]">{f.scheme}</div>
                          <div>{f.note}</div>
                        </td>
                        <td className="p-2.5 text-center">
                          <a href={f.url} target="_blank" rel="noreferrer" className="text-[#0369A1] font-bold hover:underline">↗</a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>
        </div>
      )}

      {/* TAB 3: FEATURES 39 & 40 */}
      {tab === 'dosage' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="39. Exact NPK Bag Dosage Calculator" subtitle="Converts soil-test N-P-K requirement into exact kg & bags of DAP/SSP, Urea, MOP, Zinc & Nano Urea" className="lg:col-span-5">
            <div className="space-y-3 text-xs">
              <div className="flex gap-2">
                <button onClick={() => setStrategy('balanced')} className={`flex-1 rounded-xl py-2 font-bold border ${strategy === 'balanced' ? 'bg-[#0A2F1F] text-white border-[#0A2F1F]' : 'bg-white border-[#DCE4DC]'}`}>Balanced (INM)</button>
                <button onClick={() => setStrategy('organic')} className={`flex-1 rounded-xl py-2 font-bold border ${strategy === 'organic' ? 'bg-[#059669] text-white border-[#059669]' : 'bg-white border-[#DCE4DC]'}`}>100% Organic</button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold">Crop</label>
                  <select value={calcCrop} onChange={(e) => setCalcCrop(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-semibold">
                    {['Wheat', 'Paddy', 'Potato', 'Mustard', 'Chickpea', 'Maize'].map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold">Area ({areaUnit})</label>
                  <div className="mt-1 flex gap-1">
                    <input type="number" step="0.1" min="0.1" value={areaValue} onChange={(e) => setAreaValue(Number(e.target.value) || 0.5)} className="w-20 rounded-lg border border-[#DCE4DC] px-2 py-2 font-bold tabular-nums" />
                    <select value={areaUnit} onChange={(e) => setAreaUnit(e.target.value as typeof areaUnit)} className="flex-1 rounded-lg border border-[#DCE4DC] bg-white px-1.5 py-2 font-semibold">
                      <option value="acre">Acre</option>
                      <option value="bigha_up">Bigha (UP)</option>
                      <option value="hectare">Hectare</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div><label className="font-bold">Soil N</label><select value={nStatus} onChange={(e) => setNStatus(e.target.value as typeof nStatus)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2 py-1.5"><option>Low</option><option>Medium</option><option>High</option></select></div>
                <div><label className="font-bold">Soil P</label><select value={pStatus} onChange={(e) => setPStatus(e.target.value as typeof pStatus)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2 py-1.5"><option>Low</option><option>Medium</option><option>High</option></select></div>
                <div><label className="font-bold">Soil K</label><select value={kStatus} onChange={(e) => setKStatus(e.target.value as typeof kStatus)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2 py-1.5"><option>Low</option><option>Medium</option><option>High</option></select></div>
              </div>
              {strategy === 'balanced' && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold">P Source:</span>
                    <button onClick={() => setPSource('DAP')} className={`rounded-lg px-2.5 py-1 font-bold border ${pSource === 'DAP' ? 'bg-[#0A2F1F] text-white' : 'bg-white border-[#DCE4DC]'}`}>DAP (18-46-0)</button>
                    <button onClick={() => setPSource('SSP')} className={`rounded-lg px-2.5 py-1 font-bold border ${pSource === 'SSP' ? 'bg-[#0A2F1F] text-white' : 'bg-white border-[#DCE4DC]'}`}>SSP (+Sulphur)</button>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={includeFym} onChange={(e) => setIncludeFym(e.target.checked)} className="accent-[#059669]" />
                    <span>Subtract FYM organic credit (-12N -6P -12K kg/ha)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={useNanoUrea} onChange={(e) => setUseNanoUrea(e.target.checked)} className="accent-[#059669]" />
                    <span>Include IFFCO Nano Urea split foliar spray (₹225/500 ml)</span>
                  </label>
                </div>
              )}

              {dosageRes && (
                <div className="rounded-xl bg-[#0D2419] text-white p-4 space-y-2 tabular-nums">
                  <div className="flex justify-between text-[11px] text-[#94C9A9]">
                    <span>{dosageRes.areaAcres} ac ({dosageRes.areaHa} ha)</span>
                    <span>Target: {dosageRes.targetKgPerHa.N}-{dosageRes.targetKgPerHa.P}-{dosageRes.targetKgPerHa.K} kg/ha</span>
                  </div>
                  {dosageRes.items.map((it) => (
                    <div key={it.name} className="flex justify-between text-xs border-b border-white/10 pb-1">
                      <div>
                        <div className="font-bold">{it.name}</div>
                        <div className="text-[10px] text-[#B7C9BE]">{it.qty} · {it.bags}</div>
                      </div>
                      <strong className="text-emerald-300">{formatInr(it.costInr)}</strong>
                    </div>
                  ))}
                  <div className="flex justify-between pt-1 text-sm font-extrabold text-[#FBBF24]">
                    <span>Total Subsidized Cost</span><span>{formatInr(dosageRes.totalFertCostInr)}</span>
                  </div>
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard
            title="40. Stage-Wise Fertilizer Application Schedule"
            subtitle="Push directly to your Module K SQLite Farm Operations Calendar"
            right={<CalendarDays className="h-5 w-5 text-[#F59E0B]" />}
            className="lg:col-span-7"
          >
            <div className="flex flex-wrap items-center gap-3 mb-4 text-xs">
              <div>
                <label className="font-bold mr-2">Planned Sowing Date:</label>
                <input type="date" value={sowingDate} onChange={(e) => setSowingDate(e.target.value)} className="rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 font-semibold" />
              </div>
              <button onClick={pushScheduleToCalendar} className="rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white px-4 py-2 font-bold">
                + Push All Stages to Farm Calendar
              </button>
            </div>
            <div className="space-y-3 text-xs">
              {dosageRes?.schedule.map((s) => (
                <div key={s.stage} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-extrabold text-[#0A2F1F]">{s.stage}</div>
                    <div className="text-[#46574E] mt-0.5">{s.application}</div>
                  </div>
                  <StatusBadge variant="info">{s.timing}</StatusBadge>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {/* TAB 4: FEATURES 41 & 42 */}
      {tab === 'protection' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {['All', 'Wheat', 'Paddy', 'Potato', 'Mustard', 'Tomato', 'Chickpea'].map((c) => (
              <button
                key={c}
                onClick={() => setProtCrop(c)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold border ${protCrop === c ? 'bg-[#0A2F1F] text-white border-[#0A2F1F]' : 'bg-white text-[#46574E] border-[#DCE4DC]'}`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <SectionCard title="41. CIBRC-Approved Pesticides & Fungicides" subtitle="Exact dosage/acre, Pre-Harvest Interval (PHI), FRAC/IRAC group & Bio-IPM alternative">
              <div className="space-y-3 text-xs">
                {filteredPests.map((p, idx) => (
                  <div key={`${p.crop}-${idx}`} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3.5 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-extrabold text-[#0A2F1F]">{p.crop} — {p.target}</span>
                      <StatusBadge variant="warn">PHI {p.phiDays}d</StatusBadge>
                    </div>
                    <div><strong>Active ({p.source}):</strong> {p.active} <span className="text-[#5B6D62]">[{p.group}]</span></div>
                    <div><strong>Dosage:</strong> {p.dosePerAcre} · Est. {formatInr(p.estCostAcre)}/ac</div>
                    <div className="text-[#059669]"><strong>Organic / IPM First:</strong> {p.organicIpm}</div>
                    <div className="text-[#B45309]"><strong>Safety:</strong> {p.safety}</div>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="42. CIBRC-Approved Weedicides (Pre & Post-Emergence)" subtitle="Strict DAS/DAT timing window, water volume & drift safety">
              <div className="space-y-3 text-xs">
                {filteredWeeds.map((w, idx) => (
                  <div key={`${w.crop}-${idx}`} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3.5 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-extrabold text-[#0A2F1F]">{w.crop} — {w.type}</span>
                      <StatusBadge variant="info">{w.timing}</StatusBadge>
                    </div>
                    <div><strong>Weeds:</strong> {w.weeds}</div>
                    <div><strong>Active:</strong> {w.active}</div>
                    <div><strong>Dosage:</strong> {w.dosePerAcre} in {w.waterL} L water/ac · Est. {formatInr(w.estCostAcre)}/ac</div>
                    <div className="text-[#059669]"><strong>Mechanical/Eco Alt:</strong> {w.ecoAlt}</div>
                    <div className="text-[#B45309]"><strong>Safety:</strong> {w.safety}</div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>
        </div>
      )}

      {/* TAB 5: FEATURE 43 */}
      {tab === 'cost' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="43. Complete Input Cost & Margin Calculator" subtitle="Combines Seed + Fertilizer + Weedicide + Pesticide + Labour — saves directly to SQLite & Farm Ledger" className="lg:col-span-7">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs mb-4">
              <div>
                <label className="font-bold">Select Certified Variety</label>
                <select
                  value={selectedVarietyId}
                  onChange={(e) => {
                    const v = varieties.find((x) => x.id === e.target.value);
                    setSelectedVarietyId(e.target.value);
                    if (v) setCalcCrop(v.crop);
                  }}
                  className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-semibold"
                >
                  {varieties.map((v) => <option key={v.id} value={v.id}>{v.crop} — {v.name}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold">Expected Selling Price (₹ / q)</label>
                <input type="number" value={expectedPriceQ} onChange={(e) => setExpectedPriceQ(Number(e.target.value) || 0)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold tabular-nums" />
              </div>
              <div>
                <label className="font-bold">Spraying & Sowing Labour (₹/ac)</label>
                <input type="number" value={labourCostAcre} onChange={(e) => setLabourCostAcre(Number(e.target.value) || 0)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold tabular-nums" />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 font-bold cursor-pointer pb-2">
                  <input type="checkbox" checked={useFpoPricing} onChange={(e) => setUseFpoPricing(e.target.checked)} className="accent-[#059669]" />
                  <span>Apply FPO Bulk Seed Rate</span>
                </label>
              </div>
            </div>

            <div className="rounded-2xl bg-[#0D2419] text-white p-5 space-y-2 text-xs tabular-nums">
              <div className="flex justify-between"><span>Certified Seed ({selectedVariety?.name})</span><strong>{formatInr(seedCostTotal)}</strong></div>
              <div className="flex justify-between"><span>Fertilizers ({strategy}, {pSource})</span><strong>{formatInr(fertCostTotal)}</strong></div>
              <div className="flex justify-between"><span>Weed Management</span><strong>{formatInr(weedCostTotal)}</strong></div>
              <div className="flex justify-between"><span>Pest / Bio-IPM Control</span><strong>{formatInr(pestCostTotal)}</strong></div>
              <div className="flex justify-between"><span>Sowing & Spraying Labour</span><strong>{formatInr(labourCostTotal)}</strong></div>
              <div className="flex justify-between pt-2 border-t border-white/15 text-base font-extrabold text-[#FBBF24]">
                <span>Total Input Budget ({areaAcresComputed.toFixed(2)} ac)</span>
                <span>{formatInr(grandTotalBudget)}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 text-[11px]">
                <div className="rounded-lg bg-white/10 p-2"><div>Cost / Acre</div><strong className="text-sm">{formatInr(costPerAcre)}</strong></div>
                <div className="rounded-lg bg-white/10 p-2"><div>Cost / Quintal</div><strong className="text-sm">{formatInr(costPerQuintal)}</strong></div>
                <div className="rounded-lg bg-white/10 p-2"><div>Est. Net Margin</div><strong className={`text-sm ${estNetMargin >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>{formatInr(estNetMargin)}</strong></div>
              </div>
            </div>

            <button onClick={savePlanAndLog} className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] py-3 text-xs font-bold text-white shadow">
              <Save className="h-4 w-4" /> Save Input Plan to SQLite & Log Expense to Farm Ledger
            </button>
          </SectionCard>

          <SectionCard title="Saved Input Plans (SQLite)" subtitle={isAuthenticated ? 'Synced from backend/annadata.db' : 'Sign in to view saved plans'} className="lg:col-span-5">
            {savedPlans.length === 0 ? (
              <p className="text-xs text-[#5B6D62]">No saved plans yet. Click Save Input Plan to store your seasonal budget.</p>
            ) : (
              <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1 text-xs">
                {savedPlans.map((pl) => (
                  <div key={pl.id} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-[#0A2F1F]">{pl.crop} · {pl.variety}</div>
                      <div className="text-[11px] text-[#46574E]">{pl.areaAcres} ac · {pl.strategy} · {pl.createdAt}</div>
                      <div className="font-bold text-[#059669] mt-0.5 tabular-nums">{formatInr(pl.totalCostInr)} ({formatInr(pl.costPerAcre)}/ac)</div>
                    </div>
                    <button onClick={() => deletePlan(pl.id)} className="text-[#7C8B81] hover:text-[#B91C1C]">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* Official Online Sites & Portals Directory */}
      <SectionCard title="Verified Official Online Portals & Fertilizer/Seed Sites" subtitle="Direct links to cooperative e-commerce, govt registries & regulatory authorities">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {portals.map((p) => (
            <a
              key={p.url}
              href={p.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] hover:border-[#059669] p-3.5 flex flex-col justify-between gap-1.5 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <strong className="text-[#0A2F1F]">{p.name}</strong>
                <ExternalLink className="h-3.5 w-3.5 text-[#059669] shrink-0" />
              </div>
              <div className="text-[10px] font-bold text-[#059669]">{p.type}</div>
              <div className="text-[11px] text-[#46574E]">{p.covers}</div>
            </a>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};
