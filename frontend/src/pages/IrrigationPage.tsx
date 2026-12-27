import React, { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { CalendarClock, Droplets, Gauge, Power, Waves } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';

export const IrrigationPage: React.FC = () => {
  const { activeFarm, updateFarm, t } = useApp();
  const [pumpOn, setPumpOn] = useState(false);
  const [moistureTarget, setMoistureTarget] = useState(46);
  const [dripAcres, setDripAcres] = useState(activeFarm.areaAcres);
  const [waterPh, setWaterPh] = useState(7.3);
  const [waterEc, setWaterEc] = useState(activeFarm.soil.ec);

  const moistureHistory = [
    { day: 'D-6', moisture: 49 },
    { day: 'D-5', moisture: 46 },
    { day: 'D-4', moisture: 43 },
    { day: 'D-3', moisture: 41 },
    { day: 'D-2', moisture: 39 },
    { day: 'D-1', moisture: 37 },
    { day: 'Today', moisture: activeFarm.soil.moisture },
  ];

  const simulatePumpPulse = () => {
    const nextState = !pumpOn;
    setPumpOn(nextState);
    if (nextState) {
      updateFarm({
        ...activeFarm,
        soil: { ...activeFarm.soil, moisture: Math.min(64, activeFarm.soil.moisture + 8) },
      });
    }
  };

  const annualWaterSavedKL = Math.round(dripAcres * 1850);
  const dripCostEst = Math.round(dripAcres * 38000);
  const subsidyEst = Math.round(dripCostEst * 0.55);
  const waterStatus = waterEc > 2.0 ? 'risk' : waterEc > 1.2 ? 'warn' : 'good';

  const stageSchedule = [
    { stage: 'Crown Root Initiation (CRI)', days: '20–25 DAS', status: 'Completed', note: 'Critical for root establishment' },
    { stage: 'Tillering Stage', days: '40–45 DAS', status: 'Due Friday', note: 'Skip Wed (68% rain forecast)' },
    { stage: 'Late Jointing', days: '60–65 DAS', status: 'Upcoming', note: 'Maintain ≥42% moisture' },
    { stage: 'Flowering / Anthesis', days: '80–85 DAS', status: 'Upcoming', note: 'Avoid water stress for grain count' },
    { stage: 'Milking / Dough Stage', days: '100–115 DAS', status: 'Upcoming', note: 'Supports grain plumpness' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module 06 · Category D (Problems 29–36)"
        title={t('Smart Irrigation & IoT Sensor Control', 'स्मार्ट सिंचाई व IoT सेंसर नियंत्रण')}
        subtitle={t(
          'Live soil moisture telemetry, crop-stage irrigation scheduling, groundwater budget, water EC/pH quality testing & PMKSY drip ROI.',
          'मिट्टी की नमी सेंसर डेटा, फसल अवस्था अनुसार सिंचाई, पानी की गुणवत्ता और ड्रिप सब्सिडी बचत।'
        )}
        actions={
          <button
            onClick={simulatePumpPulse}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow transition-colors ${
              pumpOn ? 'bg-[#B91C1C] hover:bg-[#991B1B]' : 'bg-[#14532D] hover:bg-[#1E6B3E]'
            }`}
          >
            <Power className="h-4 w-4" />
            {pumpOn ? 'Stop Smart Pump (Irrigating)' : 'Start Irrigation Pulse (+8% moisture)'}
          </button>
        }
      />

      <SolvedProblemsStrip problemNumbers={[29, 30, 31, 32, 33, 34, 35, 36]} title="Complete Category D Irrigation & Water Management (#29–#36)" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Live Soil Moisture"
          value={`${activeFarm.soil.moisture}%`}
          hint={activeFarm.soil.moisture < 40 ? 'Below threshold — irrigate soon' : 'Optimal root-zone moisture'}
          icon={<Droplets className="h-4 w-4" />}
          tone={activeFarm.soil.moisture < 40 ? 'red' : 'sky'}
        />
        <StatCard
          label="Water Quality EC"
          value={`${waterEc.toFixed(2)} dS/m`}
          hint={waterStatus === 'good' ? 'Safe irrigation quality' : waterStatus === 'warn' ? 'Monitor salinity buildup' : 'High salt — blend canal water'}
          icon={<Waves className="h-4 w-4" />}
          tone={waterStatus === 'good' ? 'green' : waterStatus === 'warn' ? 'amber' : 'red'}
        />
        <StatCard label="Next Irrigation Slot" value="Fri 6:00 AM" hint="Auto-paused Wed due to rain" icon={<CalendarClock className="h-4 w-4" />} tone="amber" />
        <StatCard label="Drip Water Saved / Yr" value={`${annualWaterSavedKL.toLocaleString('en-IN')} kL`} hint={`Across ${dripAcres} acres`} icon={<Gauge className="h-4 w-4" />} tone="sky" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard title="7-Day Root-Zone Moisture Curve & Threshold" subtitle="Prevents both over-irrigation (#31) and under-irrigation (#32)" className="lg:col-span-7">
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={moistureHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
                <XAxis dataKey="day" />
                <YAxis domain={[25, 72]} unit="%" />
                <Tooltip />
                <ReferenceLine y={moistureTarget} stroke="#B91C1C" strokeDasharray="4 4" label={{ value: `Trigger ${moistureTarget}%`, position: 'insideTopRight', fill: '#B91C1C', fontSize: 11 }} />
                <Area type="monotone" dataKey="moisture" stroke="#0369A1" strokeWidth={2.5} fill="#E0F2FE" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4">
            <div className="flex justify-between text-xs mb-1">
              <span className="font-semibold">Auto-Irrigate Trigger Threshold</span>
              <span className="font-bold text-[#0369A1] tabular-nums">{moistureTarget}%</span>
            </div>
            <input type="range" min="30" max="65" value={moistureTarget} onChange={(e) => setMoistureTarget(Number(e.target.value))} className="w-full accent-[#0369A1]" />
          </div>
        </SectionCard>

        <SectionCard title="Water Quality Tester (#35) & Drip ROI (#33, #36)" subtitle="Borewell EC/pH check + PMKSY subsidy estimate" className="lg:col-span-5">
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-[#FAF8F3] border border-[#E3DDD0] p-3 space-y-3">
              <div className="font-bold text-[#14231B]">Irrigation Water Quality Check</div>
              <div>
                <div className="flex justify-between mb-1"><span>Water pH</span><strong className="tabular-nums">{waterPh.toFixed(1)}</strong></div>
                <input type="range" min="5.5" max="9.0" step="0.1" value={waterPh} onChange={(e) => setWaterPh(Number(e.target.value))} className="w-full accent-[#0369A1]" />
              </div>
              <div>
                <div className="flex justify-between mb-1"><span>Water EC (Salinity)</span><strong className="tabular-nums">{waterEc.toFixed(2)} dS/m</strong></div>
                <input type="range" min="0.2" max="3.5" step="0.1" value={waterEc} onChange={(e) => setWaterEc(Number(e.target.value))} className="w-full accent-[#0369A1]" />
              </div>
              <StatusBadge variant={waterStatus}>
                {waterStatus === 'good' ? 'Suitable for all crops' : waterStatus === 'warn' ? 'Use salt-tolerant varieties' : 'Leaching & gypsum advised'}
              </StatusBadge>
            </div>

            <div className="space-y-2 rounded-xl bg-[#E4F2E8]/60 border border-[#C6E6CE] p-3.5">
              <div className="flex justify-between mb-1"><span className="font-bold text-[#14532D]">Drip Area</span><strong className="tabular-nums">{dripAcres} ac</strong></div>
              <input type="range" min="0.5" max="10" step="0.5" value={dripAcres} onChange={(e) => setDripAcres(Number(e.target.value))} className="w-full accent-[#14532D]" />
              <div className="flex justify-between pt-1"><span>System Cost</span><strong className="tabular-nums">₹{dripCostEst.toLocaleString('en-IN')}</strong></div>
              <div className="flex justify-between text-[#14532D]"><span>PMKSY Subsidy (~55%)</span><strong className="tabular-nums">-₹{subsidyEst.toLocaleString('en-IN')}</strong></div>
              <div className="flex justify-between pt-2 border-t border-[#C6E6CE] text-sm">
                <span className="font-bold">Farmer Net Cost</span>
                <strong className="tabular-nums">₹{(dripCostEst - subsidyEst).toLocaleString('en-IN')}</strong>
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard title={`Stage-Wise AI Irrigation Schedule (#34) — ${activeFarm.currentCrop}`} subtitle="Prevents yield loss at critical growth stages while conserving groundwater (#30)">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
          {stageSchedule.map((st) => (
            <div key={st.stage} className="rounded-xl border border-[#E3DDD0] bg-[#FAF8F3] p-3 flex flex-col justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase text-[#5B6B60]">{st.days}</div>
                <div className="font-bold text-[#14231B] mt-0.5">{st.stage}</div>
                <p className="text-[11px] text-[#4A5A50] mt-1">{st.note}</p>
              </div>
              <StatusBadge variant={st.status === 'Completed' ? 'good' : st.status === 'Due Friday' ? 'warn' : 'neutral'}>
                {st.status}
              </StatusBadge>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};
