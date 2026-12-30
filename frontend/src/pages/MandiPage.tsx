import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { CheckCircle2, Gavel, MapPin, RefreshCw, Store, TrendingUp } from 'lucide-react';
import { MANDI_QUOTES } from '../data/farmData';
import { optimizeMarketChannels } from '../engines/aiEngines';
import { useApp } from '../context/AppContext';
import { useUserGps } from '../components/UserGpsPicker';
import { formatInr, PageHeader, SectionCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';
import { API_BASE_URL } from '../config/apiBase';

const PRICE_FORECAST_SERIES = [
  { week: 'W-3', price: 2360, msp: 2425 },
  { week: 'W-2', price: 2410, msp: 2425 },
  { week: 'W-1', price: 2445, msp: 2425 },
  { week: 'Now', price: 2480, msp: 2425 },
  { week: 'Wk+2 (Est)', price: 2540, msp: 2425 },
  { week: 'Wk+4 (Est)', price: 2610, msp: 2425 },
  { week: 'Wk+8 (Est)', price: 2685, msp: 2425 },
];

export const MandiPage: React.FC = () => {
  const { t } = useApp();
  const { userGps } = useUserGps();
  const [nearbyCrop, setNearbyCrop] = useState('Wheat');
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyData, setNearbyData] = useState<{
    checkedAt: string;
    dataGovConfigured: boolean;
    liveGovDataReturned: boolean;
    honestNote: string;
    mandis: Array<{
      name: string;
      district: string;
      state: string;
      distanceKm: number;
      mspRefInr: number | null;
      minPriceInr: number | null;
      maxPriceInr: number | null;
      modalPriceInr: number | null;
      deltaInr: number | null;
      trend: string;
      arrivalDate: string | null;
      source: string;
      googleUrl: string;
      agmarknetUrl: string;
    }>;
  } | null>(null);

  const loadNearbyMandis = async (cropName = nearbyCrop) => {
    setNearbyLoading(true);
    try {
      const lat = userGps?.lat ?? 26.8467;
      const lng = userGps?.lng ?? 80.9462;
      const res = await fetch(`${API_BASE_URL}/api/mandi/nearby-live?lat=${lat}&lng=${lng}&crop=${encodeURIComponent(cropName)}`);
      if (res.ok) setNearbyData(await res.json());
    } finally {
      setNearbyLoading(false);
    }
  };

  useEffect(() => {
    loadNearbyMandis(nearbyCrop);
  }, [userGps?.lat, userGps?.lng, nearbyCrop]);
  const [cropFilter, setCropFilter] = useState<'All' | 'Wheat' | 'Potato' | 'Mustard' | 'Mango (Dasheri)'>('All');
  const [quantityQ, setQuantityQ] = useState(100);
  const [distanceKm, setDistanceKm] = useState(28);
  const [monthsStored, setMonthsStored] = useState(2);
  const [myBid, setMyBid] = useState(2550);
  const [auctionMsg, setAuctionMsg] = useState<string | null>(null);
  const [auctions, setAuctions] = useState<Array<{ id: string; crop: string; variety: string; quantity_q: number; grade: string; highest_bid: number; highest_bidder: string; bid_count: number }>>([]);
  const [mandiOpts, setMandiOpts] = useState<{ rows: number; arrivalDate: string; states: string[]; commodities: string[] } | null>(null);
  const [mlState, setMlState] = useState('Uttar Pradesh');
  const [mlCommodity, setMlCommodity] = useState('Potato');
  const [mlMarket, setMlMarket] = useState('Agra');
  const [mlPred, setMlPred] = useState<{ predictedModalPriceInr: number; commodityReference: { median: number; min: number; max: number; count: number } | null; arrivalDate: string; note: string } | null>(null);
  const [liveQueryCrop, setLiveQueryCrop] = useState('Wheat');
  const [liveQueryDistrict, setLiveQueryDistrict] = useState('Lucknow');
  const [liveSearchLoading, setLiveSearchLoading] = useState(false);
  const [liveSearchRes, setLiveSearchRes] = useState<{
    query: string;
    source: string;
    googleSearchUrl: string;
    consensusRateInr: number | null;
    extractedPricesInr: number[];
    headlines: Array<{ title: string; link: string; pubDate: string; source: string; pricesInr: number[] }>;
    honestNote: string;
  } | null>(null);

  const runLiveGoogleMandiSearch = async () => {
    setLiveSearchLoading(true);
    try {
      const url = `${API_BASE_URL}/api/mandi/live-search?crop=${encodeURIComponent(liveQueryCrop)}&state=${encodeURIComponent(mlState)}&district=${encodeURIComponent(liveQueryDistrict)}`;
      const res = await fetch(url);
      if (res.ok) setLiveSearchRes(await res.json());
    } finally {
      setLiveSearchLoading(false);
    }
  };

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/mandi/auctions`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.auctions) setAuctions(d.auctions);
      })
      .catch(() => {});
    fetch(`${API_BASE_URL}/api/mandi/dataset-options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.states) setMandiOpts(d);
      })
      .catch(() => {});
  }, []);

  const runMandiPriceMl = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/predict/mandi-price`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: mlState, district: mlMarket, market: mlMarket, commodity: mlCommodity, variety: 'Other' }),
      });
      if (res.ok) setMlPred(await res.json());
    } catch {}
  };

  const submitLiveBid = async (auctionId: string) => {
    setAuctionMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/mandi/auctions/${auctionId}/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountPerQ: myBid, bidderName: 'Verified Buyer (Live)' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuctionMsg(data.detail || 'Bid rejected');
        return;
      }
      setAuctions((prev) => prev.map((a) => (a.id === auctionId ? data.auction : a)));
      setAuctionMsg(`Live bid ₹${myBid}/q accepted and saved to SQLite!`);
    } catch {
      setAuctionMsg('API offline on port 8010.');
    }
  };

  const quotes = cropFilter === 'All' ? MANDI_QUOTES : MANDI_QUOTES.filter((q) => q.crop === cropFilter);

  const options = optimizeMarketChannels({
    cropName: 'Wheat',
    quantityQ,
    localRate: 2400,
    wholesaleRate: 2480,
    fpoRate: 2520,
    futureForecastRate: 2685,
    distanceKm,
    monthsStored,
  });
  const winner = options[0];

  const chartData = options.map((o) => ({
    name: o.channel.split(' ')[0] + ' ' + (o.channel.split(' ')[1] || ''),
    netProfit: o.netProfit,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module 15 · Category J (Problems 79–88) · Innovation 3"
        title={t('Mandi Intelligence & Net Profit Optimizer', 'मंडी भाव व शुद्ध लाभ ऑप्टिमाइज़र')}
        subtitle={t(
          'Stop comparing headline mandi prices alone. Calculate TRUE net return after transport, loading, commission, storage & quality deduction.',
          'सिर्फ मंडी भाव नहीं — भाड़ा, पल्लेदारी, आढ़त और भंडारण घटाकर असली शुद्ध लाभ की तुलना करें।'
        )}
      />

      <SolvedProblemsStrip problemNumbers={[22, 79, 82, 83, 84, 87, 88]} title="Live Mandi Rates, MSP, Transport Net Return, Price Forecast & Multi-Channel Selling (#22, #79, #82–#84, #87–#88)" />

      {/* NEARBY 5 MANDIS BY USER'S GPS LOCATION (LIVE AGMARKNET + REAL ▲/▼ WHEN DATA_GOV_API_KEY SET) */}
      <SectionCard
        title={t('Nearby 5 Mandis (Live GPS & Current Rates)', 'मेरे पास की 5 मंडियाँ (लाइव GPS)')}
        subtitle={
          nearbyData
            ? `${userGps ? userGps.label : 'Lucknow default — set your GPS in Home/Weather'} · Checked ${new Date(nearbyData.checkedAt).toLocaleTimeString('en-IN')}`
            : 'Finding closest 5 real APMC mandis…'
        }
        right={
          <div className="flex flex-wrap items-center gap-2">
            <select value={nearbyCrop} onChange={(e) => setNearbyCrop(e.target.value)} className="rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 text-xs font-bold">
              {['Wheat', 'Paddy', 'Potato', 'Onion', 'Tomato', 'Mustard', 'Maize', 'Soybean', 'Gram', 'Mango'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <button onClick={() => loadNearbyMandis(nearbyCrop)} disabled={nearbyLoading} className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60">
              <RefreshCw className={`h-3.5 w-3.5 ${nearbyLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        }
      >
        {nearbyData && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              {nearbyData.mandis.map((m, idx) => (
                <div key={m.name} className="rounded-2xl border border-[#DCE4DC] bg-[#F8FAF8] p-3 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-[#059669]">
                      <span>#{idx + 1} · {m.distanceKm} km</span>
                      <MapPin className="h-3 w-3" />
                    </div>
                    <div className="font-extrabold text-[#0A2F1F] mt-0.5 leading-snug">{m.name}</div>
                    <div className="text-[10px] text-[#5B6D62]">{m.district}, {m.state}</div>
                  </div>
                  {m.modalPriceInr ? (
                    <div className="space-y-0.5 tabular-nums">
                      <div className="text-lg font-black text-[#0A2F1F]">₹{m.modalPriceInr}/q</div>
                      <div className="text-[10px] text-[#46574E]">Min ₹{m.minPriceInr} · Max ₹{m.maxPriceInr}</div>
                      {m.deltaInr !== null && (
                        <StatusBadge variant={m.deltaInr > 0 ? 'good' : m.deltaInr < 0 ? 'risk' : 'neutral'}>
                          {m.deltaInr > 0 ? `▲ +₹${m.deltaInr}` : m.deltaInr < 0 ? `▼ ₹${m.deltaInr}` : '— Flat'}
                        </StatusBadge>
                      )}
                      {m.arrivalDate && <div className="text-[10px] text-[#5B6D62]">{m.arrivalDate}</div>}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {m.mspRefInr ? (
                        <div className="text-xs font-extrabold text-[#0A2F1F]">MSP Ref: ₹{m.mspRefInr}/q</div>
                      ) : (
                        <div className="text-[11px] font-bold text-[#5B6D62]">Live rate needs key</div>
                      )}
                      <div className="flex gap-1.5 pt-1">
                        <a href={m.googleUrl} target="_blank" rel="noreferrer" className="flex-1 text-center rounded-lg bg-[#0284C7] text-white py-1 text-[10px] font-bold">Live Google</a>
                        <a href={m.agmarknetUrl} target="_blank" rel="noreferrer" className="flex-1 text-center rounded-lg border border-[#DCE4DC] bg-white py-1 text-[10px] font-bold">AGMARKNET</a>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className={`rounded-xl px-3.5 py-2 text-[11px] font-semibold ${nearbyData.liveGovDataReturned ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]' : 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]'}`}>
              {nearbyData.honestNote}
            </div>
          </div>
        )}
      </SectionCard>

      {/* REAL-TIME GOOGLE NEWS RSS MANDI RATE SEARCH */}
      <SectionCard
        title={t('Real-Time Google Mandi Rate Search (Live Web Query)', 'ताज़ा गूगल मंडी भाव खोजें (लाइव)')}
        subtitle="Fetches live India headlines & ₹/q rates from Google News RSS whenever you ask — plus direct 1-click Google Search link"
        right={<StatusBadge variant="info">Live RSS + Google Link</StatusBadge>}
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end text-xs">
          <div>
            <label className="font-bold text-[#46574E]">Crop / Fasal</label>
            <input value={liveQueryCrop} onChange={(e) => setLiveQueryCrop(e.target.value)} placeholder="Wheat, Potato, Rice, Mustard" className="mt-1 w-full rounded-xl border border-[#DCE4DC] bg-white px-3 py-2 font-bold" />
          </div>
          <div>
            <label className="font-bold text-[#46574E]">District / Mandi</label>
            <input value={liveQueryDistrict} onChange={(e) => setLiveQueryDistrict(e.target.value)} placeholder="Lucknow, Agra, Kanpur" className="mt-1 w-full rounded-xl border border-[#DCE4DC] bg-white px-3 py-2 font-bold" />
          </div>
          <button onClick={runLiveGoogleMandiSearch} disabled={liveSearchLoading} className="rounded-xl bg-[#0284C7] hover:bg-[#0369A1] py-2.5 text-xs font-extrabold text-white shadow">
            {liveSearchLoading ? 'Searching Live…' : 'Search Live Google Mandi Rate'}
          </button>
          <a
            href={`https://www.google.com/search?q=${encodeURIComponent(`${liveQueryCrop} mandi price ${liveQueryDistrict} ${mlState} today`)}`}
            target="_blank"
            rel="noreferrer"
            className="text-center rounded-xl border border-[#0284C7] bg-[#F0F9FF] hover:bg-[#E0F2FE] py-2.5 text-xs font-extrabold text-[#0369A1]"
          >
            Open Exact Google Search →
          </a>
        </div>
        {liveSearchRes && (
          <div className="mt-4 space-y-3 text-xs">
            <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-extrabold text-[#075985]">
                  {liveSearchRes.consensusRateInr ? `Live Extracted Avg: ${formatInr(liveSearchRes.consensusRateInr)} / q` : 'Live Headlines Loaded'}
                </div>
                <div className="text-[11px] text-[#0369A1]">{liveSearchRes.honestNote}</div>
              </div>
              <StatusBadge variant="info">{liveSearchRes.headlines.length} sources</StatusBadge>
            </div>
            {liveSearchRes.headlines.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {liveSearchRes.headlines.slice(0, 6).map((h, i) => (
                  <a key={i} href={h.link} target="_blank" rel="noreferrer" className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] hover:bg-[#ECFDF5] p-2.5 block">
                    <div className="font-bold text-[#0A2F1F] line-clamp-2">{h.title}</div>
                    <div className="text-[10px] text-[#5B6D62] mt-1 flex justify-between">
                      <span>{h.source}</span>
                      {h.pricesInr.length > 0 && <strong className="text-[#059669]">{h.pricesInr.map((p) => `₹${p}`).join(', ')}</strong>}
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {/* NEW: Real Agmarknet Uploaded Dataset ML Price Predictor */}
      <SectionCard
        title={t('All-India Mandi Price Predictor (Trained on Your Dataset)', 'मंडी भाव अनुमान (आपके असली डेटा पर ट्रेन किया गया)')}
        subtitle={
          mandiOpts
            ? `Trained on ${mandiOpts.rows.toLocaleString('en-IN')} real Agmarknet rows · ${mandiOpts.states.length} States · ${mandiOpts.commodities.length} Commodities (R²_log = 0.787)`
            : 'Loading trained Agmarknet model…'
        }
        right={<StatusBadge variant="good">Ridge Log-Price ML</StatusBadge>}
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end text-xs">
          <div>
            <label className="font-bold text-[#46574E]">{t('State', 'राज्य')}</label>
            <select value={mlState} onChange={(e) => setMlState(e.target.value)} className="mt-1 w-full rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] px-3 py-2 font-bold">
              {(mandiOpts?.states || ['Uttar Pradesh', 'Punjab', 'Maharashtra', 'Madhya Pradesh']).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-bold text-[#46574E]">{t('Commodity', 'फसल / जिंस')}</label>
            <select value={mlCommodity} onChange={(e) => setMlCommodity(e.target.value)} className="mt-1 w-full rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] px-3 py-2 font-bold">
              {(mandiOpts?.commodities || ['Potato', 'Tomato', 'Wheat', 'Onion']).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-bold text-[#46574E]">{t('Market / District', 'मंडी / जिला')}</label>
            <input value={mlMarket} onChange={(e) => setMlMarket(e.target.value)} placeholder="e.g. Agra, Pune, Kanpur" className="mt-1 w-full rounded-xl border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
          </div>
          <button onClick={runMandiPriceMl} className="rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2.5 text-xs font-extrabold text-white shadow">
            {t('Predict Mandi Price', 'मंडी भाव निकालें')}
          </button>
        </div>
        {mlPred && (
          <div className="mt-4 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 flex flex-wrap items-center justify-between gap-4 text-xs tabular-nums">
            <div>
              <div className="text-[10px] font-bold uppercase text-[#065F46]">Predicted Modal Price ({mlCommodity} · {mlState})</div>
              <div className="text-2xl font-extrabold text-[#0A2F1F]">{formatInr(mlPred.predictedModalPriceInr)} / quintal</div>
              <div className="text-[11px] text-[#46574E] mt-0.5">{mlPred.note}</div>
            </div>
            {mlPred.commodityReference && (
              <div className="rounded-xl bg-white border border-[#A7F3D0] px-4 py-2.5 space-y-0.5">
                <div className="text-[10px] font-bold uppercase text-[#065F46]">Dataset Range ({mlPred.commodityReference.count} markets)</div>
                <div>Min: <strong>{formatInr(mlPred.commodityReference.min)}</strong> · Median: <strong>{formatInr(mlPred.commodityReference.median)}</strong> · Max: <strong>{formatInr(mlPred.commodityReference.max)}</strong></div>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {/* Flagship Net Profit Optimizer */}
      <SectionCard
        title="AI Crop-to-Market Profit Optimizer (Wheat Benchmark)"
        subtitle={`True net return for ${quantityQ} quintals across 4 selling channels`}
        right={<StatusBadge variant="good">Best: {winner.channel}</StatusBadge>}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5 text-xs">
          <div>
            <div className="flex justify-between mb-1"><span className="font-bold">Produce Quantity</span><strong className="tabular-nums">{quantityQ} q</strong></div>
            <input type="range" min="10" max="300" step="10" value={quantityQ} onChange={(e) => setQuantityQ(Number(e.target.value))} className="w-full accent-[#14532D]" />
          </div>
          <div>
            <div className="flex justify-between mb-1"><span className="font-bold">Wholesale Distance</span><strong className="tabular-nums">{distanceKm} km</strong></div>
            <input type="range" min="5" max="150" value={distanceKm} onChange={(e) => setDistanceKm(Number(e.target.value))} className="w-full accent-[#D97706]" />
          </div>
          <div>
            <div className="flex justify-between mb-1"><span className="font-bold">Storage Hold Period</span><strong className="tabular-nums">{monthsStored} months</strong></div>
            <input type="range" min="1" max="5" value={monthsStored} onChange={(e) => setMonthsStored(Number(e.target.value))} className="w-full accent-[#0369A1]" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#EFECE3] text-[#4A5A50]">
                <tr>
                  <th className="p-2.5 text-left font-bold">Channel</th>
                  <th className="p-2.5 text-right font-bold">Rate/q</th>
                  <th className="p-2.5 text-right font-bold">Transport + Load</th>
                  <th className="p-2.5 text-right font-bold">Comm. + Store + Q-Ded</th>
                  <th className="p-2.5 text-right font-bold">Net Return</th>
                  <th className="p-2.5 text-right font-bold">Net/q</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE3] tabular-nums">
                {options.map((o, idx) => (
                  <tr key={o.channel} className={idx === 0 ? 'bg-[#E4F2E8]/70 font-semibold' : ''}>
                    <td className="p-2.5">
                      <div className="font-bold text-[#14231B] flex items-center gap-1.5">
                        {idx === 0 && <CheckCircle2 className="h-3.5 w-3.5 text-[#14532D]" />}
                        {o.channel}
                      </div>
                      <div className="text-[10px] text-[#647369]">{o.riskLabel} risk · {o.paymentDays}d pay · {o.confidencePct}% conf</div>
                    </td>
                    <td className="p-2.5 text-right">{formatInr(o.grossPricePerQ)}</td>
                    <td className="p-2.5 text-right text-[#B91C1C]">-{formatInr(o.transportCost + o.loadingCost)}</td>
                    <td className="p-2.5 text-right text-[#B91C1C]">-{formatInr(o.commissionCost + o.storageCost + o.qualityDeduction)}</td>
                    <td className="p-2.5 text-right font-extrabold text-[#14532D]">{formatInr(o.netProfit)}</td>
                    <td className="p-2.5 text-right font-bold">{formatInr(o.netPerQ)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="lg:col-span-4 h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val: number) => formatInr(val)} />
                <Bar dataKey="netProfit" name="Net Profit" fill="#14532D" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </SectionCard>

      {/* Price Forecast & MSP Trend (#82, #84, #87) */}
      <SectionCard title="8-Week Price Forecast vs. MSP Reference (Problems #82, #84 & #87)" subtitle="Wheat modal trend vs. MSP benchmark ₹2,425/q (indicative LSTM/LightGBM curve)">
        <div className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={PRICE_FORECAST_SERIES}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
              <XAxis dataKey="week" tick={{ fontSize: 11 }} />
              <YAxis domain={[2300, 2750]} tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
              <Tooltip formatter={(val: number) => `${formatInr(val)}/q`} />
              <Line type="monotone" dataKey="price" name="Mandi Modal / Forecast" stroke="#14532D" strokeWidth={3} />
              <Line type="monotone" dataKey="msp" name="MSP Safety Net" stroke="#D97706" strokeWidth={2} strokeDasharray="4 4" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>

      {/* Mandi Quotes */}
      <SectionCard
        title="AGMARKNET & e-NAM Structured Mandi Rates"
        subtitle="Sample Uttar Pradesh wholesale market quotes"
        right={
          <div className="flex flex-wrap gap-1.5">
            {(['All', 'Wheat', 'Potato', 'Mustard', 'Mango (Dasheri)'] as const).map((c) => (
              <button
                key={c}
                onClick={() => setCropFilter(c)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold border ${cropFilter === c ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white text-[#4A5A50] border-[#DDD7C8]'}`}
              >
                {c}
              </button>
            ))}
          </div>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {quotes.map((q) => (
            <div key={q.id} className="rounded-xl border border-[#E3DDD0] bg-[#FAF8F3] p-4 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#14532D]" />
                  <span className="text-sm font-bold text-[#14231B]">{q.mandiName}</span>
                  {q.isEnam && <StatusBadge variant="info">e-NAM</StatusBadge>}
                </div>
                <div className="text-xs text-[#647369] mt-0.5">
                  {q.crop} ({q.variety}) · {q.distanceKm} km · Arrivals: {q.arrivalTonnes}t
                </div>
                <div className="text-[11px] text-[#5B6B60] mt-1 tabular-nums">
                  Range: {formatInr(q.minPrice)} – {formatInr(q.maxPrice)}
                </div>
              </div>
              <div className="text-right tabular-nums shrink-0">
                <div className="text-lg font-extrabold text-[#14532D]">{formatInr(q.modalPrice)}/q</div>
                <div className={`text-[11px] font-bold inline-flex items-center gap-0.5 ${q.trendPct >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                  <TrendingUp className="h-3 w-3" /> {q.trendPct >= 0 ? `+${q.trendPct}%` : `${q.trendPct}%`}
                </div>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* State-Wise Price Comparison & Digital Bidding / Auction (Module 13) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard title="State-Wise Wheat Price Comparison" subtitle="Benchmark modal rates across major Indian grain states" className="lg:col-span-6">
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead className="bg-[#ECF1EC] text-[#3F5146]">
                <tr>
                  <th className="p-2.5 text-left">State</th>
                  <th className="p-2.5 text-right">Modal (₹/q)</th>
                  <th className="p-2.5 text-right">vs MSP (₹2,425)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECF1EC]">
                {[
                  { state: 'Uttar Pradesh (Lucknow)', modal: 2480 },
                  { state: 'Punjab (Ludhiana)', modal: 2515 },
                  { state: 'Madhya Pradesh (Indore)', modal: 2620 },
                  { state: 'Haryana (Karnal)', modal: 2495 },
                  { state: 'Rajasthan (Kota)', modal: 2555 },
                ].map((r) => (
                  <tr key={r.state}>
                    <td className="p-2.5 font-bold text-[#0A2F1F]">{r.state}</td>
                    <td className="p-2.5 text-right font-extrabold">{formatInr(r.modal)}</td>
                    <td className="p-2.5 text-right text-[#059669] font-bold">+{formatInr(r.modal - 2425)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title="Digital Bidding / Live e-Auction Lots (SQLite)" subtitle="Real live bids saved in backend/annadata.db" right={<Gavel className="h-5 w-5 text-[#F59E0B]" />} className="lg:col-span-6">
          <div className="space-y-2.5 text-xs">
            <div className="flex gap-2 mb-2">
              <input type="number" value={myBid} onChange={(e) => setMyBid(Number(e.target.value) || 2425)} className="flex-1 rounded-xl border border-[#D4DCD2] bg-white px-3 py-2 font-bold tabular-nums" placeholder="Bid ₹/q" />
              <span className="self-center text-[11px] text-[#5B6D62]">Your Bid ₹/q</span>
            </div>
            {auctions.slice(0, 3).map((a) => (
              <div key={a.id} className="rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-[#0A2F1F]">{a.id} · {a.crop} ({a.quantity_q} q, {a.grade})</div>
                  <div className="text-[#5B6D62] tabular-nums">Highest: <strong className="text-[#059669]">₹{a.highest_bid}/q</strong> ({a.highest_bidder} · {a.bid_count} bids)</div>
                </div>
                <button onClick={() => submitLiveBid(a.id)} className="rounded-lg bg-[#0A2F1F] hover:bg-[#0F472F] px-3 py-1.5 font-bold text-white shrink-0">
                  Bid ₹{myBid}
                </button>
              </div>
            ))}
            {auctionMsg && <div className="text-[#059669] font-bold">{auctionMsg}</div>}
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
