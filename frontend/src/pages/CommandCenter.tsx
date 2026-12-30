import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  Bug,
  Camera,
  CloudSun,
  Crosshair,
  Droplets,
  FlaskConical,
  Globe2,
  Leaf,
  MapPin,
  Mic,
  RefreshCw,
  Ruler,
  ScanLine,
  Search,
  ShoppingBag,
  Sprout,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useUserGps } from '../components/UserGpsPicker';
import { fetchLiveWeatherIntel, LiveWeatherBrief, toBrief } from '../utils/liveWeather';
import { analyzeSoil, optimizeMarketChannels } from '../engines/aiEngines';
import { formatInr, StatCard } from '../components/ui';

const LazyHomeAgri3dBg = lazy(() =>
  import('../components/HomeAgri3dBg').then((m) => ({ default: m.HomeAgri3dBg }))
);

interface ToolCard {
  path: string;
  title: string;
  titleHi: string;
  sub: string;
  subHi: string;
  keywords: string;
  category: 'farm' | 'grow' | 'sell' | 'help';
  icon: React.FC<{ className?: string }>;
  color: string;
}

const ALL_TOOLS: ToolCard[] = [
  { path: '/view', title: '3D Khet View', titleHi: '3D खेत देखें', sub: 'GPS map & 3D farm', subHi: 'मैप और 3D खेत', keywords: '3d map satellite gps khet', category: 'farm', icon: Box, color: 'bg-[#0284C7]' },
  { path: '/land-measurer', title: 'Measure Bigha', titleHi: 'खेत नापें (बीघा)', sub: 'UP Pucca & Kachha', subHi: 'UP पक्का व कच्चा बीघा', keywords: 'measure bigha pucca kachha acre distance naap', category: 'farm', icon: Ruler, color: 'bg-[#059669]' },
  { path: '/geopulse', title: 'Walk & Track', titleHi: 'चलकर दूरी नापें', sub: 'Steps, Pucca & Kachha', subHi: 'कदम, पक्का व कच्चा', keywords: 'geopulse walk steps distance track', category: 'farm', icon: MapPin, color: 'bg-[#0F766E]' },
  { path: '/soil', title: 'Soil Test', titleHi: 'मिट्टी जाँच', sub: 'Photo & NPK check', subHi: 'फ़ोटो और NPK जाँच', keywords: 'soil mitti npk ph khad', category: 'farm', icon: FlaskConical, color: 'bg-[#14532D]' },
  { path: '/dairy', title: 'Dairy & Cattle', titleHi: 'डेयरी व पशु', sub: 'Milk, health & feed', subHi: 'दूध, सेहत व चारा', keywords: 'dairy cow buffalo cattle milk health feed', category: 'farm', icon: Droplets, color: 'bg-[#0E7490]' },
  { path: '/farm-profile', title: 'My Plots', titleHi: 'मेरे खेत', sub: 'Saved farm records', subHi: 'सहेजे हुए खेत', keywords: 'profile farm plot history', category: 'farm', icon: MapPin, color: 'bg-[#0A2F1F]' },

  { path: '/crop-doctor', title: 'Disease Scan', titleHi: 'रोग पहचानें', sub: 'Leaf camera AI', subHi: 'पत्ती फ़ोटो से इलाज', keywords: 'disease rog leaf camera scan', category: 'grow', icon: Bug, color: 'bg-[#DC2626]' },
  { path: '/weather', title: 'Live Weather', titleHi: 'ताज़ा मौसम', sub: 'Rain & spray alerts', subHi: 'बारिश व हवा अलर्ट', keywords: 'weather mausam rain barish', category: 'grow', icon: CloudSun, color: 'bg-[#0369A1]' },
  { path: '/crop-planner', title: 'Best Crop', titleHi: 'सही फसल', sub: 'Top profit picks', subHi: 'ज़्यादा मुनाफ़े वाली फसल', keywords: 'crop plan fasal profit', category: 'grow', icon: Sprout, color: 'bg-[#059669]' },
  { path: '/seeds-fertilizer', title: 'Khad & Seeds', titleHi: 'खाद व बीज', sub: 'Bag & dose calc', subHi: 'बोरी व मात्रा हिसाब', keywords: 'seed beej khad urea dap', category: 'grow', icon: Leaf, color: 'bg-[#15803D]' },
  { path: '/pest-weed', title: 'Pest & Weed', titleHi: 'कीट व घास', sub: 'Safe control tips', subHi: 'रोकथाम के उपाय', keywords: 'pest keeda weed ghas', category: 'grow', icon: ScanLine, color: 'bg-[#D97706]' },
  { path: '/irrigation', title: 'Irrigation', titleHi: 'सिंचाई समय', sub: 'When to water', subHi: 'कब दें पानी', keywords: 'water paani sinchai drip', category: 'grow', icon: Droplets, color: 'bg-[#0284C7]' },

  { path: '/bori-counter', title: 'Bori Counter', titleHi: 'बोरी गिनें', sub: 'Live sack camera', subHi: 'कैमरा से गिनती', keywords: 'bori sack bag count', category: 'sell', icon: Camera, color: 'bg-[#B45309]' },
  { path: '/quality-grading', title: 'Quality Grade', titleHi: 'क्वालिटी ग्रेड', sub: 'Grade, QR & buyers', subHi: 'ग्रेड, QR व खरीदार', keywords: 'quality grade tomato potato mango buyer qr', category: 'sell', icon: ScanLine, color: 'bg-[#059669]' },
  { path: '/mandi', title: 'Mandi Prices', titleHi: 'मंडी भाव', sub: 'MSP & net profit', subHi: 'आज का भाव व कमाई', keywords: 'mandi price bhav msp', category: 'sell', icon: Store, color: 'bg-[#0A2F1F]' },
  { path: '/veridian-trace', title: 'Herb QR Trace', titleHi: 'जड़ी-बूटी QR', sub: 'Batch & GPS tag', subHi: 'बैच व जियोटैग QR', keywords: 'veridian herb qr tulsi ashwagandha', category: 'sell', icon: Globe2, color: 'bg-[#0369A1]' },
  { path: '/export', title: 'Export & QR', titleHi: 'निर्यात QR', sub: 'Batch passport', subHi: 'निर्यात पहचान कार्ड', keywords: 'export import qr', category: 'sell', icon: Globe2, color: 'bg-[#0F766E]' },

  { path: '/anumaan', title: 'Anumaan Hub', titleHi: 'अनुमान पोर्टल', sub: 'Fruits, steps & voice', subHi: 'फल, कदम व वॉइस AI', keywords: 'anumaan fruit mango apple lemon call voice', category: 'help', icon: Box, color: 'bg-[#4338CA]' },
  { path: '/assistant', title: 'Ask AI (Voice)', titleHi: 'बोलकर पूछें', sub: 'Hindi voice helper', subHi: 'आवाज़ से सलाह लें', keywords: 'ai voice assistant hindi help', category: 'help', icon: Mic, color: 'bg-[#D97706]' },
  { path: '/vendors', title: 'Live Vendors', titleHi: 'विक्रेता जोड़ें', sub: 'Invite & live chat', subHi: 'सीधा संपर्क व चैट', keywords: 'vendor buyer dealer chat', category: 'help', icon: Store, color: 'bg-[#14532D]' },
  { path: '/inputs', title: 'Agri Store', titleHi: 'खाद दुकान', sub: 'Buy seeds online', subHi: 'ऑनलाइन खरीदें', keywords: 'shop store buy online', category: 'help', icon: ShoppingBag, color: 'bg-[#059669]' },
];

const CATEGORIES: Array<{ id: ToolCard['category']; label: string; labelHi: string }> = [
  { id: 'farm', label: 'My Farm & Dairy', labelHi: 'मेरा खेत और डेयरी' },
  { id: 'grow', label: 'Crop & Weather', labelHi: 'फसल और मौसम' },
  { id: 'sell', label: 'Harvest & Mandi', labelHi: 'कटाई और मंडी' },
  { id: 'help', label: 'AI Help & Shop', labelHi: 'AI मदद और दुकान' },
];

export const CommandCenter: React.FC = () => {
  const { activeFarm, ledger, t } = useApp();
  const { userGps, setUserGps } = useUserGps();
  const [search, setSearch] = useState('');
  const [mount3dBg, setMount3dBg] = useState(false);
  const [liveWx, setLiveWx] = useState<LiveWeatherBrief | null>(null);
  const [wxLoading, setWxLoading] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);

  useEffect(() => {
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
    const cic = (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
    if (ric) {
      const id = ric(() => setMount3dBg(true), { timeout: 1200 });
      return () => { if (cic) cic(id); };
    }
    const timer = window.setTimeout(() => setMount3dBg(true), 450);
    return () => window.clearTimeout(timer);
  }, []);

  const refreshHomeWeather = React.useCallback(async (lat?: number, lng?: number) => {
    const useLat = lat ?? userGps?.lat;
    const useLng = lng ?? userGps?.lng;
    if (useLat === undefined || useLng === undefined) return;
    setWxLoading(true);
    try {
      const data = await fetchLiveWeatherIntel(useLat, useLng, activeFarm.currentCrop, activeFarm.soil.moisture);
      const brief = toBrief(data);
      if (brief) setLiveWx(brief);
    } catch {}
    finally { setWxLoading(false); }
  }, [userGps?.lat, userGps?.lng, activeFarm.currentCrop, activeFarm.soil.moisture]);

  const handleQuickLiveGps = () => {
    if (!navigator.geolocation) return;
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setUserGps({
          lat, lng,
          label: `GPS (${lat.toFixed(2)}, ${lng.toFixed(2)})`,
          source: 'gps',
          accuracyM: Number(pos.coords.accuracy.toFixed(1)),
          updatedAt: new Date().toISOString(),
        });
        setGpsBusy(false);
        refreshHomeWeather(lat, lng);
      },
      () => setGpsBusy(false),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (!userGps) { setLiveWx(null); return; }
    refreshHomeWeather(userGps.lat, userGps.lng);
  }, [userGps?.lat, userGps?.lng, refreshHomeWeather]);

  const soilReport = analyzeSoil(activeFarm.soil, activeFarm.currentCrop);
  const bestChannel = optimizeMarketChannels({
    cropName: activeFarm.currentCrop,
    quantityQ: 44,
    localRate: 2400,
    wholesaleRate: 2480,
    fpoRate: 2520,
    futureForecastRate: 2680,
    distanceKm: 28,
    monthsStored: 2,
  })[0];

  const netBalance = ledger.reduce((acc, e) => acc + (e.type === 'income' ? e.amountInr : -e.amountInr), 0);

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ALL_TOOLS;
    return ALL_TOOLS.filter((item) =>
      `${item.title} ${item.titleHi} ${item.sub} ${item.subHi} ${item.keywords}`.toLowerCase().includes(q)
    );
  }, [search]);

  return (
    <div className="relative">
      {mount3dBg && (
        <Suspense fallback={null}>
          <LazyHomeAgri3dBg weather={liveWx} />
        </Suspense>
      )}
      <div className="relative z-10 space-y-5">
        {/* CLEAN, AIRY FARMER HERO */}
        <section className="rounded-3xl bg-gradient-to-br from-[#0A2F1F]/90 via-[#134E34]/90 to-[#0D5F42]/92 backdrop-blur-md text-white shadow-lg border border-white/15 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2.5 max-w-xl">
            <div className="text-3xl sm:text-5xl font-black tracking-tight leading-none">
              Annadata <span className="text-[#FDE68A] text-xl sm:text-2xl font-extrabold">· अन्नदाता</span>
            </div>
            <p className="text-xs sm:text-sm text-[#D1E7DA] font-semibold">
              {t('All farming tools in one simple app.', 'खेती के सारे काम, एक आसान जगह।')}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link to="/crop-doctor" className="inline-flex items-center gap-1.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] px-4 py-2 text-xs font-extrabold text-white">
                <Bug className="h-3.5 w-3.5" /> {t('Disease Scan', 'रोग पहचानें')}
              </Link>
              <Link to="/land-measurer" className="inline-flex items-center gap-1.5 rounded-full bg-[#059669] hover:bg-[#047857] px-4 py-2 text-xs font-extrabold text-white">
                <Ruler className="h-3.5 w-3.5" /> {t('Measure Bigha', 'बीघा नापें')}
              </Link>
              <Link to="/dairy" className="inline-flex items-center gap-1.5 rounded-full bg-[#0E7490] hover:bg-[#0C5E74] px-4 py-2 text-xs font-extrabold text-white">
                <Droplets className="h-3.5 w-3.5" /> {t('Dairy', 'डेयरी')}
              </Link>
              <Link to="/assistant" className="inline-flex items-center gap-1.5 rounded-full bg-[#D97706] hover:bg-[#B45309] px-4 py-2 text-xs font-extrabold text-white">
                <Mic className="h-3.5 w-3.5" /> {t('Ask AI', 'बोलकर पूछें')}
              </Link>
            </div>
          </div>

          <div className="w-full lg:w-[300px] space-y-2">
            <div className="relative">
              <Search className="h-4 w-4 text-[#0A2F1F]/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Search tool… (soil, bigha, cow)', 'खोजें… (बीघा, मिट्टी, गाय, मंडी)')}
                className="w-full rounded-full bg-white text-[#0A2F1F] pl-9 pr-4 py-2.5 text-xs font-bold placeholder:text-[#6B7E72] focus:outline-none focus:ring-2 focus:ring-[#FBBF24]"
              />
            </div>
            {liveWx ? (
              <div className="rounded-full bg-white/15 border border-white/20 px-3.5 py-1.5 flex items-center justify-between text-[11px] font-bold">
                <span className="truncate"><CloudSun className="h-3.5 w-3.5 inline mr-1 text-[#FDE68A]" />{liveWx.tempC}°C · {liveWx.condition}</span>
                <button type="button" onClick={() => refreshHomeWeather()} className="ml-2 cursor-pointer" title="Refresh">
                  <RefreshCw className={`h-3 w-3 ${wxLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleQuickLiveGps}
                disabled={gpsBusy}
                className="w-full rounded-full bg-white/15 hover:bg-white/25 border border-white/20 px-3.5 py-1.5 text-[11px] font-bold text-[#FDE68A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Crosshair className="h-3.5 w-3.5" />
                {gpsBusy ? t('Getting GPS…', 'GPS मिल रहा है…') : t('Turn On Live Weather', 'लाइव मौसम चालू करें')}
              </button>
            )}
          </div>
        </section>

        {/* SIMPLE VISUAL TOOL TILES (Zero clutter, easy to tap!) */}
        {search.trim() ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredTools.length === 0 ? (
              <p className="col-span-full text-xs text-[#5B6D62] py-6 text-center">{t('No match found.', 'कुछ नहीं मिला।')}</p>
            ) : (
              filteredTools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <Link key={tool.path} to={tool.path} className="group rounded-2xl border border-[#DCE4DC] bg-white hover:border-[#059669] hover:shadow-md p-3.5 flex items-center gap-3 transition-all">
                    <div className={`h-11 w-11 rounded-2xl ${tool.color} text-white flex items-center justify-center shrink-0`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-[#0A2F1F] truncate">{t(tool.title, tool.titleHi)}</div>
                      <div className="text-[11px] text-[#5B6D62] truncate">{t(tool.sub, tool.subHi)}</div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {CATEGORIES.map((cat) => (
              <section key={cat.id} className="space-y-2">
                <h2 className="text-xs sm:text-sm font-extrabold text-[#0A2F1F] px-1">
                  {t(cat.label, cat.labelHi)}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  {ALL_TOOLS.filter((i) => i.category === cat.id).map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <Link key={tool.path} to={tool.path} className="group rounded-2xl border border-[#DCE4DC] bg-white/95 hover:border-[#059669] hover:shadow-md p-3.5 flex items-center gap-3 transition-all">
                        <div className={`h-10 w-10 sm:h-11 sm:w-11 rounded-2xl ${tool.color} text-white flex items-center justify-center shrink-0`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs sm:text-sm font-extrabold text-[#0A2F1F] group-hover:text-[#059669] truncate">
                            {t(tool.title, tool.titleHi)}
                          </div>
                          <div className="text-[10px] sm:text-[11px] text-[#5B6D62] truncate">
                            {t(tool.sub, tool.subHi)}
                          </div>
                        </div>
                        <ArrowRight className="hidden sm:block h-3.5 w-3.5 text-[#94A3B8] group-hover:text-[#059669] shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {/* COMPACT 4-KPI FARM SNAPSHOT */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label={t('Soil Score', 'मिट्टी स्कोर')} value={`${soilReport.score}/100`} hint={`pH ${activeFarm.soil.ph.toFixed(1)}`} icon={<FlaskConical className="h-4 w-4" />} tone={soilReport.score >= 70 ? 'green' : 'amber'} />
          <StatCard label={t('Best Rate', 'सबसे अच्छा भाव')} value={`${formatInr(bestChannel.netPerQ)}/q`} hint={bestChannel.channel} icon={<Store className="h-4 w-4" />} tone="green" />
          <StatCard label={t('Balance', 'बैलेंस')} value={formatInr(netBalance)} hint={activeFarm.name} icon={<Wallet className="h-4 w-4" />} tone={netBalance >= 0 ? 'sky' : 'red'} />
          <StatCard label={t('Crop', 'फसल')} value={activeFarm.currentCrop} hint={`${activeFarm.areaAcres} acre`} icon={<TrendingUp className="h-4 w-4" />} tone="amber" />
        </div>
      </div>
    </div>
  );
};
