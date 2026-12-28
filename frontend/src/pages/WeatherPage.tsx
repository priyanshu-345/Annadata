import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import {
  BellRing,
  CloudRain,
  CloudSun,
  Compass,
  Droplets,
  ExternalLink,
  Gauge,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sprout,
  Sun,
  Thermometer,
  Volume2,
  Wind,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { UserGpsPicker, useUserGps } from '../components/UserGpsPicker';
import { apiRequest } from '../services/api';
import { fetchLiveWeatherIntel } from '../utils/liveWeather';
import { PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { API_BASE_URL } from '../config/apiBase';

interface WeatherIntel {
  source: string;
  timezone: string;
  elevationM: number;
  lat: number;
  lng: number;
  crop: string;
  current: {
    tempC: number;
    feelsLikeC: number;
    humidityPct: number;
    precipitationMm: number;
    cloudCoverPct: number;
    pressureHpa: number;
    windKmh: number;
    windGustsKmh: number;
    windDirDeg: number;
    windDirLabel: string;
    wmoCode: number;
    condition: string;
    driftRisk: string;
    observedAt: string;
  };
  days: Array<{
    date: string;
    day: string;
    wmoCode: number;
    condition: string;
    tempMax: number;
    tempMin: number;
    rainMm: number;
    rainProb: number;
    humidity: number;
    windKmh: number;
    gustsKmh: number;
    uvMax: number;
    et0Mm: number;
    sunrise: string;
    sunset: string;
    alert: string;
  }>;
  hourly48: Array<{
    time: string;
    label: string;
    hour: string;
    tempC: number;
    humidityPct: number;
    dewPointC: number;
    rainProb: number;
    rainMm: number;
    windKmh: number;
    sprayStatus: 'Ideal' | 'Caution' | 'Hold';
    sprayReason: string;
  }>;
  summary: {
    rain7dMm: number;
    rain15dMm: number;
    min7dC: number;
    max7dC: number;
    maxGust7d: number;
    highRhHours48h: number;
  };
  alerts: Array<{
    id: string;
    title: string;
    level: string;
    variant: 'good' | 'warn' | 'risk';
    metric: string;
    action: string;
  }>;
  irrigationPlan: {
    action: string;
    bestWindow: string;
    rainNext3dMm: number;
    et0Next3dMm: number;
    reason: string;
  };
  bestSprayWindows: Array<{ start: string; end: string; avgWind: number; avgTemp: number }>;
  idealSprayHours48: number;
  farmingSuggestions: string[];
}

export const WeatherPage: React.FC = () => {
  const { activeFarm, t } = useApp();
  const { isAuthenticated } = useAuth();
  const { userGps, setUserGps } = useUserGps();

  const [showGpsPicker, setShowGpsPicker] = useState(false);
  const [selectedCrop, setSelectedCrop] = useState<string>(activeFarm.currentCrop || 'Wheat');
  const [intel, setIntel] = useState<WeatherIntel | null>(null);
  const [ensemble, setEnsemble] = useState<{
    source: string;
    models: string[];
    avgTempSpreadC: number | null;
    overallAgreementPct: number;
    confidenceLevel: string;
    days: Array<{ date: string; ecmwfMaxC: number | null; gfsMaxC: number | null; iconMaxC: number | null; consensusMaxC: number; tempSpreadC: number; consensusRainMm: number; rainRangeMm: string; agreementPct: number }>;
    honestNote: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastUpdatedClock, setLastUpdatedClock] = useState<string>('');
  const [rangeDays, setRangeDays] = useState<7 | 15>(7);
  const [tab, setTab] = useState<'overview' | 'hourly' | 'spray_irr' | 'alerts'>('overview');

  // Custom Alert Thresholds (persisted in SQLite when logged in)
  const [channel, setChannel] = useState<'voice' | 'sms' | 'push'>('voice');
  const [enabled, setEnabled] = useState(true);
  const [frostC, setFrostC] = useState(6);
  const [heatC, setHeatC] = useState(38);
  const [rainAlertMm, setRainAlertMm] = useState(15);
  const [prefMsg, setPrefMsg] = useState<string | null>(null);

  const loadWeather = async (lat?: number, lng?: number, fC = frostC, hC = heatC, crop = selectedCrop) => {
    const useLat = lat ?? userGps?.lat;
    const useLng = lng ?? userGps?.lng;
    if (useLat === undefined || useLng === undefined) return;
    setLoading(true);
    try {
      const data = await fetchLiveWeatherIntel(useLat, useLng, crop, activeFarm.soil.moisture, fC, hC);
      if (data?.current) {
        setIntel(data as WeatherIntel);
        setLastUpdatedClock(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
      fetch(`${API_BASE_URL}/api/weather/ensemble?lat=${useLat}&lng=${useLng}&_t=${Date.now()}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (d) setEnsemble(d); })
        .catch(() => {});
    } catch {
      // Keep last known honest state
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!userGps) {
      setIntel(null);
      return;
    }
    loadWeather(userGps.lat, userGps.lng, frostC, heatC, selectedCrop);
    // Real-time auto-refresh every 2 minutes!
    const id = window.setInterval(() => {
      loadWeather(userGps.lat, userGps.lng, frostC, heatC, selectedCrop);
    }, 120_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userGps?.lat, userGps?.lng, selectedCrop, activeFarm.soil.moisture]);

  useEffect(() => {
    if (!isAuthenticated) return;
    apiRequest<{ channel: 'voice' | 'sms' | 'push'; enabled: boolean; frostThresholdC: number; heatThresholdC: number; rainAlertMm: number }>('/weather/preferences')
      .then((p) => {
        setChannel(p.channel);
        setEnabled(p.enabled);
        setFrostC(p.frostThresholdC);
        setHeatC(p.heatThresholdC);
        setRainAlertMm(p.rainAlertMm);
      })
      .catch(() => {});
  }, [isAuthenticated]);

  const savePreferences = async () => {
    setPrefMsg(null);
    if (isAuthenticated) {
      try {
        await apiRequest('/weather/preferences', {
          method: 'POST',
          body: JSON.stringify({ channel, enabled, frostThresholdC: frostC, heatThresholdC: heatC, rainAlertMm }),
        });
        setPrefMsg('Alert preferences & thresholds saved to SQLite! Refreshing live alerts...');
        loadWeather(userGps?.lat, userGps?.lng, frostC, heatC, selectedCrop);
        return;
      } catch {}
    }
    setPrefMsg('Thresholds applied locally (sign in to save preferences in SQLite).');
    loadWeather(userGps?.lat, userGps?.lng, frostC, heatC, selectedCrop);
  };

  const playVoiceAlert = () => {
    if (!intel || !userGps) return;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const topAlert = intel.alerts.find((a) => a.variant !== 'good');
        const text = `Live weather update for ${userGps.label}. Current temperature ${intel.current.tempC} degrees Celsius, ${intel.current.condition}, humidity ${intel.current.humidityPct} percent, wind ${intel.current.windKmh} kilometers per hour from ${intel.current.windDirLabel}. Next 7 days rain total is ${intel.summary.rain7dMm} millimeters. Irrigation advice: ${intel.irrigationPlan.action}. ${topAlert ? `Alert: ${topAlert.title}. ${topAlert.action}` : 'No severe weather warnings.'}`;
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-IN';
        u.rate = 0.95;
        window.speechSynthesis.speak(u);
      }
    } catch {}
  };

  const visibleDays = intel ? (rangeDays === 7 ? intel.days.slice(0, 7) : intel.days) : [];
  const hourlyChart = intel ? intel.hourly48.filter((_, i) => i % 2 === 0) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="GPS-Based Weather Prediction & Farming Intelligence"
        title={t('Live Weather Intelligence & Farm Alerts', 'आपके GPS का ताज़ा मौसम और कृषि सलाह')}
        subtitle={
          userGps
            ? `Real-time prediction, 7 & 15-day rain, storm/frost/heat alerts, irrigation timing & safe spray windows for ${userGps.label}.`
            : 'Choose your exact GPS location first — no fake location is loaded automatically.'
        }
        actions={
          userGps && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowGpsPicker((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#DCE4DC] hover:border-[#059669] px-3 py-2 text-xs font-bold text-[#0A2F1F]"
              >
                <MapPin className="h-3.5 w-3.5 text-[#059669]" /> {showGpsPicker ? 'Hide GPS' : 'Change GPS'}
              </button>
              <button onClick={() => loadWeather()} className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#DCE4DC] hover:border-[#059669] px-3 py-2 text-xs font-bold text-[#0A2F1F]">
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
              <button onClick={playVoiceAlert} disabled={!intel} className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] disabled:opacity-50 px-4 py-2 text-xs font-bold text-white shadow">
                <Volume2 className="h-4 w-4" /> Voice Alert
              </button>
            </div>
          )
        }
      />

      {/* User-Controlled GPS Picker (Mandatory before loading weather) */}
      {(!userGps || showGpsPicker) && (
        <UserGpsPicker
          value={userGps}
          onSelect={(loc) => {
            setUserGps(loc);
            setShowGpsPicker(false);
          }}
          onClear={() => {
            setUserGps(null);
            setIntel(null);
          }}
          title={!userGps ? 'Step 1: Choose Your Exact GPS Location for Live Weather' : 'Change Weather GPS Location'}
          subtitle="Apna exact location khud chunein (Use My Live GPS, Village/City Search, ya Google Maps Lat/Lng) — fir usi jagah ka 15-din ka mausam aur spray/sinchai alerts milega."
        />
      )}

      {!userGps ? (
        <div className="rounded-2xl border border-dashed border-[#BAE6FD] bg-[#F0F9FF] p-8 text-center space-y-2">
          <CloudSun className="h-9 w-9 text-[#0284C7] mx-auto" />
          <div className="text-sm font-extrabold text-[#0A2F1F]">No GPS Selected Yet</div>
          <p className="text-xs text-[#46574E] max-w-md mx-auto">
            Hum apne se koi location (Malihabad ya default city) load nahi kar rahe hain. Upar apna GPS select karein aur live 15-din ka mausam, baarish, पाला/heatwave alert aur spray timing dekhein.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#DCE4DC] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <MapPin className="h-4 w-4 text-[#059669]" />
            <strong className="text-[#0A2F1F]">{userGps.label}</strong>
            <code className="bg-[#F4F7F4] px-2 py-0.5 rounded border border-[#DCE4DC] tabular-nums">
              {userGps.lat.toFixed(5)}°N, {userGps.lng.toFixed(5)}°E
            </code>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${userGps.lat},${userGps.lng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-bold text-[#0369A1] hover:underline"
            >
              Verify on Map <ExternalLink className="h-3 w-3" />
            </a>
          </div>
            <div className="flex items-center gap-2">
              <label className="font-bold text-[#46574E]">{t('Crop Advisory:', 'फसल सलाह:')}</label>
            <select
              value={selectedCrop}
              onChange={(e) => setSelectedCrop(e.target.value)}
              className="rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-1.5 font-bold text-[#0A2F1F]"
            >
              {['Wheat', 'Mustard', 'Potato', 'Maize', 'Rice (Paddy)', 'Sugarcane', 'Tomato', 'Onion'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            {intel?.source && <StatusBadge variant="good">{intel.source}</StatusBadge>}
          </div>
        </div>
      )}

      {/* 44. Live Current Weather KPIs */}
      {userGps && loading && !intel && (
        <div className="rounded-2xl border border-[#DCE4DC] bg-white p-8 text-center text-xs font-bold text-[#46574E]">
          Fetching real-time weather prediction for {userGps.label}…
        </div>
      )}

      {intel && (
        <>
          <div className="rounded-2xl bg-[#0D2419] text-white p-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 items-center">
            <div className="col-span-2 md:col-span-1 lg:col-span-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#94C9A9]">
                <CloudSun className="h-4 w-4 text-[#FBBF24]" />
                <span>LIVE · {userGps?.label || 'Selected GPS'}</span>
              </div>
              <div className="mt-1 flex items-baseline gap-2.5 tabular-nums">
                <span className="text-4xl font-extrabold">{intel.current.tempC}°C</span>
                <span className="text-xs text-[#B7C9BE]">Feels {intel.current.feelsLikeC}°C</span>
              </div>
              <div className="text-sm font-bold text-[#FBBF24] mt-0.5">{intel.current.condition}</div>
              <div className="text-[10px] text-[#94C9A9] mt-0.5">
                Observed: {intel.current.observedAt.replace('T', ' ')} · Elev {intel.elevationM} m · Source: {intel.source}
                {lastUpdatedClock ? ` · Synced ${lastUpdatedClock}` : ''}
              </div>
            </div>
            <div className="text-xs">
              <div className="text-[#94C9A9] flex items-center gap-1"><Droplets className="h-3.5 w-3.5" /> Humidity</div>
              <div className="text-xl font-extrabold tabular-nums mt-0.5">{intel.current.humidityPct}%</div>
              <div className="text-[10px] text-[#B7C9BE]">Cloud {intel.current.cloudCoverPct}%</div>
            </div>
            <div className="text-xs">
              <div className="text-[#94C9A9] flex items-center gap-1"><CloudRain className="h-3.5 w-3.5" /> Precip / 7d</div>
              <div className="text-xl font-extrabold tabular-nums mt-0.5">{intel.current.precipitationMm} mm</div>
              <div className="text-[10px] text-[#B7C9BE]">7d total: {intel.summary.rain7dMm} mm</div>
            </div>
            <div className="text-xs">
              <div className="text-[#94C9A9] flex items-center gap-1"><Wind className="h-3.5 w-3.5" /> Wind & Gusts</div>
              <div className="text-xl font-extrabold tabular-nums mt-0.5">{intel.current.windKmh} km/h</div>
              <div className="text-[10px] text-[#B7C9BE] flex items-center gap-1"><Compass className="h-3 w-3" /> {intel.current.windDirLabel} · Gust {intel.current.windGustsKmh}</div>
            </div>
            <div className="text-xs">
              <div className="text-[#94C9A9] flex items-center gap-1"><Gauge className="h-3.5 w-3.5" /> Pressure / Drift</div>
              <div className="text-xl font-extrabold tabular-nums mt-0.5">{intel.current.pressureHpa} hPa</div>
              <div className="text-[10px] text-emerald-300 font-bold">{intel.current.driftRisk}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCard label="47. 7d / 15d Rain" value={`${intel.summary.rain7dMm} / ${intel.summary.rain15dMm} mm`} hint="Cumulative precipitation" icon={<CloudRain className="h-4 w-4" />} tone="sky" />
            <StatCard label="48. 7d Temp Band" value={`${intel.summary.min7dC}° – ${intel.summary.max7dC}°C`} hint="Min night / Max day" icon={<Thermometer className="h-4 w-4" />} tone="amber" />
            <StatCard label="50. Peak Gust (7d)" value={`${intel.summary.maxGust7d} km/h`} hint="Spray drift threshold 15 km/h" icon={<Wind className="h-4 w-4" />} tone="default" />
            <StatCard label="56. Ideal Spray Hrs" value={`${intel.idealSprayHours48} / 48 hrs`} hint="Calm, dry & safe temp" icon={<Sun className="h-4 w-4" />} tone="green" />
            <StatCard label="Ensemble Consensus" value={ensemble && ensemble.days.length > 0 ? `${ensemble.overallAgreementPct}%` : '—'} hint={ensemble ? `${ensemble.confidenceLevel} · ±${ensemble.avgTempSpreadC ?? '?'}°C spread` : 'ECMWF + GFS + ICON'} tone={ensemble && ensemble.overallAgreementPct >= 80 ? 'green' : 'amber'} />
          </div>

          {ensemble && ensemble.days.length > 0 && (
            <SectionCard
              title="Real-Time 3-Model Weather Consensus (ECMWF + GFS + ICON)"
              subtitle="Cross-checks 3 independent global weather satellites/models to maximize forecast reliability"
              right={<StatusBadge variant={ensemble.confidenceLevel === 'High' ? 'good' : 'warn'}>{ensemble.confidenceLevel} Confidence ({ensemble.overallAgreementPct}% agree)</StatusBadge>}
            >
              <div className="overflow-x-auto text-xs tabular-nums">
                <table className="w-full">
                  <thead className="bg-[#ECF1EC] text-[#3F5146]">
                    <tr>
                      <th className="p-2 text-left">Date</th>
                      <th className="p-2 text-right">ECMWF Max</th>
                      <th className="p-2 text-right">GFS Max</th>
                      <th className="p-2 text-right">ICON Max</th>
                      <th className="p-2 text-right">Consensus</th>
                      <th className="p-2 text-right">Rain Range</th>
                      <th className="p-2 text-right">Agreement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECF1EC]">
                    {ensemble.days.map((d) => (
                      <tr key={d.date}>
                        <td className="p-2 font-bold text-[#0A2F1F]">{d.date}</td>
                        <td className="p-2 text-right">{d.ecmwfMaxC ?? '—'}°C</td>
                        <td className="p-2 text-right">{d.gfsMaxC ?? '—'}°C</td>
                        <td className="p-2 text-right">{d.iconMaxC ?? '—'}°C</td>
                        <td className="p-2 text-right font-extrabold text-[#059669]">{d.consensusMaxC}°C</td>
                        <td className="p-2 text-right">{d.rainRangeMm} mm</td>
                        <td className="p-2 text-right"><StatusBadge variant={d.agreementPct >= 80 ? 'good' : 'warn'}>{d.agreementPct}%</StatusBadge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[10px] text-[#5B6D62]">{ensemble.honestNote}</p>
            </SectionCard>
          )}

          {/* Feature Tabs */}
          <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 border border-[#DCE4DC] shadow-sm">
            {[
              { id: 'overview', label: '45–46 · 7d & 15d Forecast' },
              { id: 'hourly', label: '47–50 · 48h Rain, Temp, RH & Wind' },
              { id: 'spray_irr', label: '54–56 · Suggestions, Irrigation & Spray' },
              { id: 'alerts', label: '51–53 · Storm, Frost & Heat Alerts' },
            ].map((tb) => (
              <button
                key={tb.id}
                onClick={() => setTab(tb.id as typeof tab)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${tab === tb.id ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'}`}
              >
                {tb.label}
              </button>
            ))}
          </div>

          {/* TAB 1: 7-Day & 15-Day Forecast */}
          {tab === 'overview' && (
            <div className="space-y-5">
              <SectionCard
                title={`${rangeDays}-Day Temperature & Rainfall Forecast`}
                subtitle={`Real Open-Meteo daily outlook · ${userGps?.label || 'Selected GPS'}`}
                right={
                  <div className="flex rounded-xl bg-[#ECF1EC] p-1">
                    <button onClick={() => setRangeDays(7)} className={`rounded-lg px-3 py-1 text-xs font-bold ${rangeDays === 7 ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}>45. 7 Days</button>
                    <button onClick={() => setRangeDays(15)} className={`rounded-lg px-3 py-1 text-xs font-bold ${rangeDays === 15 ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}>46. 15 Days</button>
                  </div>
                }
              >
                <div className="h-[290px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={visibleDays}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
                      <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="left" tick={{ fontSize: 11 }} unit="°C" />
                      <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} unit="mm" />
                      <Tooltip />
                      <Bar yAxisId="right" dataKey="rainMm" name="Rain (mm)" fill="#0369A1" radius={[6, 6, 0, 0]} />
                      <Line yAxisId="left" type="monotone" dataKey="tempMax" name="Max °C" stroke="#D97706" strokeWidth={2.5} />
                      <Line yAxisId="left" type="monotone" dataKey="tempMin" name="Min °C" stroke="#14532D" strokeWidth={2.5} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </SectionCard>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7 gap-3">
                {visibleDays.map((d) => (
                  <div key={d.date} className="card-surface p-3 text-center space-y-1">
                    <div className="text-xs font-extrabold text-[#0A2F1F]">{d.day}</div>
                    <div className="text-[10px] font-semibold text-[#5B6D62] truncate">{d.condition}</div>
                    <div className="text-sm font-extrabold text-[#14231B] tabular-nums">{d.tempMax}° / {d.tempMin}°</div>
                    <div className="text-[11px] font-bold text-[#0369A1] tabular-nums">{d.rainProb}% · {d.rainMm} mm</div>
                    <div className="text-[10px] text-[#647369]">RH {d.humidity}% · {d.windKmh} km/h</div>
                    <div className="text-[10px] text-[#7C8B81]">UV {d.uvMax} · ET₀ {d.et0Mm}</div>
                    <div className="text-[9px] text-[#7C8B81]">☀ {d.sunrise} / {d.sunset}</div>
                    <StatusBadge variant={d.alert === 'Storm Alert' || d.alert === 'Spray Hold' ? 'risk' : d.alert === 'Frost Watch' || d.alert === 'Heatwave' ? 'warn' : 'good'}>
                      {d.alert}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: 48h Hourly Monitoring (#47–#50) */}
          {tab === 'hourly' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <SectionCard title="47. Rainfall Prediction (Next 48 Hours)" subtitle="Rain probability (%) & precipitation volume (mm)">
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hourlyChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
                      <XAxis dataKey="label" tick={{ fontSize: 9 }} interval={2} />
                      <YAxis tick={{ fontSize: 10 }} unit="%" />
                      <Tooltip />
                      <Bar dataKey="rainProb" name="Rain Prob %" fill="#0369A1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </SectionCard>

              <SectionCard title="48. Temperature & Dew Point (Next 48h)" subtitle="Track thermal swing & overnight cooling">
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={hourlyChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
                      <XAxis dataKey="label" tick={{ fontSize: 9 }} interval={2} />
                      <YAxis tick={{ fontSize: 10 }} unit="°C" />
                      <Tooltip />
                      <Line type="monotone" dataKey="tempC" name="Temp °C" stroke="#D97706" strokeWidth={2.5} dot={false} />
                      <Line type="monotone" dataKey="dewPointC" name="Dew Point °C" stroke="#0369A1" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </SectionCard>

              <SectionCard title="49. Humidity Monitoring (Next 48h)" subtitle={`${intel.summary.highRhHours48h} hrs ≥82% RH (blight/mildew leaf-wetness risk)`}>
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={hourlyChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
                      <XAxis dataKey="label" tick={{ fontSize: 9 }} interval={2} />
                      <YAxis tick={{ fontSize: 10 }} unit="%" domain={[0, 100]} />
                      <Tooltip />
                      <ReferenceLine y={82} stroke="#B91C1C" strokeDasharray="4 4" label={{ value: '82% Fungal Risk', fontSize: 10, fill: '#B91C1C' }} />
                      <Area type="monotone" dataKey="humidityPct" name="Humidity %" stroke="#059669" fill="#059669" fillOpacity={0.2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </SectionCard>

              <SectionCard title="50. Wind Speed & Drift Monitor (Next 48h)" subtitle="Red dashed line = 15 km/h unsafe spraying threshold">
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={hourlyChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
                      <XAxis dataKey="label" tick={{ fontSize: 9 }} interval={2} />
                      <YAxis tick={{ fontSize: 10 }} unit=" km/h" />
                      <Tooltip />
                      <ReferenceLine y={15} stroke="#B91C1C" strokeDasharray="4 4" label={{ value: '15 km/h Drift Limit', fontSize: 10, fill: '#B91C1C' }} />
                      <Line type="monotone" dataKey="windKmh" name="Wind km/h" stroke="#14532D" strokeWidth={2.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </SectionCard>
            </div>
          )}

          {/* TAB 3: Suggestions, Best Time for Irrigation & Spraying (#54–#56) */}
          {tab === 'spray_irr' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <SectionCard title="55. Best Time for Irrigation (ET₀ + Rain + Moisture)" subtitle={`Linked to ${activeFarm.name} (${activeFarm.soil.moisture}% moisture)`} right={<Droplets className="h-5 w-5 text-[#0369A1]" />}>
                  <div className="rounded-2xl bg-[#0D2419] text-white p-5 space-y-2 text-xs">
                    <div className="text-[11px] uppercase font-bold text-[#94C9A9]">Recommendation</div>
                    <div className="text-xl font-extrabold text-[#FBBF24]">{intel.irrigationPlan.action}</div>
                    <div className="text-emerald-300 font-bold">Best Slot: {intel.irrigationPlan.bestWindow}</div>
                    <p className="text-[#D4E2DA]">{intel.irrigationPlan.reason}</p>
                    <div className="grid grid-cols-2 gap-2 pt-2 tabular-nums">
                      <div className="rounded-lg bg-white/10 p-2.5"><div>Next 72h Rain</div><strong className="text-sm">{intel.irrigationPlan.rainNext3dMm} mm</strong></div>
                      <div className="rounded-lg bg-white/10 p-2.5"><div>3-Day FAO ET₀</div><strong className="text-sm">{intel.irrigationPlan.et0Next3dMm} mm</strong></div>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard title="54. Weather-Based Farming Suggestions" subtitle={`Tailored for active crop: ${activeFarm.currentCrop}`} right={<Sprout className="h-5 w-5 text-[#059669]" />}>
                  <div className="space-y-2.5 text-xs">
                    {intel.farmingSuggestions.map((sg, i) => (
                      <div key={i} className="rounded-xl bg-[#E4F2E8]/60 border border-[#C6E6CE] p-3 font-semibold text-[#14231B]">
                        • {sg}
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>

              <SectionCard title="56. Best Time for Spraying (Next 48h Window Matrix)" subtitle="Evaluates rain wash-off, wind drift (<10 Ideal / 10–15 Caution / >15 Hold), temp & humidity">
                {intel.bestSprayWindows.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4 text-xs">
                    {intel.bestSprayWindows.map((w, i) => (
                      <div key={i} className="rounded-xl bg-[#E4F2E8] border border-[#C6E6CE] p-3">
                        <div className="text-[10px] font-bold uppercase text-[#14532D]">Best Window #{i + 1}</div>
                        <div className="font-extrabold text-[#0A2F1F] mt-0.5">{w.start} → {w.end}</div>
                        <div className="text-[11px] text-[#1E6B3E]">Wind ~{w.avgWind} km/h · {w.avgTemp}°C</div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2 text-[11px]">
                  {intel.hourly48.slice(0, 32).map((h) => (
                    <div
                      key={h.time}
                      title={h.sprayReason}
                      className={`rounded-lg border p-2 text-center ${
                        h.sprayStatus === 'Ideal'
                          ? 'bg-[#E4F2E8] border-[#86EFAC] text-[#14532D]'
                          : h.sprayStatus === 'Caution'
                          ? 'bg-[#FEF3C7] border-[#FCD34D] text-[#92400E]'
                          : 'bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B]'
                      }`}
                    >
                      <div className="font-bold">{h.label}</div>
                      <div className="font-extrabold">{h.sprayStatus}</div>
                      <div className="text-[10px] opacity-85">{h.windKmh}km/h · {h.rainProb}%</div>
                    </div>
                  ))}
                </div>
              </SectionCard>
            </div>
          )}

          {/* TAB 4: Storm, Frost & Heatwave Alerts + SQLite Preferences (#51–#53) */}
          {tab === 'alerts' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 space-y-3">
                {intel.alerts.map((al) => (
                  <div key={al.id} className="card-surface p-4 flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <ShieldAlert className={`h-4 w-4 ${al.variant === 'risk' ? 'text-[#B91C1C]' : al.variant === 'warn' ? 'text-[#B45309]' : 'text-[#14532D]'}`} />
                        <strong className="text-sm text-[#0A2F1F]">{al.title}</strong>
                      </div>
                      <div className="text-xs font-bold text-[#5B6D62] mt-1">{al.metric}</div>
                      <div className="text-xs text-[#14231B] mt-1">{al.action}</div>
                    </div>
                    <StatusBadge variant={al.variant}>{al.level}</StatusBadge>
                  </div>
                ))}
              </div>

              <SectionCard title="Custom Alert Thresholds & Channel" subtitle="Persisted to SQLite when signed in" right={<BellRing className="h-5 w-5 text-[#14532D]" />} className="lg:col-span-5">
                <div className="space-y-3 text-xs">
                  <div className="flex gap-2">
                    {(['voice', 'sms', 'push'] as const).map((ch) => (
                      <button key={ch} onClick={() => setChannel(ch)} className={`flex-1 rounded-lg py-2 font-bold uppercase border ${channel === ch ? 'bg-[#0A2F1F] text-white' : 'bg-white border-[#DCE4DC]'}`}>
                        {ch}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div><label className="font-bold">Frost ≤ °C</label><input type="number" value={frostC} onChange={(e) => setFrostC(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold" /></div>
                    <div><label className="font-bold">Heat ≥ °C</label><input type="number" value={heatC} onChange={(e) => setHeatC(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold" /></div>
                    <div><label className="font-bold">Rain ≥ mm</label><input type="number" value={rainAlertMm} onChange={(e) => setRainAlertMm(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold" /></div>
                  </div>
                  <label className="flex items-center justify-between rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-3 cursor-pointer">
                    <span className="font-bold">Enable Automated Weather Alerts</span>
                    <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4 accent-[#059669]" />
                  </label>
                  <button onClick={savePreferences} className="w-full rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2.5 text-white font-bold">
                    Save Thresholds & Re-Evaluate Alerts
                  </button>
                  {prefMsg && <div className="text-[11px] font-semibold text-[#14532D]">{prefMsg}</div>}
                </div>
              </SectionCard>
            </div>
          )}
        </>
      )}
    </div>
  );
};
