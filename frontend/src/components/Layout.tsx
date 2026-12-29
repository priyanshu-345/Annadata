import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Box,
  Bug,
  Camera,
  ChevronDown,
  CloudSun,
  Droplets,
  FlaskConical,
  Globe2,
  Home,
  Languages,
  Leaf,
  MapPin,
  Menu,
  Mic,
  Ruler,
  ScanLine,
  ShoppingBag,
  Sprout,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { LANG_OPTIONS } from '../i18n/translations';
import { Language } from '../types';
import { GoogleTranslateBridge } from './GoogleTranslateBridge';
import { Footer } from './Footer';
import { cn } from './utils';

export interface NavGroup {
  id: string;
  label: string;
  labelHi: string;
  items: Array<{
    path: string;
    label: string;
    labelHi: string;
    desc: string;
    descHi: string;
    icon: React.FC<{ className?: string }>;
    tone: string;
  }>;
}

export const FARMER_NAV: NavGroup[] = [
  {
    id: 'farm',
    label: 'My Farm',
    labelHi: 'मेरा खेत',
    items: [
      { path: '/view', label: '3D Khet & GPS View', labelHi: '3D खेत और GPS व्यू', desc: 'Satellite map, crop & sowing progress', descHi: 'सैटेलाइट मैप, फसल और बुवाई स्थिति', icon: Box, tone: 'bg-[#0284C7]' },
      { path: '/land-measurer', label: 'GPS Fields Measure', labelHi: 'GPS खेत मापन (Area/Dist)', desc: 'Map, AreaGPS, DistanceGPS & Manual', descHi: 'सैटेलाइट मैप, क्षेत्रफल व दूरी', icon: Ruler, tone: 'bg-[#059669]' },
      { path: '/geopulse', label: 'GeoPulse Timeline', labelHi: 'जियोपल्स लोकेशन टाइमलाइन', desc: 'Stays, trips, GPX/GeoJSON & weather', descHi: 'खेत-मंडी यात्रा, दूरी व रिकॉर्ड', icon: MapPin, tone: 'bg-[#0F766E]' },
      { path: '/soil', label: 'Soil Health Test', labelHi: 'मिट्टी जाँच (SHC)', desc: 'NPK, pH, fertility & photo check', descHi: 'NPK, pH और खाद सलाह', icon: FlaskConical, tone: 'bg-[#14532D]' },
      { path: '/dairy', label: 'Smart Dairy & Cattle AI', labelHi: 'स्मार्ट डेयरी व पशु स्वास्थ्य', desc: 'Health, feed, milk profit, THI', descHi: 'पशु स्वास्थ्य, चारा, दूध मुनाफ़ा व THI', icon: Droplets, tone: 'bg-[#0E7490]' },
      { path: '/farm-profile', label: 'My Profile & Plots', labelHi: 'मेरी प्रोफ़ाइल व खेत', desc: 'Add farms, ownership & crop history', descHi: 'खेत जोड़ें और पुराना रिकॉर्ड देखें', icon: MapPin, tone: 'bg-[#0A2F1F]' },
    ],
  },
  {
    id: 'grow',
    label: 'Crop & Care',
    labelHi: 'फसल और मौसम',
    items: [
      { path: '/crop-planner', label: 'Crop Planner & Profit', labelHi: 'सही फसल चुनें', desc: 'Best crop, yield & profit estimate', descHi: 'मौसम अनुसार लाभदायक फसल', icon: Sprout, tone: 'bg-[#059669]' },
      { path: '/seeds-fertilizer', label: 'Seeds & Fertilizer Calc', labelHi: 'बीज व खाद कैलकुलेटर', desc: 'Urea/DAP bags, MRP & spray dose', descHi: 'यूरिया/DAP बोरी व सही मात्रा', icon: Leaf, tone: 'bg-[#15803D]' },
      { path: '/weather', label: 'Live Weather & Alerts', labelHi: 'ताज़ा मौसम व अलर्ट', desc: '15-day rain, frost & spray timing', descHi: '15-दिन बारिश, पाला व छिड़काव समय', icon: CloudSun, tone: 'bg-[#0369A1]' },
      { path: '/crop-doctor', label: 'Disease Camera AI (+Rice)', labelHi: 'फसल रोग कैमरा (+धान AI)', desc: 'Rice 92.5% CV + PlantDoc 28 classes', descHi: 'धान व 28 फसलों के रोग पहचानें', icon: Bug, tone: 'bg-[#DC2626]' },
      { path: '/anumaan', label: 'Anumaan Portal', labelHi: 'अनुमान पोर्टल (4 टूल्स)', desc: 'Fruits, Steps, Krashak.AI & SIH Voice', descHi: 'फल गिनती, स्टेप्स, कॉल सेंटर व वॉइस AI', icon: Box, tone: 'bg-[#4338CA]' },
      { path: '/pest-weed', label: 'Pest & Weed Guide', labelHi: 'कीट व खरपतवार', desc: 'Identify pests & organic/spray control', descHi: 'कीड़े पहचानें और उपाय पाएं', icon: ScanLine, tone: 'bg-[#D97706]' },
      { path: '/irrigation', label: 'Water & Irrigation', labelHi: 'सिंचाई सलाह', desc: 'Moisture schedule & drip tips', descHi: 'कब और कितना पानी दें', icon: Droplets, tone: 'bg-[#0284C7]' },
    ],
  },
  {
    id: 'sell',
    label: 'Harvest & Sell',
    labelHi: 'कटाई और मंडी',
    items: [
      { path: '/bori-counter', label: 'Live Bori Box Counter', labelHi: 'बोरी गिनती कैमरा', desc: 'Count sacks & check grain grade', descHi: 'कैमरा से बोरी गिनें और भाव जोड़ें', icon: Camera, tone: 'bg-[#B45309]' },
      { path: '/quality-grading', label: 'AI Quality Grading & Buyers', labelHi: 'क्वालिटी ग्रेडिंग व खरीदार', desc: '6-stage photo grade & QR passport', descHi: '6-स्टेज ग्रेडिंग, QR व खरीदार मिलान', icon: ScanLine, tone: 'bg-[#059669]' },
      { path: '/mandi', label: 'Mandi Prices & Profit', labelHi: 'मंडी भाव व तुलना', desc: 'MSP, rates & net selling profit', descHi: 'कहाँ बेचें ताकि ज़्यादा मुनाफ़ा हो', icon: Store, tone: 'bg-[#0A2F1F]' },
      { path: '/export', label: 'Export & QR Code', labelHi: 'निर्यात व QR कोड', desc: 'Batch QR cards & export checklist', descHi: 'माल की पहचान QR और निर्यात गाइड', icon: Globe2, tone: 'bg-[#0369A1]' },
      { path: '/veridian-trace', label: 'Veridian Trace (APK)', labelHi: 'वेरिडियन ट्रेस (APK पोर्टल)', desc: 'GS1, 7 Custody Events, GACP & ZK', descHi: 'GS1 QR, कस्टडी चेन व GACP जांच', icon: ScanLine, tone: 'bg-[#059669]' },
    ],
  },
  {
    id: 'help',
    label: 'Shop & Help',
    labelHi: 'दुकान और मदद',
    items: [
      { path: '/inputs', label: 'Buy Seeds & Khad', labelHi: 'खाद व बीज खरीदें', desc: 'Online order certified agri inputs', descHi: 'असली बीज, खाद और दवा ऑनलाइन', icon: ShoppingBag, tone: 'bg-[#059669]' },
      { path: '/vendors', label: 'Verified Vendors', labelHi: 'नज़दीकी विक्रेता', desc: 'Direct call, WhatsApp & bulk quote', descHi: 'दुकानदार से सीधा संपर्क करें', icon: Store, tone: 'bg-[#14532D]' },
      { path: '/assistant', label: 'AI Voice Assistant', labelHi: 'बोलकर पूछें (AI)', desc: 'Ask farming questions in Hindi', descHi: 'हिन्दी में बोलकर सलाह लें', icon: Mic, tone: 'bg-[#D97706]' },
    ],
  },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileDrawer, setMobileDrawer] = useState(false);
  const { lang, setLang, t } = useApp();
  const { user } = useAuth();
  const location = useLocation();

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7F4] overflow-x-clip">
      {/* CLEAN SINGLE-ROW FARMER NAVBAR */}
      <header className="sticky top-0 z-40 border-b border-[#DCE4DC] bg-white/95 backdrop-blur-md shadow-xs">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-4 md:px-6 h-16 flex items-center justify-between gap-2">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setMobileDrawer(true)}
              className="lg:hidden rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-2 text-[#0A2F1F]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <NavLink to="/" onClick={() => setOpenMenu(null)} className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#0A2F1F] via-[#059669] to-[#F59E0B] flex items-center justify-center shadow-sm">
                <Sprout className="h-5 w-5 text-white" />
              </div>
              <div className="leading-tight">
                <div className="text-sm font-extrabold tracking-tight text-[#0A2F1F]">
                  ANNADATA <span className="text-[#059669]">AI</span>
                </div>
                <div className="hidden sm:block text-[10px] font-semibold text-[#6B7E72]">
                  {t('Smart Kisan App', 'स्मार्ट किसान साथी')}
                </div>
              </div>
            </NavLink>
          </div>

          {/* Center Clean Navigation (Desktop) */}
          <nav className="hidden lg:flex items-center gap-1.5">
            <NavLink
              to="/"
              end
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-colors',
                  isActive ? 'bg-[#0A2F1F] text-white shadow-sm' : 'text-[#2D3E34] hover:bg-[#ECF1EC]'
                )
              }
            >
              <Home className="h-3.5 w-3.5" />
              {t('Home', 'होम')}
            </NavLink>

            {FARMER_NAV.map((grp) => {
              const isOpen = openMenu === grp.id;
              const hasActive = grp.items.some((i) => i.path === location.pathname);
              return (
                <div key={grp.id} className="relative">
                  <button
                    onClick={() => setOpenMenu(isOpen ? null : grp.id)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs font-bold transition-colors',
                      isOpen || hasActive
                        ? 'bg-[#E6F7F0] text-[#0A2F1F] border border-[#A7F3D0]'
                        : 'text-[#2D3E34] hover:bg-[#ECF1EC] border border-transparent'
                    )}
                  >
                    {t(grp.label, grp.labelHi)}
                    <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', isOpen && 'rotate-180')} />
                  </button>

                  {isOpen && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setOpenMenu(null)} />
                      <div className="absolute left-0 top-12 z-20 w-[330px] rounded-2xl border border-[#DCE4DC] bg-white p-2.5 shadow-2xl grid grid-cols-1 gap-1">
                        {grp.items.map((item) => {
                          const Icon = item.icon;
                          return (
                            <NavLink
                              key={item.path}
                              to={item.path}
                              onClick={() => setOpenMenu(null)}
                              className={({ isActive }) =>
                                cn(
                                  'flex items-center gap-3 rounded-xl p-2.5 transition-colors',
                                  isActive ? 'bg-[#E6F7F0] text-[#0A2F1F]' : 'hover:bg-[#F4F7F4]'
                                )
                              }
                            >
                              <div className={cn('h-9 w-9 rounded-xl text-white flex items-center justify-center shrink-0', item.tone)}>
                                <Icon className="h-4.5 w-4.5" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-extrabold text-[#0F1F18] truncate">
                                  {t(item.label, item.labelHi)}
                                </div>
                                <div className="text-[11px] text-[#5B6D62] truncate">
                                  {t(item.desc, item.descHi)}
                                </div>
                              </div>
                            </NavLink>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2">
            <GoogleTranslateBridge />
            <div
              className="notranslate inline-flex items-center gap-1 rounded-full border border-[#DCE4DC] bg-[#F4F7F4] px-2.5 py-1 text-xs font-bold text-[#0A2F1F]"
              translate="no"
              title="Translate whole website (13 languages · Offline + Google Live Translate)"
            >
              <Languages className="h-3.5 w-3.5 text-[#059669] shrink-0" />
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as Language)}
                className="notranslate bg-transparent text-[11px] sm:text-xs font-bold text-[#0A2F1F] focus:outline-none cursor-pointer max-w-[78px] sm:max-w-none"
                translate="no"
                aria-label="Whole Website Language"
              >
                {LANG_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code} className="notranslate" translate="no">
                    {opt.native} ({opt.flag})
                  </option>
                ))}
              </select>
            </div>

            <NavLink
              to="/anumaan"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                cn(
                  'hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-2 text-xs font-extrabold transition-colors shrink-0',
                  isActive ? 'bg-[#4338CA] text-white shadow-sm' : 'text-[#312E81] bg-[#EEF2FF] hover:bg-[#E0E7FF] border border-[#C7D2FE]'
                )
              }
              title="Anumaan Portal (4 Integrated AI & Voice Modules)"
            >
              <Sprout className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline">Anumaan</span>
            </NavLink>

            <NavLink
              to="/veridian-trace"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                cn(
                  'hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 sm:px-3.5 py-2 text-xs font-bold transition-colors shrink-0',
                  isActive ? 'bg-[#059669] text-white shadow-sm' : 'text-[#065F46] bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0]'
                )
              }
              title="Veridian Trace Portal"
            >
              <ScanLine className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline">Veridian Trace</span>
            </NavLink>

            <NavLink
              to="/assistant"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#D97706] hover:bg-[#B45309] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm"
            >
              <Mic className="h-3.5 w-3.5" />
              <span>{t('Ask AI', 'बोलकर पूछें')}</span>
            </NavLink>

            <NavLink
              to="/auth"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0A2F1F] hover:bg-[#14532D] pl-1.5 pr-3 py-1 text-xs font-bold text-white shadow-sm"
            >
              <span className="h-6 w-6 rounded-full bg-[#10B981] flex items-center justify-center text-[11px] font-extrabold">
                {user ? user.name.slice(0, 1).toUpperCase() : <UserCheck className="h-3.5 w-3.5" />}
              </span>
              <span className="hidden sm:inline max-w-[90px] truncate">{user ? user.name.split(' ')[0] : t('Login', 'लॉगिन')}</span>
            </NavLink>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Menu */}
      {mobileDrawer && (
        <div className="fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileDrawer(false)} />
          <div className="relative z-10 w-[300px] max-w-[88vw] h-full bg-white flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-4 py-4 bg-[#0A2F1F] text-white">
              <div className="font-extrabold text-sm">{t('All Farming Tools', 'सभी किसान सुविधाएँ')}</div>
              <button onClick={() => setMobileDrawer(false)} className="rounded-lg p-1 hover:bg-white/15">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {/* Quick Portal Shortcuts for Mobile */}
              <div className="grid grid-cols-2 gap-2">
                <NavLink
                  to="/anumaan"
                  onClick={() => setMobileDrawer(false)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] px-2.5 py-2.5 text-xs font-extrabold text-[#312E81]"
                >
                  <Sprout className="h-3.5 w-3.5" /> Anumaan
                </NavLink>
                <NavLink
                  to="/veridian-trace"
                  onClick={() => setMobileDrawer(false)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-2.5 text-xs font-extrabold text-[#065F46]"
                >
                  <ScanLine className="h-3.5 w-3.5" /> Veridian
                </NavLink>
                <NavLink
                  to="/assistant"
                  onClick={() => setMobileDrawer(false)}
                  className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-[#D97706] px-2.5 py-2.5 text-xs font-extrabold text-white"
                >
                  <Mic className="h-3.5 w-3.5" /> {t('Ask AI Voice Assistant', 'बोलकर पूछें (AI सहायक)')}
                </NavLink>
              </div>
              {FARMER_NAV.map((grp) => (
                <div key={grp.id}>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#059669] px-2 mb-1.5">
                    {t(grp.label, grp.labelHi)}
                  </div>
                  <div className="space-y-1">
                    {grp.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          onClick={() => setMobileDrawer(false)}
                          className={({ isActive }) =>
                            cn(
                              'flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-xs font-bold',
                              isActive ? 'bg-[#E6F7F0] text-[#0A2F1F]' : 'text-[#2D3E34] hover:bg-[#F4F7F4]'
                            )
                          }
                        >
                          <div className={cn('h-8 w-8 rounded-lg text-white flex items-center justify-center shrink-0', item.tone)}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate">{t(item.label, item.labelHi)}</div>
                            <div className="text-[10px] font-normal text-[#5B6D62] truncate">{t(item.desc, item.descHi)}</div>
                          </div>
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-[1380px] w-full mx-auto px-3 sm:px-4 md:px-6 py-4 sm:py-6 pb-8 lg:pb-6">
        {children}
      </main>

      {/* Global Footer Shown on Every Page */}
      <div className="relative z-10 pb-16 lg:pb-0">
        <Footer />
      </div>

      {/* Mobile Bottom Thumb-Friendly Quick Dock */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white/95 backdrop-blur border-t border-[#DCE4DC] grid grid-cols-5 px-1">
        {[
          { to: '/', label: t('Home', 'होम'), icon: Home },
          { to: '/view', label: t('3D GPS', '3D मैप'), icon: Box },
          { to: '/crop-doctor', label: t('Disease', 'रोग AI'), icon: Bug },
          { to: '/bori-counter', label: t('Bori', 'बोरी'), icon: Camera },
          { to: '/mandi', label: t('Mandi', 'मंडी'), icon: Store },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold',
                  isActive ? 'text-[#059669]' : 'text-[#5B6D62]'
                )
              }
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};
