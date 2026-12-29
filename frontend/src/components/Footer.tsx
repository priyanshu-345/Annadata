import React from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Globe2,
  Languages,
  Mail,
  MapPin,
  Mic,
  Phone,
  ShieldCheck,
  Smartphone,
  Sprout,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LANG_OPTIONS } from '../i18n/translations';

export const Footer: React.FC = () => {
  const { lang, t } = useApp();
  const activeLang = LANG_OPTIONS.find((l) => l.code === lang);

  return (
    <footer className="relative z-10 mt-12 border-t border-[#1C4733] bg-[#072116] text-[#D1E7DA]">
      <div className="max-w-[1380px] mx-auto px-4 md:px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
          {/* Brand & Mission */}
          <div className="lg:col-span-4 space-y-3.5">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#10B981] to-[#F59E0B] flex items-center justify-center shadow">
                <Sprout className="h-5 w-5 text-white" />
              </div>
              <div>
                <div className="text-base font-extrabold tracking-tight text-white">
                  ANNADATA <span className="text-[#34D399]">AI</span>
                </div>
                <div className="text-[11px] font-semibold text-[#8EC5A6]">
                  AGRI-NEXUS · Complete Smart Farming OS
                </div>
              </div>
            </Link>
            <p className="text-xs leading-relaxed text-[#A8CCB8]">
              {t(
                'End-to-end digital agriculture platform built for Indian farmers — covering GPS Bigha/Biswa mapping, soil testing, AI crop planning, leaf disease camera, live bori counting, 3D digital twin, real-time vendor connectivity, mandi profit analytics & blockchain QR traceability.',
                'भारतीय किसानों के लिए सम्पूर्ण डिजिटल खेती प्लेटफ़ॉर्म — GPS बीघा/बिसवा मापन, मिट्टी जाँच, AI फसल सलाह, रोग कैमरा, बोरी गिनती, 3D खेत, लाइव वेंडर कनेक्ट, मंडी भाव और QR पासपोर्ट।'
              )}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-1 text-[10px] font-bold text-[#FDE68A]">
                <Languages className="h-3 w-3" /> 13 Languages ({activeLang?.native || 'English'})
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-1 text-[10px] font-bold text-[#6EE7B7]">
                <ShieldCheck className="h-3 w-3" /> Supabase + Real ML Models
              </span>
            </div>
            {/* Official Mobile APK Download Button */}
            <div className="pt-2">
              <a
                href="/annadata-ai.apk"
                download="Annadata-AI.apk"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#059669] to-[#10B981] hover:from-[#047857] hover:to-[#059669] px-4 py-2.5 text-xs font-extrabold text-white shadow-lg border border-emerald-400/30 transition-all"
              >
                <Smartphone className="h-4 w-4 shrink-0" />
                <span>{t('Download Android App (APK)', 'एंड्रॉइड ऐप डाउनलोड करें (APK)')}</span>
                <Download className="h-3.5 w-3.5 shrink-0" />
              </a>
              <p className="mt-1.5 text-[10px] text-[#8EC5A6]">
                {t('Mobile-responsive app • Allow "Install unknown apps" once to install.', 'मोबाइल में इंस्टॉल करने के लिए "Unknown apps" की अनुमति एक बार दें।')}
              </p>
            </div>
          </div>

          {/* Column 1: Farm, GPS & Soil */}
          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#FDE68A]">
              {t('Farm & Soil', 'खेत और मिट्टी')}
            </h3>
            <ul className="space-y-1.5 text-xs">
              <li><Link to="/view" className="hover:text-white transition-colors">3D Khet &amp; Digital Twin</Link></li>
              <li><Link to="/land-measurer" className="hover:text-white transition-colors">GPS Fields Measure</Link></li>
              <li><Link to="/geopulse" className="hover:text-white transition-colors">GeoPulse Timeline</Link></li>
              <li><Link to="/soil" className="hover:text-white transition-colors">Soil Health &amp; AgroLens</Link></li>
              <li><Link to="/dairy" className="hover:text-white transition-colors">Smart Dairy &amp; Cattle AI</Link></li>
              <li><Link to="/farm-profile" className="hover:text-white transition-colors">My Profile &amp; Plots</Link></li>
              <li><Link to="/irrigation" className="hover:text-white transition-colors">Smart Irrigation</Link></li>
            </ul>
          </div>

          {/* Column 2: Crop, AI & Care */}
          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#FDE68A]">
              {t('Crop & AI Care', 'फसल और AI सलाह')}
            </h3>
            <ul className="space-y-1.5 text-xs">
              <li><Link to="/crop-planner" className="hover:text-white transition-colors">AI Crop Planner</Link></li>
              <li><Link to="/seeds-fertilizer" className="hover:text-white transition-colors">Seeds &amp; Fertilizer Calc</Link></li>
              <li><Link to="/weather" className="hover:text-white transition-colors">Weather Intelligence</Link></li>
              <li><Link to="/crop-doctor" className="hover:text-white transition-colors">Leaf Disease Camera AI</Link></li>
              <li><Link to="/anumaan" className="hover:text-white transition-colors font-semibold text-[#A5B4FC]">Anumaan Portal</Link></li>
              <li><Link to="/pest-weed" className="hover:text-white transition-colors">Pest &amp; Weed Guide</Link></li>
            </ul>
          </div>

          {/* Column 3: Harvest, Mandi & Store */}
          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#FDE68A]">
              {t('Market & Trade', 'मंडी, दुकान व निर्यात')}
            </h3>
            <ul className="space-y-1.5 text-xs">
              <li><Link to="/bori-counter" className="hover:text-white transition-colors">Live Bori Box Counter</Link></li>
              <li><Link to="/quality-grading" className="hover:text-white transition-colors">AI Quality Grading &amp; Buyers</Link></li>
              <li><Link to="/mandi" className="hover:text-white transition-colors">Mandi Prices &amp; Profit</Link></li>
              <li><Link to="/export" className="hover:text-white transition-colors">Export &amp; QR Passport</Link></li>
              <li><Link to="/veridian-trace" className="hover:text-white transition-colors">Veridian Trace (APK)</Link></li>
              <li><Link to="/inputs" className="hover:text-white transition-colors">Online Agri Store</Link></li>
              <li><Link to="/vendors" className="hover:text-white transition-colors">Live Vendor Connect</Link></li>
            </ul>
          </div>

          {/* Column 4: Support, Helplines & Official Portals */}
          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#FDE68A]">
              {t('Kisan Help & Portals', 'किसान सहायता')}
            </h3>
            <ul className="space-y-2 text-xs">
              <li className="flex items-center gap-1.5 text-[#FDE68A] font-bold">
                <Phone className="h-3.5 w-3.5 shrink-0" />
                <a href="tel:18001801551" className="hover:underline">Kisan Call: 1800-180-1551</a>
              </li>
              <li><a href="https://pmkisan.gov.in/" target="_blank" rel="noreferrer" className="hover:text-white inline-flex items-center gap-1"><Globe2 className="h-3 w-3" /> PM-KISAN Official</a></li>
              <li><a href="https://enam.gov.in/" target="_blank" rel="noreferrer" className="hover:text-white inline-flex items-center gap-1"><Globe2 className="h-3 w-3" /> e-NAM Mandi Portal</a></li>
              <li><a href="https://soilhealth.dac.gov.in/" target="_blank" rel="noreferrer" className="hover:text-white inline-flex items-center gap-1"><Globe2 className="h-3 w-3" /> Soil Health Card</a></li>
              <li><Link to="/anumaan" className="hover:text-white transition-colors">Anumaan (4 AI &amp; Voice Tools)</Link></li>
              <li><Link to="/assistant" className="hover:text-white inline-flex items-center gap-1 text-[#FDE68A] font-semibold"><Mic className="h-3 w-3" /> AI Voice Assistant</Link></li>
            </ul>
          </div>
        </div>

        {/* Honest Transparency Bar */}
        <div className="mt-8 pt-5 border-t border-white/10 grid grid-cols-1 md:grid-cols-12 gap-4 items-center text-[11px] text-[#8EC5A6]">
          <div className="md:col-span-8 leading-relaxed">
            <strong className="text-[#D1E7DA]">Data &amp; AI Honesty Note:</strong> Live weather forecasts use Open-Meteo (`ECMWF / GFS / ICON`). Mandi ML reference uses uploaded Agmarknet snapshot (`04/03/2019`) alongside live Google News RSS search &amp; editable local rates. AI disease/soil predictions are advisory tools — verify critical treatments with an agronomist/KVK officer. Vendor directory has zero fake pre-saved data.
          </div>
          <div className="md:col-span-4 flex flex-wrap md:justify-end gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3 text-[#34D399]" /> India</span>
            <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3 text-[#34D399]" /> Support via Help Desk</span>
          </div>
        </div>

        {/* Bottom Copyright Row */}
        <div className="mt-4 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#8EC5A6]">
          <div>© {new Date().getFullYear()} Annadata · AGRI-NEXUS AI. Built for Indian Farmers.</div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/auth" className="hover:text-white">Farmer Login</Link>
            <Link to="/vendors" className="hover:text-white">Vendor Register</Link>
            <Link to="/export" className="hover:text-white">QR Traceability</Link>
            <Link to="/veridian-trace" className="hover:text-white">Veridian Trace</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
