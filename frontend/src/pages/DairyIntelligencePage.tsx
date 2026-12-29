import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Droplets,
  HeartPulse,
  Plus,
  RefreshCw,
  ShieldCheck,
  ThermometerSun,
  Trash2,
  Wheat,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../context/AppContext';
import { API_BASE_URL } from '../config/apiBase';
import { useUserGps } from '../components/UserGpsPicker';
import { formatInr, PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';

const API = `${API_BASE_URL}/api/dairy`;

type DairyTab = 'profiles' | 'health' | 'nutrition' | 'milk' | 'calendar' | 'heat';

interface Animal {
  id: string;
  animal_tag: string;
  name: string;
  species: string;
  breed: string;
  age_years: number;
  weight_kg: number;
  pregnancy_status: string;
  lactation_stage: string;
  bcs: number;
  baseline_milk_l: number;
  last_vaccination: string;
  health_status: string;
  photo_data?: string;
}

const FEED_OPTIONS = [
  'Green Fodder (Berseem/Napier)',
  'Dry Fodder (Jowar/Maize Kadbi)',
  'Wheat Straw (Bhusa)',
  'Paddy Straw (Parali)',
  'Corn Silage',
  'Crushed Maize',
  'Concentrate Feed (Dana)',
  'Mineral Mixture',
];

export const DairyIntelligencePage: React.FC = () => {
  const { t } = useApp();
  const { userGps } = useUserGps();
  const [tab, setTab] = useState<DairyTab>('profiles');
  const [toast, setToast] = useState<string | null>(null);
  const [status, setStatus] = useState<{ integrations?: Record<string, { present: boolean; path: string }>; counts?: Record<string, number> } | null>(null);

  // Profiles
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [newAnimal, setNewAnimal] = useState({
    animalTag: '',
    name: '',
    species: 'Cow',
    breed: 'Sahiwal',
    ageYears: 4,
    weightKg: 420,
    pregnancyStatus: 'Not Pregnant',
    lactationStage: 'Mid-lactation',
    bcs: 3.2,
    baselineMilkL: 12,
    lastVaccination: '',
    photoData: '',
  });

  // Health
  const [healthLogs, setHealthLogs] = useState<Array<{ id: string; animal_id: string; temp_c: number; milk_today_l: number; feed_intake_pct: number; rumination_min: number; risk_level: string; alerts: Array<{ type: string; severity: string; advice: string }>; created_at: string }>>([]);
  const [healthForm, setHealthForm] = useState({
    animalId: 'COW-001',
    tempC: 38.6,
    heartRate: 65,
    respRate: 24,
    activityScore: 100,
    ruminationMin: 480,
    feedIntakePct: 100,
    milkTodayL: 11,
    symptoms: '',
  });
  const [lastHealthRes, setLastHealthRes] = useState<{ riskLevel: string; milkDropPct: number; alerts: Array<{ type: string; severity: string; advice: string }>; disclaimer: string } | null>(null);

  // Nutrition
  const [nutForm, setNutForm] = useState({
    species: 'Cow',
    weightKg: 400,
    milkL: 10,
    pregnancyStatus: 'Not Pregnant',
    lactationStage: 'Mid-lactation',
    dailyBudgetInr: 180,
    currentFodderStockKg: 600,
    availableFeeds: ['Green Fodder (Berseem/Napier)', 'Wheat Straw (Bhusa)', 'Concentrate Feed (Dana)', 'Mineral Mixture'],
  });
  const [nutRes, setNutRes] = useState<{
    targets: Record<string, number>;
    combinations: Array<{ name: string; estimatedCostInr: number; withinBudget: boolean; adequacyScorePct: number; note: string; items: Array<{ feed: string; qtyKg: number; costInr: number }> }>;
    recommended: string;
    shortagePredictor: { estDaysRemaining: number; recommendedReorderBy: string; status: string; seasonalTip: string };
    disclaimer: string;
  } | null>(null);

  // Milk & Profit
  const [milkLogs, setMilkLogs] = useState<Array<{ id: string; animal_id: string; log_date: string; morning_l: number; evening_l: number; total_l: number; fat_pct: number; snf_pct: number; density: number; adulteration_flag: string; rate_per_l: number; revenue_inr: number; center_paid_inr: number | null }>>([]);
  const [milkSummary, setMilkSummary] = useState<{ totalLitres: number; totalRevenueInr: number; paymentDiscrepancies: number; pendingDiffInr: number; forecastNext7DaysL: number[] } | null>(null);
  const [milkForm, setMilkForm] = useState({ animalId: 'COW-001', morningL: 6, eveningL: 5, fatPct: 4.3, snfPct: 8.6, density: 1.029, milkTempC: 4, ratePerL: 46, centerPaidInr: '' });
  const [dailyFeedCost, setDailyFeedCost] = useState(180);
  const [dailyLabourCost, setDailyLabourCost] = useState(50);
  const [dailyOtherCost, setDailyOtherCost] = useState(30);

  // Calendar
  const [vaccList, setVaccList] = useState<Array<{ id: string; animal_id: string; vaccine_name: string; record_type: string; given_date: string; next_due_date: string; vet_name: string }>>([]);
  const [breedList, setBreedList] = useState<Array<{ id: string; animal_id: string; heat_signs: string; insemination_date: string; sire_breed: string; pregnancy_check: string; expected_calving_date: string }>>([]);
  const [checklist, setChecklist] = useState<string[]>([]);
  const [vaccForm, setVaccForm] = useState({ animalId: 'COW-001', vaccineName: 'Lumpy Skin Disease (LSD)', recordType: 'Vaccination', givenDate: new Date().toISOString().slice(0, 10), vetName: '' });
  const [breedForm, setBreedForm] = useState({ animalId: 'COW-001', heatSigns: 'Restlessness / Increased movement', inseminationDate: new Date().toISOString().slice(0, 10), sireBreed: 'Sahiwal AI', pregnancyCheck: 'Pending' });

  // Heat Stress
  const [thiData, setThiData] = useState<{ source: string; tempC: number; humidityPct: number; thi: number; level: string; variant: 'good' | 'warn' | 'risk'; actions: string[]; nextDayForecast?: { date: string; maxTempC: number; rhPct: number; thi: number; level: string } } | null>(null);
  const [customTemp, setCustomTemp] = useState('');
  const [customRh, setCustomRh] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadAll = async () => {
    try {
      const [st, an, hl, ml, cal] = await Promise.all([
        fetch(`${API}/status`).then((r) => r.json()),
        fetch(`${API}/animals`).then((r) => r.json()),
        fetch(`${API}/health/logs`).then((r) => r.json()),
        fetch(`${API}/milk/logs`).then((r) => r.json()),
        fetch(`${API}/calendar`).then((r) => r.json()),
      ]);
      setStatus(st);
      setAnimals(an.animals || []);
      if (an.animals?.[0]?.id) {
        setHealthForm((f) => ({ ...f, animalId: f.animalId || an.animals[0].id }));
        setMilkForm((f) => ({ ...f, animalId: f.animalId || an.animals[0].id }));
      }
      setHealthLogs(hl.logs || []);
      setMilkLogs(ml.logs || []);
      setMilkSummary(ml.summary || null);
      setVaccList(cal.vaccinations || []);
      setBreedList(cal.breeding || []);
      setChecklist(cal.calvingChecklist || []);
    } catch {
      showToast('Backend offline — start FastAPI backend or configure VITE_API_BASE_URL.');
    }
  };

  const loadThi = async (useCustom = false) => {
    try {
      const lat = userGps?.lat ?? 26.8467;
      const lng = userGps?.lng ?? 80.9462;
      const qs = useCustom && customTemp && customRh
        ? `?barn_temp_c=${encodeURIComponent(customTemp)}&barn_rh_pct=${encodeURIComponent(customRh)}`
        : `?lat=${lat}&lng=${lng}`;
      const d = await fetch(`${API}/heat-stress${qs}`).then((r) => r.json());
      setThiData(d);
    } catch {}
  };

  useEffect(() => {
    loadAll();
    loadThi();
  }, [userGps?.lat, userGps?.lng]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setNewAnimal((a) => ({ ...a, photoData: String(reader.result || '').slice(0, 320000) }));
    reader.readAsDataURL(file);
  };

  const saveAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnimal.animalTag.trim()) return showToast('Enter Animal ID (e.g. COW-002)');
    const r = await fetch(`${API}/animals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newAnimal),
    });
    if (r.ok) {
      showToast('Animal profile saved!');
      setNewAnimal({ ...newAnimal, animalTag: '', name: '', photoData: '' });
      loadAll();
    }
  };

  const deleteAnimal = async (id: string) => {
    await fetch(`${API}/animals/${id}`, { method: 'DELETE' });
    loadAll();
  };

  const submitHealth = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await fetch(`${API}/health/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(healthForm),
    });
    if (r.ok) {
      const d = await r.json();
      setLastHealthRes(d);
      showToast(`Health check logged: ${d.riskLevel}`);
      loadAll();
    }
  };

  const runNutrition = async () => {
    const r = await fetch(`${API}/nutrition/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nutForm),
    });
    if (r.ok) setNutRes(await r.json());
  };

  const submitMilk = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...milkForm,
      centerPaidInr: milkForm.centerPaidInr === '' ? null : Number(milkForm.centerPaidInr),
    };
    const r = await fetch(`${API}/milk/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (r.ok) {
      const d = await r.json();
      showToast(`Milk logged: ${d.totalL}L (${formatInr(d.revenueInr)})`);
      loadAll();
    }
  };

  const addVacc = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await fetch(`${API}/vaccinations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(vaccForm),
    });
    if (r.ok) {
      showToast('Vaccination saved!');
      loadAll();
    }
  };

  const addBreed = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await fetch(`${API}/breeding`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(breedForm),
    });
    if (r.ok) {
      const d = await r.json();
      showToast(`Breeding saved! Expected calving: ${d.expectedCalvingDate || 'TBD'}`);
      loadAll();
    }
  };

  const avgDailyRev = milkSummary?.totalRevenueInr ? Math.round(milkSummary.totalRevenueInr / Math.max(1, milkLogs.length)) : 0;
  const estDailyProfit = avgDailyRev - (dailyFeedCost + dailyLabourCost + dailyOtherCost);

  const tabs: Array<{ id: DairyTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'profiles', label: t('1. Animal Profiles', '1. पशु प्रोफ़ाइल'), icon: ShieldCheck },
    { id: 'health', label: t('2. Health & Warnings', '2. स्वास्थ्य व अलर्ट'), icon: HeartPulse },
    { id: 'nutrition', label: t('3. Feed Optimizer', '3. पोषण व चारा'), icon: Wheat },
    { id: 'milk', label: t('4. Milk & Profit', '4. दूध व मुनाफ़ा'), icon: Droplets },
    { id: 'calendar', label: t('5. Vaccine & Breeding', '5. टीका व प्रजनन'), icon: Calendar },
    { id: 'heat', label: t('6. Heat Stress (THI)', '6. हीट स्ट्रेस (THI)'), icon: ThermometerSun },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        moduleCode="PART 1 · ADVANCED DAIRY INTELLIGENCE (dairy-360-main + dairytrack-platform-main)"
        title={t('Smart Dairy & Cattle Health Hub', 'स्मार्ट डेयरी और पशु स्वास्थ्य पोर्टल')}
        subtitle={t(
          'Integrated AS-IS with dairy-360-main & dairytrack-platform-main in backend/integrations/ — Health Warnings, Feed Ration Optimizer, Milk Profit/Payment Verification, Breeding Calendar & Live THI Heat Stress.',
          'पशु डिजिटल प्रोफ़ाइल, शुरुआती रोग चेतावनी, संतुलित चारा कैलकुलेटर, दूध-मुनाफ़ा व पेमेंट जांच, टीका/ब्याना कैलेंडर और लाइव हीट स्ट्रेस अलर्ट।'
        )}
        actions={
          <div className="flex flex-wrap gap-2">
            <StatusBadge variant={status?.integrations?.dairy360?.present ? 'good' : 'warn'}>
              dairy-360 {status?.integrations?.dairy360?.present ? '✓' : '…'}
            </StatusBadge>
            <StatusBadge variant={status?.integrations?.dairyTrack?.present ? 'good' : 'warn'}>
              DairyTrack {status?.integrations?.dairyTrack?.present ? '✓' : '…'}
            </StatusBadge>
          </div>
        }
      />

      {toast && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-bold text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {toast}
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Registered Animals" value={String(animals.length)} hint="Digital health IDs" icon={<ShieldCheck className="h-4 w-4" />} tone="green" />
        <StatCard label="Total Milk Logged" value={`${milkSummary?.totalLitres ?? 0} L`} hint={`${formatInr(milkSummary?.totalRevenueInr ?? 0)} revenue`} icon={<Droplets className="h-4 w-4" />} tone="sky" />
        <StatCard label="Payment Mismatches" value={String(milkSummary?.paymentDiscrepancies ?? 0)} hint={`Diff: ${formatInr(milkSummary?.pendingDiffInr ?? 0)}`} icon={<AlertTriangle className="h-4 w-4" />} tone={(milkSummary?.paymentDiscrepancies ?? 0) > 0 ? 'amber' : 'green'} />
        <StatCard label="Live Heat Stress (THI)" value={thiData ? `${thiData.thi}` : '—'} hint={thiData?.level || 'Loading…'} icon={<ThermometerSun className="h-4 w-4" />} tone={thiData?.variant === 'risk' ? 'red' : thiData?.variant === 'warn' ? 'amber' : 'green'} />
      </div>

      {/* Responsive Scrollable Tab Bar */}
      <div className="flex overflow-x-auto gap-2 pb-1">
        {tabs.map((tb) => {
          const Icon = tb.icon;
          return (
            <button
              key={tb.id}
              onClick={() => setTab(tb.id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-extrabold transition-colors cursor-pointer shrink-0 ${
                tab === tb.id
                  ? 'bg-[#0A2F1F] text-white shadow'
                  : 'bg-white border border-[#DCE4DC] text-[#2D3E34] hover:bg-[#ECF1EC]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {tb.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ANIMAL DIGITAL HEALTH PROFILES */}
      {tab === 'profiles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Add Animal Digital Health Profile" subtitle="Unique tag ID, species, breed, baseline milk & photo" className="lg:col-span-5">
            <form onSubmit={saveAnimal} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <input placeholder="Animal ID (e.g. COW-002) *" value={newAnimal.animalTag} onChange={(e) => setNewAnimal({ ...newAnimal, animalTag: e.target.value })} className="rounded-lg border border-[#DCE4DC] px-2.5 py-2 font-bold" />
              <input placeholder="Name (e.g. Kamdhenu)" value={newAnimal.name} onChange={(e) => setNewAnimal({ ...newAnimal, name: e.target.value })} className="rounded-lg border border-[#DCE4DC] px-2.5 py-2" />
              <select value={newAnimal.species} onChange={(e) => setNewAnimal({ ...newAnimal, species: e.target.value })} className="rounded-lg border border-[#DCE4DC] px-2.5 py-2 font-semibold">
                <option>Cow</option>
                <option>Buffalo</option>
              </select>
              <input placeholder="Breed (Sahiwal/Murrah/HF)" value={newAnimal.breed} onChange={(e) => setNewAnimal({ ...newAnimal, breed: e.target.value })} className="rounded-lg border border-[#DCE4DC] px-2.5 py-2" />
              <label className="space-y-1"><span className="font-bold text-[#46574E]">Age (yrs)</span><input type="number" step="0.5" value={newAnimal.ageYears} onChange={(e) => setNewAnimal({ ...newAnimal, ageYears: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold text-[#46574E]">Weight (kg)</span><input type="number" value={newAnimal.weightKg} onChange={(e) => setNewAnimal({ ...newAnimal, weightKg: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold text-[#46574E]">Baseline Milk (L/day)</span><input type="number" step="0.5" value={newAnimal.baselineMilkL} onChange={(e) => setNewAnimal({ ...newAnimal, baselineMilkL: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold text-[#46574E]">Last Vaccination</span><input type="date" value={newAnimal.lastVaccination} onChange={(e) => setNewAnimal({ ...newAnimal, lastVaccination: e.target.value })} className="w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5" /></label>
              <label className="sm:col-span-2 space-y-1">
                <span className="font-bold text-[#46574E]">Upload Animal Photo (optional)</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 text-[11px]" />
              </label>
              <button type="submit" className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2.5 font-extrabold text-white cursor-pointer">
                <Plus className="h-4 w-4" /> Save Animal Profile
              </button>
            </form>
          </SectionCard>

          <SectionCard title={`Registered Herd (${animals.length})`} subtitle="Saved in SQLite" className="lg:col-span-7">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {animals.map((a) => (
                <div key={a.id} className="rounded-2xl border border-[#DCE4DC] bg-[#F8FAF8] p-3.5 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {a.photo_data ? (
                        <img src={a.photo_data} alt={a.animal_tag} className="h-12 w-12 rounded-xl object-cover border border-[#DCE4DC]" />
                      ) : (
                        <div className="h-12 w-12 rounded-xl bg-[#0A2F1F] text-white flex items-center justify-center font-black text-[11px]">{a.species.slice(0, 3).toUpperCase()}</div>
                      )}
                      <div>
                        <div className="font-extrabold text-[#0A2F1F]">{a.animal_tag} {a.name ? `· ${a.name}` : ''}</div>
                        <div className="text-[11px] text-[#5B6D62]">{a.species} · {a.breed} · {a.age_years}y · {a.weight_kg} kg</div>
                      </div>
                    </div>
                    <button onClick={() => deleteAnimal(a.id)} className="text-red-600 hover:bg-red-50 p-1 rounded-lg cursor-pointer" title="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 items-center justify-between pt-1 border-t border-[#E3EAE3]">
                    <span>Milk: <strong>{a.baseline_milk_l} L/d</strong></span>
                    <StatusBadge variant={a.health_status === 'Normal' ? 'good' : a.health_status.includes('High') ? 'risk' : 'warn'}>{a.health_status}</StatusBadge>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {/* TAB 2: HEALTH MONITORING & AI EARLY DISEASE WARNING */}
      {tab === 'health' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Log Smart Vitals & Screen Disease Risk" subtitle="Compares against baseline to detect mastitis, heat stress, digestive & lameness risk" className="lg:col-span-5">
            <form onSubmit={submitHealth} className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="col-span-2 space-y-1">
                <span className="font-bold">Animal ID</span>
                <select value={healthForm.animalId} onChange={(e) => setHealthForm({ ...healthForm, animalId: e.target.value })} className="w-full rounded-lg border border-[#DCE4DC] px-2.5 py-2 font-bold">
                  {animals.map((a) => <option key={a.id} value={a.id}>{a.animal_tag} ({a.species} · {a.breed})</option>)}
                </select>
              </label>
              <label className="space-y-1"><span className="font-bold">Body Temp (°C)</span><input type="number" step="0.1" value={healthForm.tempC} onChange={(e) => setHealthForm({ ...healthForm, tempC: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Milk Today (L)</span><input type="number" step="0.5" value={healthForm.milkTodayL} onChange={(e) => setHealthForm({ ...healthForm, milkTodayL: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Heart Rate (bpm)</span><input type="number" value={healthForm.heartRate} onChange={(e) => setHealthForm({ ...healthForm, heartRate: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Resp. Rate (/min)</span><input type="number" value={healthForm.respRate} onChange={(e) => setHealthForm({ ...healthForm, respRate: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Activity Score (%)</span><input type="number" value={healthForm.activityScore} onChange={(e) => setHealthForm({ ...healthForm, activityScore: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Rumination (min/d)</span><input type="number" value={healthForm.ruminationMin} onChange={(e) => setHealthForm({ ...healthForm, ruminationMin: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="col-span-2 space-y-1"><span className="font-bold">Feed Intake (%)</span><input type="number" value={healthForm.feedIntakePct} onChange={(e) => setHealthForm({ ...healthForm, feedIntakePct: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <input placeholder="Symptoms (e.g. limping, nodules, low cud chewing)" value={healthForm.symptoms} onChange={(e) => setHealthForm({ ...healthForm, symptoms: e.target.value })} className="col-span-2 rounded-lg border border-[#DCE4DC] px-2.5 py-2" />
              <button type="submit" className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] py-2.5 font-extrabold text-white cursor-pointer">
                <Activity className="h-4 w-4" /> Analyze Health &amp; Save Alert
              </button>
            </form>
          </SectionCard>

          <SectionCard title="AI Early Disease Warning Report" subtitle="Honesty note: AI alert diagnosis nahi hai — confirm with veterinarian" className="lg:col-span-7 space-y-3">
            {lastHealthRes && (
              <div className={`rounded-2xl border p-4 text-xs space-y-2 ${lastHealthRes.riskLevel.includes('High') ? 'bg-red-50 border-red-200' : lastHealthRes.riskLevel.includes('Medium') ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'}`}>
                <div className="flex items-center justify-between font-extrabold text-sm">
                  <span>Screening Result: {lastHealthRes.riskLevel}</span>
                  <span>Milk Δ: {lastHealthRes.milkDropPct}%</span>
                </div>
                {lastHealthRes.alerts.length === 0 ? (
                  <p className="text-emerald-800">All entered vitals are inside normal baseline range.</p>
                ) : (
                  lastHealthRes.alerts.map((al, i) => (
                    <div key={i} className="rounded-xl bg-white/80 p-2.5 border border-black/10">
                      <div className="font-bold">{al.type} ({al.severity})</div>
                      <div className="text-[#46574E] mt-0.5">{al.advice}</div>
                    </div>
                  ))
                )}
                <p className="text-[11px] font-semibold italic text-[#5B6D62]">{lastHealthRes.disclaimer}</p>
              </div>
            )}
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1 text-xs">
              {healthLogs.map((l) => (
                <div key={l.id} className="rounded-xl border border-[#DCE4DC] bg-[#F8FAF8] p-3 flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-extrabold">{l.animal_id} · Temp {l.temp_c}°C · Milk {l.milk_today_l}L</div>
                    <div className="text-[11px] text-[#5B6D62]">Feed {l.feed_intake_pct}% · Rumination {l.rumination_min} min · {l.alerts.length} alert(s)</div>
                  </div>
                  <StatusBadge variant={l.risk_level === 'Normal' ? 'good' : l.risk_level.includes('High') ? 'risk' : 'warn'}>{l.risk_level}</StatusBadge>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {/* TAB 3: NUTRITION & FEED OPTIMIZER */}
      {tab === 'nutrition' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Personalized Ration & Budget Optimizer" subtitle="Select locally available fodder & daily budget" className="lg:col-span-5">
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <select value={nutForm.species} onChange={(e) => setNutForm({ ...nutForm, species: e.target.value })} className="rounded-lg border border-[#DCE4DC] px-2.5 py-2 font-bold">
                <option>Cow</option><option>Buffalo</option>
              </select>
              <label className="space-y-1"><span className="font-bold">Weight (kg)</span><input type="number" value={nutForm.weightKg} onChange={(e) => setNutForm({ ...nutForm, weightKg: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Milk (L/day)</span><input type="number" value={nutForm.milkL} onChange={(e) => setNutForm({ ...nutForm, milkL: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Budget (₹/day)</span><input type="number" value={nutForm.dailyBudgetInr} onChange={(e) => setNutForm({ ...nutForm, dailyBudgetInr: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="col-span-2 space-y-1"><span className="font-bold">Current Fodder Stock (kg)</span><input type="number" value={nutForm.currentFodderStockKg} onChange={(e) => setNutForm({ ...nutForm, currentFodderStockKg: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <div className="col-span-2 space-y-1">
                <div className="font-bold">Available Local Feeds</div>
                <div className="flex flex-wrap gap-1.5">
                  {FEED_OPTIONS.map((f) => {
                    const active = nutForm.availableFeeds.includes(f);
                    return (
                      <button
                        type="button"
                        key={f}
                        onClick={() => setNutForm({ ...nutForm, availableFeeds: active ? nutForm.availableFeeds.filter((x) => x !== f) : [...nutForm.availableFeeds, f] })}
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold border cursor-pointer ${active ? 'bg-[#059669] text-white border-[#059669]' : 'bg-white border-[#DCE4DC] text-[#46574E]'}`}
                      >
                        {f.split(' (')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button onClick={runNutrition} className="col-span-2 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2.5 font-extrabold text-white cursor-pointer">
                Calculate Balanced Ration &amp; Shortage
              </button>
            </div>
          </SectionCard>

          <SectionCard title="Daily Nutritional Targets & 3 Feed Combinations" className="lg:col-span-7 space-y-3">
            {!nutRes ? (
              <p className="text-xs text-[#5B6D62]">Click <strong>Calculate Balanced Ration &amp; Shortage</strong> to compare 3 nutrition-safe feed combinations.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                  <div className="rounded-xl bg-[#ECFDF5] p-2.5 border border-[#A7F3D0]"><div className="text-[10px] font-bold text-[#065F46]">DMI</div><div className="text-sm font-extrabold">{nutRes.targets.dmiKg} kg</div></div>
                  <div className="rounded-xl bg-[#FEF3C7] p-2.5 border border-[#FDE68A]"><div className="text-[10px] font-bold text-[#92400E]">Energy</div><div className="text-sm font-extrabold">{nutRes.targets.energyMcal} Mcal</div></div>
                  <div className="rounded-xl bg-[#EEF2FF] p-2.5 border border-[#C7D2FE]"><div className="text-[10px] font-bold text-[#312E81]">Protein</div><div className="text-sm font-extrabold">{nutRes.targets.crudeProteinG} g</div></div>
                  <div className="rounded-xl bg-[#F0F9FF] p-2.5 border border-[#BAE6FD]"><div className="text-[10px] font-bold text-[#0369A1]">Water</div><div className="text-sm font-extrabold">{nutRes.targets.waterLitres} L</div></div>
                </div>
                <div className="space-y-2.5 text-xs">
                  {nutRes.combinations.map((c) => (
                    <div key={c.name} className={`rounded-2xl border p-3 ${c.name === nutRes.recommended ? 'bg-[#ECFDF5] border-[#059669]' : 'bg-[#F8FAF8] border-[#DCE4DC]'}`}>
                      <div className="flex flex-wrap justify-between gap-2 font-extrabold">
                        <span>{c.name} {c.name === nutRes.recommended && '⭐ Best'}</span>
                        <span>{formatInr(c.estimatedCostInr)}/day · {c.adequacyScorePct}% adequate</span>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-1.5 text-[11px] text-[#46574E]">
                        {c.items.map((it) => <span key={it.feed} className="rounded-full bg-white px-2 py-0.5 border border-[#DCE4DC]">{it.feed.split(' (')[0]}: <strong>{it.qtyKg} kg</strong></span>)}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3 text-xs">
                  <div className="font-extrabold text-[#92400E]">Feed Shortage Predictor: {nutRes.shortagePredictor.estDaysRemaining} days remaining ({nutRes.shortagePredictor.status})</div>
                  <div className="text-[#78350F] mt-0.5">Reorder by <strong>{nutRes.shortagePredictor.recommendedReorderBy}</strong>. {nutRes.shortagePredictor.seasonalTip}</div>
                </div>
                <p className="text-[11px] italic text-[#5B6D62]">{nutRes.disclaimer}</p>
              </>
            )}
          </SectionCard>
        </div>
      )}

      {/* TAB 4: MILK PRODUCTION, PROFIT & PAYMENT VERIFICATION */}
      {tab === 'milk' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Daily AM/PM Milk Entry & Payment Check" className="lg:col-span-5">
            <form onSubmit={submitMilk} className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="col-span-2 space-y-1">
                <span className="font-bold">Animal</span>
                <select value={milkForm.animalId} onChange={(e) => setMilkForm({ ...milkForm, animalId: e.target.value })} className="w-full rounded-lg border border-[#DCE4DC] px-2.5 py-2 font-bold">
                  {animals.map((a) => <option key={a.id} value={a.id}>{a.animal_tag}</option>)}
                </select>
              </label>
              <label className="space-y-1"><span className="font-bold">Morning (L)</span><input type="number" step="0.5" value={milkForm.morningL} onChange={(e) => setMilkForm({ ...milkForm, morningL: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Evening (L)</span><input type="number" step="0.5" value={milkForm.eveningL} onChange={(e) => setMilkForm({ ...milkForm, eveningL: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Fat %</span><input type="number" step="0.1" value={milkForm.fatPct} onChange={(e) => setMilkForm({ ...milkForm, fatPct: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">SNF %</span><input type="number" step="0.1" value={milkForm.snfPct} onChange={(e) => setMilkForm({ ...milkForm, snfPct: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Rate (₹/L)</span><input type="number" value={milkForm.ratePerL} onChange={(e) => setMilkForm({ ...milkForm, ratePerL: Number(e.target.value) })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <label className="space-y-1"><span className="font-bold">Centre Paid (₹)</span><input type="number" placeholder="Optional verify" value={milkForm.centerPaidInr} onChange={(e) => setMilkForm({ ...milkForm, centerPaidInr: e.target.value })} className="w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5" /></label>
              <button type="submit" className="col-span-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] py-2.5 font-extrabold text-white cursor-pointer">Save Milk &amp; Verify Payment</button>
            </form>
            <div className="mt-4 pt-3 border-t border-[#E3EAE3] space-y-2 text-xs">
              <div className="font-extrabold text-[#0A2F1F]">Daily Profit Calculator</div>
              <div className="grid grid-cols-3 gap-2">
                <label><span className="text-[10px]">Feed ₹</span><input type="number" value={dailyFeedCost} onChange={(e) => setDailyFeedCost(Number(e.target.value))} className="w-full rounded border border-[#DCE4DC] px-1.5 py-1" /></label>
                <label><span className="text-[10px]">Labour ₹</span><input type="number" value={dailyLabourCost} onChange={(e) => setDailyLabourCost(Number(e.target.value))} className="w-full rounded border border-[#DCE4DC] px-1.5 py-1" /></label>
                <label><span className="text-[10px]">Other ₹</span><input type="number" value={dailyOtherCost} onChange={(e) => setDailyOtherCost(Number(e.target.value))} className="w-full rounded border border-[#DCE4DC] px-1.5 py-1" /></label>
              </div>
              <div className={`rounded-xl p-2.5 font-extrabold ${estDailyProfit >= 0 ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-red-50 text-red-700'}`}>
                Est. Net Profit / Entry: {formatInr(estDailyProfit)} (Avg Rev {formatInr(avgDailyRev)})
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Milk Records, Quality & 7-Day Forecast" className="lg:col-span-7 space-y-3">
            {milkSummary && (
              <div className="h-[170px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={milkSummary.forecastNext7DaysL.map((v, i) => ({ day: `D+${i + 1}`, Litres: v }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE5" />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="Litres" fill="#0284C7" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#DCE4DC] text-[#5B6D62]">
                    <th className="py-1.5 pr-2">Date</th><th className="pr-2">Tag</th><th className="pr-2">Total</th><th className="pr-2">Fat/SNF</th><th className="pr-2">Rev</th><th>Check</th>
                  </tr>
                </thead>
                <tbody>
                  {milkLogs.map((l) => {
                    const diff = l.center_paid_inr !== null ? l.revenue_inr - l.center_paid_inr : 0;
                    return (
                      <tr key={l.id} className="border-b border-[#F1F5F1]">
                        <td className="py-1.5 pr-2 whitespace-nowrap">{l.log_date}</td>
                        <td className="pr-2 font-bold">{l.animal_id}</td>
                        <td className="pr-2 tabular-nums">{l.total_l}L</td>
                        <td className="pr-2">{l.fat_pct}/{l.snf_pct}</td>
                        <td className="pr-2 font-bold">{formatInr(l.revenue_inr)}</td>
                        <td>{Math.abs(diff) >= 1 ? <StatusBadge variant="risk">Diff {formatInr(diff)}</StatusBadge> : <StatusBadge variant="good">{l.adulteration_flag}</StatusBadge>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* TAB 5: VACCINATION, BREEDING & CALVING CALENDAR */}
      {tab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Vaccination & Deworming Log" className="lg:col-span-6 space-y-3">
            <form onSubmit={addVacc} className="grid grid-cols-2 gap-2 text-xs">
              <select value={vaccForm.animalId} onChange={(e) => setVaccForm({ ...vaccForm, animalId: e.target.value })} className="rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold">
                {animals.map((a) => <option key={a.id} value={a.id}>{a.animal_tag}</option>)}
              </select>
              <input value={vaccForm.vaccineName} onChange={(e) => setVaccForm({ ...vaccForm, vaccineName: e.target.value })} placeholder="Vaccine (FMD/LSD/HS)" className="rounded-lg border border-[#DCE4DC] px-2 py-1.5" />
              <input type="date" value={vaccForm.givenDate} onChange={(e) => setVaccForm({ ...vaccForm, givenDate: e.target.value })} className="rounded-lg border border-[#DCE4DC] px-2 py-1.5" />
              <input value={vaccForm.vetName} onChange={(e) => setVaccForm({ ...vaccForm, vetName: e.target.value })} placeholder="Vet name (optional)" className="rounded-lg border border-[#DCE4DC] px-2 py-1.5" />
              <button type="submit" className="col-span-2 rounded-xl bg-[#059669] py-2 font-extrabold text-white cursor-pointer">Add Vaccination Reminder</button>
            </form>
            <div className="space-y-2 text-xs max-h-56 overflow-y-auto">
              {vaccList.map((v) => (
                <div key={v.id} className="rounded-xl bg-[#F8FAF8] border border-[#DCE4DC] p-2.5 flex justify-between">
                  <div><strong>{v.animal_id}</strong> · {v.vaccine_name}<div className="text-[11px] text-[#5B6D62]">Given: {v.given_date}</div></div>
                  <StatusBadge variant="info">Due {v.next_due_date}</StatusBadge>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Heat Detection, AI Breeding & Calving Window" className="lg:col-span-6 space-y-3">
            <form onSubmit={addBreed} className="grid grid-cols-2 gap-2 text-xs">
              <select value={breedForm.animalId} onChange={(e) => setBreedForm({ ...breedForm, animalId: e.target.value })} className="rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold">
                {animals.map((a) => <option key={a.id} value={a.id}>{a.animal_tag}</option>)}
              </select>
              <input type="date" value={breedForm.inseminationDate} onChange={(e) => setBreedForm({ ...breedForm, inseminationDate: e.target.value })} className="rounded-lg border border-[#DCE4DC] px-2 py-1.5" />
              <input value={breedForm.heatSigns} onChange={(e) => setBreedForm({ ...breedForm, heatSigns: e.target.value })} placeholder="Heat signs" className="col-span-2 rounded-lg border border-[#DCE4DC] px-2 py-1.5" />
              <button type="submit" className="col-span-2 rounded-xl bg-[#0A2F1F] py-2 font-extrabold text-white cursor-pointer">Log Breeding &amp; Compute Calving Date</button>
            </form>
            <div className="space-y-2 text-xs">
              {breedList.map((b) => (
                <div key={b.id} className="rounded-xl bg-[#F8FAF8] border border-[#DCE4DC] p-2.5 flex justify-between">
                  <div><strong>{b.animal_id}</strong> · AI {b.insemination_date}<div className="text-[11px] text-[#5B6D62]">{b.heat_signs}</div></div>
                  <StatusBadge variant="good">Calving ~{b.expected_calving_date}</StatusBadge>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-3 text-xs">
              <div className="font-extrabold text-[#0369A1] mb-1">Calving Preparation Checklist</div>
              <ul className="list-disc pl-4 space-y-0.5 text-[#0C4A6E]">
                {checklist.map((c) => <li key={c}>{c}</li>)}
              </ul>
            </div>
          </SectionCard>
        </div>
      )}

      {/* TAB 6: LIVE HEAT STRESS (THI) */}
      {tab === 'heat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title="Live Temperature Humidity Index (THI)" subtitle={thiData?.source || 'Open-Meteo Weather'} className="lg:col-span-7 space-y-3">
            {thiData && (
              <>
                <div className="rounded-2xl bg-[#0A2F1F] text-white p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[11px] text-[#A7F3D0] font-bold">CURRENT BARN / WEATHER THI</div>
                    <div className="text-4xl font-black">{thiData.thi}</div>
                    <div className="text-xs text-white/80 mt-1">Temp {thiData.tempC}°C · Humidity {thiData.humidityPct}%</div>
                  </div>
                  <StatusBadge variant={thiData.variant}>{thiData.level}</StatusBadge>
                </div>
                <ul className="list-disc pl-5 text-xs space-y-1 text-[#2D3E34]">
                  {thiData.actions.map((a) => <li key={a}>{a}</li>)}
                </ul>
                {thiData.nextDayForecast && (
                  <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] p-3 text-xs">
                    <strong>Next-Day Forecast ({thiData.nextDayForecast.date}):</strong> Max {thiData.nextDayForecast.maxTempC}°C, RH {thiData.nextDayForecast.rhPct}% → <strong>THI {thiData.nextDayForecast.thi} ({thiData.nextDayForecast.level})</strong>
                  </div>
                )}
              </>
            )}
          </SectionCard>
          <SectionCard title="Test Custom Barn Sensors" className="lg:col-span-5 space-y-3 text-xs">
            <input type="number" placeholder="Barn Temp (°C) e.g. 38" value={customTemp} onChange={(e) => setCustomTemp(e.target.value)} className="w-full rounded-lg border border-[#DCE4DC] px-3 py-2" />
            <input type="number" placeholder="Barn Humidity (%) e.g. 68" value={customRh} onChange={(e) => setCustomRh(e.target.value)} className="w-full rounded-lg border border-[#DCE4DC] px-3 py-2" />
            <div className="flex gap-2">
              <button onClick={() => loadThi(true)} className="flex-1 rounded-xl bg-[#D97706] py-2 font-extrabold text-white cursor-pointer">Calculate Barn THI</button>
              <button onClick={() => loadThi(false)} className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4DC] px-3 py-2 font-bold cursor-pointer"><RefreshCw className="h-3.5 w-3.5" /> Live GPS</button>
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
};
