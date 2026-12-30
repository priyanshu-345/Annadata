import React from 'react';
import { Link } from 'react-router-dom';
import { Download, Phone, Smartphone, Sprout } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const Footer: React.FC = () => {
  const { t } = useApp();

  return (
    <footer className="relative z-10 mt-8 border-t border-[#1C4733] bg-[#072116] text-[#D1E7DA]">
      <div className="max-w-[1380px] mx-auto px-4 md:px-6 py-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
          <Link to="/" className="inline-flex items-center gap-2 font-extrabold text-white">
            <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#10B981] to-[#F59E0B] flex items-center justify-center">
              <Sprout className="h-4 w-4 text-white" />
            </span>
            ANNADATA <span className="text-[#34D399]">AI</span>
          </Link>
          <a href="tel:18001801551" className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 font-bold text-[#FDE68A] hover:bg-white/20">
            <Phone className="h-3 w-3" /> 1800-180-1551
          </a>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-semibold">
          <Link to="/land-measurer" className="hover:text-white">{t('Bigha', 'बीघा')}</Link>
          <Link to="/soil" className="hover:text-white">{t('Soil', 'मिट्टी')}</Link>
          <Link to="/dairy" className="hover:text-white">{t('Dairy', 'डेयरी')}</Link>
          <Link to="/crop-doctor" className="hover:text-white">{t('Disease AI', 'रोग AI')}</Link>
          <Link to="/quality-grading" className="hover:text-white">{t('Quality', 'क्वालिटी')}</Link>
          <Link to="/mandi" className="hover:text-white">{t('Mandi', 'मंडी')}</Link>
          <Link to="/assistant" className="hover:text-white text-[#FDE68A]">{t('Voice AI', 'बोलकर पूछें')}</Link>
        </div>

        <a
          href="/annadata-ai.apk"
          download="Annadata-AI.apk"
          className="inline-flex items-center gap-2 rounded-full bg-[#059669] hover:bg-[#047857] px-4 py-2 text-xs font-extrabold text-white shadow shrink-0"
        >
          <Smartphone className="h-3.5 w-3.5" />
          {t('Download App (APK)', 'ऐप डाउनलोड (APK)')}
          <Download className="h-3.5 w-3.5" />
        </a>
      </div>
    </footer>
  );
};
