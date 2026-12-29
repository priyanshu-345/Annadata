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
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useApp } from '../context/AppContext';
import { useUserGps } from '../components/UserGpsPicker';
import { fetchLiveWeatherIntel, LiveWeatherBrief, toBrief } from '../utils/liveWeather';
import { analyzeSoil, optimizeMarketChannels } from '../engines/aiEngines';
import { formatInr, SectionCard, StatCard, StatusBadge } from '../components/ui';

const LazyHomeAgri3dBg = lazy(() =>
  import('../components/HomeAgri3dBg').then((m) => ({ default: m.HomeAgri3dBg }))
);

interface ToolCard {
  path: string;
  title: string;
  titleHi: string;
  desc: string;
  descHi: string;
  keywords: string;
  category: 'farm' | 'grow' | 'sell' | 'help';
  icon: React.FC<{ className?: string }>;
  color: string;
}

const ALL_TOOLS: ToolCard[] = [
  // Farm & GPS
  { path: '/view', title: '3D Khet & Satellite', titleHi: '3D खेत और सैटेलाइट', desc: 'Your GPS map, crop & sowing %', descHi: 'अपने GPS पर खेत, फसल और बुवाई %', keywords: '3d map satellite gps twin khet view sowing', category: 'farm', icon: Box, color: 'bg-[#0284C7]' },
  { path: '/land-measurer', title: 'Measure Field (Bigha)', titleHi: 'खेत नापें (बीघा / मीटर)', desc: 'Walk or pin corners for exact area', descHi: 'मीटर, बीघा, एकड़ व मेड़ की दूरी', keywords: 'measure bigha acre meter distance land map gps khet naap pucca kachha', category: 'farm', icon: Ruler, color: 'bg-[#059669]' },
  { path: '/geopulse', title: 'GeoPulse Timeline', titleHi: 'जियोपल्स लोकेशन टाइमलाइन', desc: 'Terrain map, compass, pucca/kachha bigha', descHi: 'टेरेन मैप, दिशा व पक्का/कच्चा बीघा', keywords: 'geopulse timeline track gps walk compass terrain pucca kachha bigha', category: 'farm', icon: MapPin, color: 'bg-[#0F766E]' },
  { path: '/soil', title: 'Soil Health Check', titleHi: 'मिट्टी की जाँच', desc: 'NPK, pH, fertility & manure advice', descHi: 'NPK, pH और खाद की सही सलाह', keywords: 'soil mitti npk ph shc test fertility khad', category: 'farm', icon: FlaskConical, color: 'bg-[#14532D]' },
  { path: '/dairy', title: 'Smart Dairy & Cattle AI', titleHi: 'स्मार्ट डेयरी व पशु स्वास्थ्य', desc: 'Health, feed, milk profit & THI', descHi: 'पशु स्वास्थ्य, चारा, दूध मुनाफ़ा व THI', keywords: 'dairy cow buffalo cattle milk health feed ration vaccination calving thi dairy360 dairytrack', category: 'farm', icon: Droplets, color: 'bg-[#0E7490]' },
  { path: '/farm-profile', title: 'My Plots & History', titleHi: 'मेरे खेत और रिकॉर्ड', desc: 'Manage farms, lease & past seasons', descHi: 'कई खेत जोड़ें और पुराना रिकॉर्ड देखें', keywords: 'profile farm plot history login account', category: 'farm', icon: MapPin, color: 'bg-[#0A2F1F]' },
  // Grow & Care
  { path: '/crop-doctor', title: 'Leaf Disease Camera', titleHi: 'फसल रोग कैमरा', desc: 'Click leaf photo → disease & cure', descHi: 'पत्ती की फोटो से रोग व इलाज जानें', keywords: 'disease rog leaf camera photo bimari doctor scan blight', category: 'grow', icon: Bug, color: 'bg-[#DC2626]' },
  { path: '/weather', title: 'Live Weather & Rain', titleHi: 'ताज़ा मौसम व बारिश', desc: '15-day forecast, frost & spray alert', descHi: '15-दिन बारिश, पाला और छिड़काव समय', keywords: 'weather mausam rain barish frost wind heat spray alert', category: 'grow', icon: CloudSun, color: 'bg-[#0369A1]' },
  { path: '/crop-planner', title: 'Best Crop Planner', titleHi: 'सही फसल चुनें', desc: 'Profit, rotation & yield comparison', descHi: 'अधिक मुनाफ़े वाली फसल का चुनाव', keywords: 'crop plan fasal yield profit rotation wheat mustard', category: 'grow', icon: Sprout, color: 'bg-[#059669]' },
  { path: '/seeds-fertilizer', title: 'Seeds & Khad Calc', titleHi: 'बीज व खाद कैलकुलेटर', desc: 'Exact Urea/DAP bags & seed MRP', descHi: 'यूरिया/DAP बोरी संख्या और असली कीमत', keywords: 'seed beej fertilizer khad urea dap mop calculator dose', category: 'grow', icon: Leaf, color: 'bg-[#15803D]' },
  { path: '/pest-weed', title: 'Pest & Weed Guide', titleHi: 'कीट व खरपतवार', desc: 'Camera check & safe spray guide', descHi: 'कीड़े और घास की रोकथाम का उपाय', keywords: 'pest keeda insect weed ghas spray ipm control', category: 'grow', icon: ScanLine, color: 'bg-[#D97706]' },
  { path: '/irrigation', title: 'Smart Irrigation', titleHi: 'कब दें पानी (सिंचाई)', desc: 'Moisture schedule & drip tips', descHi: 'नमी के अनुसार सिंचाई और ड्रिप सलाह', keywords: 'water irrigation paani sinchai drip moisture pump', category: 'grow', icon: Droplets, color: 'bg-[#0284C7]' },
  // Sell & Store
  { path: '/bori-counter', title: 'Live Bori Counter', titleHi: 'बोरी गिनती कैमरा', desc: 'Count sacks in boxes + grain value', descHi: 'कैमरा से बोरी गिनें व कीमत निकालें', keywords: 'bori sack bag count box camera wheat grain quality', category: 'sell', icon: Camera, color: 'bg-[#B45309]' },
  { path: '/quality-grading', title: 'Crop Quality & Buyers', titleHi: 'क्वालिटी ग्रेडिंग व खरीदार', desc: '6-stage grading, buyer rank & QR', descHi: '6-स्टेज ग्रेडिंग, QR व खरीदार मिलान', keywords: 'quality grade tomato potato mango onion buyer match passport qr', category: 'sell', icon: ScanLine, color: 'bg-[#059669]' },
  { path: '/mandi', title: 'Mandi Prices & Profit', titleHi: 'मंडी भाव व मुनाफ़ा', desc: 'Compare rates, MSP & transport cost', descHi: 'MSP, आज का भाव और शुद्ध कमाई', keywords: 'mandi price rate bhav msp sell profit buyer', category: 'sell', icon: Store, color: 'bg-[#0A2F1F]' },
  { path: '/export', title: 'Export & QR Code', titleHi: 'निर्यात व QR पहचान', desc: 'Produce QR & export checklist', descHi: 'माल का QR कार्ड और एक्सपोर्ट गाइड', keywords: 'export import qr code traceability apeda', category: 'sell', icon: Globe2, color: 'bg-[#0369A1]' },
  { path: '/veridian-trace', title: 'Veridian Trace (QR)', titleHi: 'वेरिडियन ट्रेस (ब्लॉकचेन QR)', desc: 'Herbs batch ID, geo-tag & GS1 QR', descHi: '11 जड़ी-बूटियाँ, जियोटैग व QR पासपोर्ट', keywords: 'veridian trace qr blockchain herb ashwagandha tulsi giloy', category: 'sell', icon: ScanLine, color: 'bg-[#059669]' },
  // Shop & Help
  { path: '/anumaan', title: 'Anumaan Portal (4 AI)', titleHi: 'अनुमान पोर्टल (4 टूल्स)', desc: 'Fruits, Steps, Krashak.AI & Voice', descHi: 'फल गिनती, स्टेप्स, कॉल सेंटर व वॉइस AI', keywords: 'anumaan fruit mango apple lemon steps call center krashak voice sih', category: 'help', icon: Box, color: 'bg-[#4338CA]' },
  { path: '/inputs', title: 'Online Agri Store', titleHi: 'खाद व बीज दुकान', desc: 'Order certified seeds & fertilizers', descHi: 'असली बीज, खाद और दवा घर मंगाएं', keywords: 'shop store buy khad seed online order cart', category: 'help', icon: ShoppingBag, color: 'bg-[#059669]' },
  { path: '/vendors', title: 'Verified Vendors', titleHi: 'नज़दीकी विक्रेता', desc: 'Direct phone & WhatsApp quotes', descHi: 'डीलर से सीधा कॉल व व्हाट्सएप संपर्क', keywords: 'vendor dealer shop call whatsapp quote', category: 'help', icon: Store, color: 'bg-[#14532D]' },
  { path: '/assistant', title: 'Ask AI (Voice)', titleHi: 'बोलकर पूछें (AI)', desc: 'Speak farming questions in Hindi', descHi: 'हिन्दी में बोलकर तुरंत सलाह पाएं', keywords: 'ai voice assistant hindi help chat bolkar', category: 'help', icon: Mic, color: 'bg-[#D97706]' },
];

const CATEGORIES: Array<{ id: ToolCard['category']; label: string; labelHi: string }> = [
  { id: 'farm', label: '1. My Farm, GPS & Soil', labelHi: '1. मेरा खेत, GPS और मिट्टी' },
  { id: 'grow', label: '2. Crop, Weather & Disease Care', labelHi: '2. फसल, मौसम और रोग इलाज' },
  { id: 'sell', label: '3. Harvest, Bori & Mandi Sale', labelHi: '3. कटाई, बोरी गिनती और मंडी' },
  { id: 'help', label: '4. Shop, Vendors & AI Help', labelHi: '4. दुकान, विक्रेता और AI मदद' },
];

export const CommandCenter: React.FC = () => {
  const { activeFarm, ledger, t } = useApp();
  const { userGps, setUserGps } = useUserGps();
  const [search, setSearch] = useState('');
  const [mount3dBg, setMount3dBg] = useState(false);
  const [liveWx, setLiveWx] = useState<LiveWeatherBrief | null>(null);

  // Instant First Paint: defer WebGL 3D background until browser is idle after initial render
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
  const [wxLoading, setWxLoading] = useState(false);
  const [wxUpdatedClock, setWxUpdatedClock] = useState<string>('');
  const [gpsBusy, setGpsBusy] = useState(false);

  const refreshHomeWeather = React.useCallback(async (lat?: number, lng?: number) => {
    const useLat = lat ?? userGps?.lat;
    const useLng = lng ?? userGps?.lng;
    if (useLat === undefined || useLng === undefined) return;
    setWxLoading(true);
    try {
      const data = await fetchLiveWeatherIntel(useLat, useLng, activeFarm.currentCrop, activeFarm.soil.moisture);
      const brief = toBrief(data);
      if (brief) {
        setLiveWx(brief);
        setWxUpdatedClock(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
    } catch {
      // keep existing UI state honestly
    } finally {
      setWxLoading(false);
    }
  }, [userGps?.lat, userGps?.lng, activeFarm.currentCrop, activeFarm.soil.moisture]);

  const handleQuickLiveGps = () => {
    if (!navigator.geolocation) return;
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setUserGps({
          lat,
          lng,
          label: `Live GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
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
    if (!userGps) {
      setLiveWx(null);
      return;
    }
    refreshHomeWeather(userGps.lat, userGps.lng);
    // Real-time auto-refresh every 2 minutes so temp/weather always stays current!
    const id = window.setInterval(() => refreshHomeWeather(userGps.lat, userGps.lng), 120_000);
    return () => window.clearInterval(id);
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

  const totalIncome = ledger.filter((e) => e.type === 'income').reduce((a, b) => a + b.amountInr, 0);
  const totalExpense = ledger.filter((e) => e.type === 'expense').reduce((a, b) => a + b.amountInr, 0);
  const netBalance = totalIncome - totalExpense;

  const historyChart = activeFarm.history
    .slice()
    .reverse()
    .map((h) => ({
      label: `${h.season} ${h.year}`,
      Revenue: h.revenueInr,
      Cost: h.costInr,
    }));

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ALL_TOOLS;
    return ALL_TOOLS.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.titleHi.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [search]);

  return (
    <div className="relative">
      {/* Lazy-loaded Vertical PBR 3D agriculture background — instant page load! */}
      {mount3dBg && (
        <Suspense fallback={null}>
          <LazyHomeAgri3dBg weather={liveWx} />
        </Suspense>
      )}
      <div className="relative z-10 space-y-5 sm:space-y-6">
      {/* CLEAN FARMER HERO (Starts cleanly right from the top!) */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0A2F1F]/88 via-[#134E34]/88 to-[#0D5F42]/90 backdrop-blur-md text-white shadow-xl border border-white/15 p-5 sm:p-6 md:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-[10px] sm:text-[11px] font-bold text-[#FDE68A] mb-2 max-w-full">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{userGps ? userGps.label : t('GPS not selected yet — tap 3D View to set yours', 'अभी GPS सेट नहीं है — 3D व्यू खोलकर चुनें')}</span>
          </div>
          <div className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-white drop-shadow-sm leading-none">
            Annadata <span className="text-[#FDE68A] font-extrabold text-xl sm:text-2xl md:text-3xl align-middle">· अन्नदाता</span>
          </div>
          <p className="mt-2 text-xs sm:text-sm font-bold text-[#A7F3D0] tracking-wide">
            {t(
              'Nourishing every field, honoring every hand that feeds the nation — from the first seed in the soil to fair global markets.',
              'धरती के हर बीज से बाज़ार तक — देश का पेट भरने वाले हर किसान की मेहनत को विज्ञान, विश्वास और सही दाम का साथ।'
            )}
          </p>
          <h1 className="mt-2.5 text-lg sm:text-xl md:text-2xl font-extrabold tracking-tight leading-snug text-white/95">
            {t('Namaste Kisan! Everything for your farm in one place.', 'नमस्ते किसान! आपकी खेती के लिए सब कुछ एक जगह।')}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#D1E7DA] leading-relaxed">
            {t(
              'Check soil, pick the best crop, scan leaf diseases, count bori sacks, measure exact Bigha, and compare mandi profits — simple, fast & bilingual.',
              'मिट्टी की जाँच, सही फसल, पत्ती रोग स्कैन, बोरी गिनती, बीघा माप और मंडी भाव — सब कुछ आसान भाषा में।'
            )}
          </p>

          {/* PRIMARY VISUAL ACTIONS (including new Anumaan Portal!) */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <Link to="/anumaan" className="rounded-2xl bg-[#4F46E5] hover:bg-[#4338CA] px-3 py-2.5 sm:py-3 text-xs font-extrabold text-white shadow flex items-center gap-2">
              <Sprout className="h-4 w-4 shrink-0" />
              <span className="truncate">{t('Anumaan Hub', 'अनुमान पोर्टल')}</span>
            </Link>
            <Link to="/view" className="rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] px-3 py-2.5 sm:py-3 text-xs font-extrabold text-white shadow flex items-center gap-2">
              <Box className="h-4 w-4 shrink-0" />
              <span className="truncate">{t('3D Khet & GPS', '3D खेत / GPS')}</span>
            </Link>
            <Link to="/crop-doctor" className="rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] px-3 py-2.5 sm:py-3 text-xs font-extrabold text-white shadow flex items-center gap-2">
              <Bug className="h-4 w-4 shrink-0" />
              <span className="truncate">{t('Scan Disease', 'रोग पहचानें')}</span>
            </Link>
            <Link to="/bori-counter" className="rounded-2xl bg-[#D97706] hover:bg-[#B45309] px-3 py-2.5 sm:py-3 text-xs font-extrabold text-white shadow flex items-center gap-2">
              <Camera className="h-4 w-4 shrink-0" />
              <span className="truncate">{t('Count Bori', 'बोरी गिनें')}</span>
            </Link>
            <Link to="/land-measurer" className="col-span-2 sm:col-span-1 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-2.5 sm:py-3 text-xs font-extrabold text-white flex items-center gap-2">
              <Ruler className="h-4 w-4 shrink-0" />
              <span className="truncate">{t('Measure Bigha', 'बीघा नापें')}</span>
            </Link>
          </div>
        </div>

        {/* Quick Search Box */}
        <div className="w-full lg:w-[330px] rounded-2xl bg-white/10 backdrop-blur border border-white/20 p-4 space-y-2.5">
          <div className="text-[11px] font-extrabold text-[#FDE68A]">
            {t('Find Any Tool Instantly', 'कोई भी सुविधा तुरंत खोजें')}
          </div>
          <div className="relative">
            <Search className="h-4 w-4 text-[#0A2F1F]/60 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search: bori, soil, mandi, weather, vendor…', 'खोजें: बोरी, मिट्टी, मंडी, मौसम, वेंडर…')}
              className="w-full rounded-xl bg-white text-[#0A2F1F] pl-9 pr-3 py-2 text-xs font-semibold placeholder:text-[#6B7E72] focus:outline-none focus:ring-2 focus:ring-[#FBBF24]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            {['bori', 'soil', 'weather', 'mandi', 'vendor'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setSearch(k)}
                className="rounded-full bg-white/15 hover:bg-[#FBBF24] hover:text-[#0A2F1F] px-2.5 py-0.5 font-bold transition-colors capitalize"
              >
                {k}
              </button>
            ))}
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="rounded-full bg-red-500/80 px-2.5 py-0.5 font-bold text-white"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </section>

      {/* LIVE GPS WEATHER PREDICTION & INTELLIGENCE STRIP */}
      {!userGps ? (
        <div className="rounded-2xl border border-[#BAE6FD] bg-gradient-to-r from-[#F0F9FF]/95 to-[#ECFDF5]/95 backdrop-blur-sm hover:shadow-md transition-shadow p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[#0284C7] text-white flex items-center justify-center shrink-0">
              <CloudSun className="h-6 w-6" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#0A2F1F]">
                {t('Live GPS Weather Prediction & Alerts', 'आपके GPS का ताज़ा मौसम और अलर्ट')}
              </div>
              <div className="text-xs text-[#46574E]">
                {t('Tap Use My GPS for real-time live temperature, wind, 15-day rain forecast & auto-synced 3D sky!', 'लाइव तापमान, हवा, बारिश व लाइव 3D आसमान देखने के लिए अपना GPS चालू करें।')}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleQuickLiveGps}
              disabled={gpsBusy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {gpsBusy ? t('Getting GPS…', 'GPS मिल रहा है…') : t('Use My Live GPS', 'मेरा लाइव GPS लें')}
            </button>
            <Link
              to="/weather"
              className="inline-flex items-center gap-1 rounded-xl bg-[#0284C7] px-3.5 py-2 text-xs font-bold text-white"
            >
              {t('Search Village', 'गाँव खोजें')} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : liveWx ? (
        <div className="rounded-2xl border border-[#BAE6FD] bg-gradient-to-r from-[#0C4A6E]/95 to-[#0A2F1F]/95 backdrop-blur-sm text-white p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <CloudSun className="h-6 w-6 text-[#FDE68A]" />
            </div>
            <div className="tabular-nums">
              <div className="flex flex-wrap items-center gap-2 text-lg font-extrabold leading-tight">
                <span>{liveWx.tempC}°C</span>
                <span className="text-xs font-semibold text-sky-200">· {liveWx.condition}</span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${liveWx.isLive ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40' : 'bg-amber-500/25 text-amber-200'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${liveWx.isLive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                  {liveWx.isLive ? 'LIVE' : 'OFFLINE'}
                </span>
              </div>
              <div className="text-[11px] text-emerald-200">
                {userGps.label} · Feels {liveWx.feelsLikeC}°C · RH {liveWx.humidityPct}% · Wind {liveWx.windKmh} km/h · 7d Rain {liveWx.rain7dMm} mm
                {wxUpdatedClock ? ` · Updated ${wxUpdatedClock}` : ''}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {liveWx.topAlertTitle ? (
              <StatusBadge variant={liveWx.topAlertVariant}>{liveWx.topAlertTitle}</StatusBadge>
            ) : (
              <StatusBadge variant="good">{t('No Severe Weather Alerts', 'मौसम सामान्य')}</StatusBadge>
            )}
            <button
              type="button"
              onClick={() => refreshHomeWeather()}
              disabled={wxLoading}
              title="Refresh live weather now"
              className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${wxLoading ? 'animate-spin' : ''}`} />
              {t('Refresh', 'रिफ्रेश')}
            </button>
            <Link
              to="/weather"
              className="inline-flex items-center gap-1 rounded-xl bg-[#FBBF24] hover:bg-[#F59E0B] text-[#0A2F1F] px-3 py-1.5 text-xs font-extrabold"
            >
              {t('15-Day Forecast →', '15-दिन मौसम →')}
            </Link>
          </div>
        </div>
      ) : null}

      {/* VISUAL EASY-TO-FIND TOOLS GRID */}
      {search.trim() ? (
        <SectionCard
          title={`${t('Search Results for', 'खोज परिणाम')} "${search}"`}
          subtitle={`${filteredTools.length} ${t('matching tools', 'सुविधाएँ मिलीं')}`}
        >
          {filteredTools.length === 0 ? (
            <p className="text-xs text-[#5B6D62] py-4">{t('No tool matched. Try: soil, bori, mandi, weather, disease, tractor.', 'कुछ नहीं मिला। कोशिश करें: मिट्टी, बोरी, मंडी, मौसम, रोग।')}</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {filteredTools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <Link
                    key={tool.path}
                    to={tool.path}
                    className="group rounded-2xl border border-[#DCE4DC] bg-white hover:border-[#059669] hover:shadow-md p-4 flex items-start gap-3 transition-all"
                  >
                    <div className={`h-11 w-11 rounded-2xl ${tool.color} text-white flex items-center justify-center shrink-0`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-[#0A2F1F] group-hover:text-[#059669]">
                        {t(tool.title, tool.titleHi)}
                      </div>
                      <div className="text-xs text-[#5B6D62] mt-0.5 leading-snug">
                        {t(tool.desc, tool.descHi)}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </SectionCard>
      ) : (
        <div className="space-y-5">
          {CATEGORIES.map((cat) => {
            const items = ALL_TOOLS.filter((i) => i.category === cat.id);
            return (
              <div key={cat.id} className="space-y-2.5">
                <h2 className="text-sm md:text-base font-extrabold text-[#0A2F1F] px-1">
                  {t(cat.label, cat.labelHi)}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {items.map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <Link
                        key={tool.path}
                        to={tool.path}
                        className="group rounded-2xl border border-[#DCE4DC] bg-white hover:border-[#059669] hover:shadow-md p-4 flex items-center gap-3.5 transition-all"
                      >
                        <div className={`h-12 w-12 rounded-2xl ${tool.color} text-white flex items-center justify-center shrink-0 shadow-xs`}>
                          <Icon className="h-6 w-6" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-extrabold text-[#0A2F1F] group-hover:text-[#059669] truncate">
                            {t(tool.title, tool.titleHi)}
                          </div>
                          <div className="text-[11px] text-[#5B6D62] mt-0.5 line-clamp-2">
                            {t(tool.desc, tool.descHi)}
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 text-[#94A3B8] group-hover:text-[#059669] group-hover:translate-x-0.5 transition-all shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CLEAN FARM SNAPSHOT KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={t('Soil Health', 'मिट्टी स्वास्थ्य')}
          value={`${soilReport.score}/100`}
          hint={`pH ${activeFarm.soil.ph.toFixed(1)} · ${activeFarm.soil.texture}`}
          icon={<FlaskConical className="h-4 w-4" />}
          tone={soilReport.score >= 70 ? 'green' : 'amber'}
        />
        <StatCard
          label={t('Best Net Mandi Price', 'सबसे बढ़िया शुद्ध भाव')}
          value={`${formatInr(bestChannel.netPerQ)}/q`}
          hint={bestChannel.channel}
          icon={<Store className="h-4 w-4" />}
          tone="green"
        />
        <StatCard
          label={t('Net Farm Balance', 'शुद्ध खेती बैलेंस')}
          value={formatInr(netBalance)}
          hint={`${t('Income', 'कमाई')}: ${formatInr(totalIncome)}`}
          icon={<Wallet className="h-4 w-4" />}
          tone={netBalance >= 0 ? 'sky' : 'red'}
        />
        <StatCard
          label={t('Active Crop', 'सक्रिय फसल')}
          value={activeFarm.currentCrop}
          hint={`${activeFarm.areaAcres} acres`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="amber"
        />
      </div>

      {/* Profit Overview Chart */}
      <SectionCard
        title={t('Season Revenue vs Cost Overview', 'सीज़न कमाई और खर्च ग्राफ़')}
        subtitle={activeFarm.name}
        right={<StatusBadge variant="good">{t('Clean View', 'आसान डैशबोर्ड')}</StatusBadge>}
      >
        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={historyChart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE5" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(val: number) => formatInr(val)} />
              <Area type="monotone" dataKey="Revenue" stroke="#059669" fill="#A7F3D0" fillOpacity={0.5} strokeWidth={2} />
              <Area type="monotone" dataKey="Cost" stroke="#D97706" fill="#FDE68A" fillOpacity={0.4} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>

      {/* END-TO-END FARMER JOURNEY PIPELINE */}
      <section className="rounded-3xl border border-[#DCE4DC] bg-white/95 backdrop-blur-sm p-5 md:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#059669]">
              {t('Complete Seed-to-Market Flow', 'बुवाई से बाज़ार तक का पूरा सफ़र')}
            </div>
            <h2 className="text-lg md:text-xl font-extrabold text-[#0A2F1F]">
              {t('Your Entire Farming Lifecycle on One Platform', 'खेती का हर कदम एक ही वेबसाइट पर')}
            </h2>
          </div>
          <Link to="/view" className="text-xs font-extrabold text-[#059669] hover:underline">
            {t('Open 3D Digital Twin →', '3D डिजिटल ट्विन खोलें →')}
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {[
            { step: '01', title: 'GPS & Soil Test', hi: 'GPS व मिट्टी जाँच', desc: 'Bigha/Biswa map + NPK, pH & AgroLens', to: '/soil', color: 'from-[#0A2F1F] to-[#14532D]' },
            { step: '02', title: 'Crop Plan & Inputs', hi: 'फसल चुनें व खाद', desc: 'Best profit crop, seeds & direct online buy', to: '/crop-planner', color: 'from-[#059669] to-[#047857]' },
            { step: '03', title: 'Weather & Disease', hi: 'मौसम व रोग स्कैन', desc: '15d rain alerts + leaf camera doctor', to: '/crop-doctor', color: 'from-[#0284C7] to-[#0369A1]' },
            { step: '04', title: '3D Growth & Harvest', hi: '3D बढ़त व कटाई', desc: 'Soil horizons, germination & live combine', to: '/view', color: 'from-[#D97706] to-[#B45309]' },
            { step: '05', title: 'Bori Count & Mandi', hi: 'बोरी गिनती व मंडी', desc: 'Camera sack counter + MSP & profit check', to: '/bori-counter', color: 'from-[#7C2D12] to-[#9A3412]' },
            { step: '06', title: 'Vendor, QR & Export', hi: 'वेंडर, QR व निर्यात', desc: 'Live invite-accept + blockchain QR card', to: '/export', color: 'from-[#0F766E] to-[#115E59]' },
          ].map((item) => (
            <Link
              key={item.step}
              to={item.to}
              className={`group rounded-2xl bg-gradient-to-br ${item.color} text-white p-4 flex flex-col justify-between gap-2 shadow-sm hover:-translate-y-0.5 transition-transform`}
            >
              <div className="text-[11px] font-black text-white/70">{item.step}</div>
              <div>
                <div className="text-xs font-extrabold">{t(item.title, item.hi)}</div>
                <div className="text-[10px] text-white/80 mt-1 leading-snug">{item.desc}</div>
              </div>
              <div className="text-[10px] font-bold text-[#FDE68A] inline-flex items-center gap-1 pt-1">
                {t('Open', 'खोलें')} <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* FEATURED ADVANCED PORTALS SPOTLIGHT */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          {
            badge: '3D DIGITAL TWIN',
            title: '3D Khet Layout, Named Soil Layers & Live Combine',
            hi: '3D खेत लेआउट, मिट्टी की 5 परतें और लाइव कंबाइन',
            desc: 'See O→A→B→C→R soil horizons in 3D, watch the 7-step seed germination process, and run a realistic slow-drive combine harvester & tractor across your exact Bigha size.',
            to: '/view',
            cta: 'Launch 3D Portal',
            accent: 'border-[#A7F3D0] bg-gradient-to-br from-[#ECFDF5] to-white',
            btn: 'bg-[#0A2F1F] hover:bg-[#14532D] text-white',
          },
          {
            badge: 'BLOCKCHAIN + QR',
            title: 'Veridian Trace — 11 Medicinal Herbs & PoW Ledger',
            hi: 'वेरिडियन ट्रेस — 11 औषधीय जड़ी-बूटियाँ व ब्लॉकचेन QR',
            desc: 'Capture herb harvests (Ashwagandha, Tulsi, Giloy, Shatavari, Turmeric & more) with live photo, farmer Bigha/Biswa biodata, GS1 Batch QR & SHA-256 blockchain verification.',
            to: '/veridian-trace',
            cta: 'Open Veridian Trace',
            accent: 'border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] to-white',
            btn: 'bg-[#0369A1] hover:bg-[#075985] text-white',
          },
          {
            badge: 'REAL-TIME LIVE CONNECT',
            title: 'Farmer ↔ Vendor Invite, Accept & Live Chat Hub',
            hi: 'किसान-वेंडर लाइव इंवाइट, एक्सेप्ट और चैट हब',
            desc: 'Zero pre-saved fake vendors. Farmers fill their full details and send a shareable ANX-XXXX invite code. Vendors register live, accept with counter-rate, and chat instantly.',
            to: '/vendors',
            cta: 'Connect Live Now',
            accent: 'border-[#FDE68A] bg-gradient-to-br from-[#FFFBEB] to-white',
            btn: 'bg-[#D97706] hover:bg-[#B45309] text-white',
          },
          {
            badge: 'DIRECT SHOPPING',
            title: 'Seeds, Khad & Agri Store (Amazon, Flipkart & IFFCO)',
            hi: 'बीज, खाद और कृषि सामग्री (अमेज़न, फ्लिपकार्ट, IFFCO)',
            desc: 'Verify seed/fertilizer batch QR codes, compare prices, and jump straight to Amazon, Flipkart, Google Shopping, BigHaat or IFFCO Bazar to buy authentic inputs online.',
            to: '/inputs',
            cta: 'Browse Agri Store',
            accent: 'border-[#DCE4DC] bg-gradient-to-br from-[#F8FAF8] to-white',
            btn: 'bg-[#059669] hover:bg-[#047857] text-white',
          },
        ].map((card) => (
          <div key={card.to} className={`rounded-3xl border ${card.accent} p-5 flex flex-col justify-between gap-4 shadow-xs hover:shadow-md transition-shadow`}>
            <div className="space-y-2">
              <span className="inline-block rounded-full bg-[#0A2F1F]/10 px-2.5 py-0.5 text-[10px] font-extrabold text-[#0A2F1F]">
                {card.badge}
              </span>
              <h3 className="text-base font-extrabold text-[#0A2F1F]">{t(card.title, card.hi)}</h3>
              <p className="text-xs text-[#46574E] leading-relaxed">{card.desc}</p>
            </div>
            <div>
              <Link to={card.to} className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${card.btn} shadow-xs`}>
                {card.cta} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ))}
      </section>

      {/* INDIAN DIGITAL AGRICULTURE ECOSYSTEM STRIP */}
      <section className="rounded-3xl border border-[#DCE4DC] bg-[#0A2F1F] text-white p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#FDE68A]">
              {t('Aligned with India Agri Infrastructure', 'भारत के डिजिटल कृषि पोर्टल')}
            </div>
            <h2 className="text-base md:text-lg font-extrabold">
              {t('Quick Links to Official Government Portals & Data Sources', 'प्रमुख सरकारी कृषि पोर्टल और जानकारी')}
            </h2>
          </div>
          <span className="text-[11px] text-[#94C9A9]">Interoperable Design · Official Links</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          {[
            { name: 'PM-KISAN', sub: 'Income Support', url: 'https://pmkisan.gov.in/' },
            { name: 'e-NAM', sub: 'National Mandi', url: 'https://enam.gov.in/' },
            { name: 'AGMARKNET', sub: 'Mandi Prices', url: 'https://agmarknet.gov.in/' },
            { name: 'Soil Health Card', sub: 'Lab Records', url: 'https://soilhealth.dac.gov.in/' },
            { name: 'PMFBY', sub: 'Crop Insurance', url: 'https://pmfby.gov.in/' },
            { name: 'APEDA', sub: 'Agri Exports', url: 'https://apeda.gov.in/' },
          ].map((p) => (
            <a
              key={p.name}
              href={p.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 p-3 transition-colors"
            >
              <div className="font-extrabold text-white">{p.name}</div>
              <div className="text-[10px] text-[#A7F3D0] mt-0.5">{p.sub} ↗</div>
            </a>
          ))}
        </div>
      </section>

      {/* QUICK FARMER FAQ & HELP */}
      <section className="rounded-3xl border border-[#DCE4DC] bg-white/95 p-5 md:p-6 space-y-4">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#059669]">
            {t('Common Questions', 'अक्सर पूछे जाने वाले सवाल')}
          </div>
          <h2 className="text-base md:text-lg font-extrabold text-[#0A2F1F]">
            {t('How Annadata AI Helps You Every Day', 'अन्नदाता AI का सही इस्तेमाल कैसे करें')}
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            {
              q: 'How do I measure my exact field in Bigha & Biswa (Visha)?',
              a: 'Open GPS Fields Measure or GeoPulse. Either tap your field corners directly on the Google Satellite map, or walk around your field edges using live GPS to get Acres, Hectares, Bigha, Biswa & meters.',
            },
            {
              q: 'How does the Live Farmer-to-Vendor Connect work?',
              a: 'There are no fake pre-saved vendors. Fill your real details and send a live invite code (ANX-XXXX). When a real vendor registers and clicks Accept, two-way live chat unlocks immediately.',
            },
            {
              q: 'How can I change the whole website into Hindi, Punjabi, Marathi or Bhojpuri?',
              a: 'Use the language dropdown at the top-right navbar. 281 core farming phrases work offline instantly (HI/PA/MR/BHO), and Google Live Translate covers all 13 languages online.',
            },
            {
              q: 'Can I trust camera disease & soil photo predictions blindly?',
              a: 'No AI photo model is 100% infallible outdoors. Use Crop Doctor & Soil Photo Check for fast guidance, and always confirm major chemical treatments with your local KVK or Soil Health Card lab.',
            },
          ].map((faq) => (
            <div key={faq.q} className="rounded-2xl border border-[#E5EBE5] bg-[#F8FAF8] p-4 space-y-1.5">
              <div className="font-extrabold text-[#0A2F1F]">{faq.q}</div>
              <p className="text-[#46574E] leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>
      </div>
    </div>
  );
};
