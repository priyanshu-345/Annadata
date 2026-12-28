import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';

declare global {
  interface Window {
    google?: {
      translate?: {
        TranslateElement?: new (
          options: {
            pageLanguage: string;
            includedLanguages: string;
            autoDisplay: boolean;
            multilanguagePage?: boolean;
          },
          elementId: string
        ) => unknown;
      };
    };
    googleTranslateElementInit?: () => void;
    __annadataGtLoaded?: boolean;
  }
}

const INCLUDED_LANGS = 'en,hi,pa,mr,bho,gu,bn,ta,te,kn,ml,or,ur';
const SCRIPT_ID = 'annadata-google-translate-sdk';

function setGoogTransCookie(targetLang: string) {
  const host = window.location.hostname;
  const val = targetLang === 'en' ? '' : `/en/${targetLang}`;
  const expire = targetLang === 'en' ? '; expires=Thu, 01 Jan 1970 00:00:00 UTC' : '';
  document.cookie = `googtrans=${val}; path=/${expire}`;
  if (host && host.includes('.')) {
    document.cookie = `googtrans=${val}; path=/; domain=.${host}${expire}`;
  }
}

function triggerSelect(targetLang: string): boolean {
  const combo = document.querySelector<HTMLSelectElement>('select.goog-te-combo');
  if (!combo) return false;
  if (targetLang === 'en') {
    if (combo.value !== '') {
      combo.value = '';
      combo.dispatchEvent(new Event('change'));
    }
    return true;
  }
  const hasOption = Array.from(combo.options).some((o) => o.value === targetLang);
  if (!hasOption) return false;
  if (combo.value !== targetLang) {
    combo.value = targetLang;
    combo.dispatchEvent(new Event('change'));
  } else {
    // Re-dispatch gently on route changes so newly mounted pages translate too
    combo.dispatchEvent(new Event('change'));
  }
  return true;
}

/**
 * Official Google Translate Website Element bridge synced to Annadata's single navbar language dropdown.
 * - Fails silently offline (native 5-language offline dictionary keeps working with 0 ms latency).
 * - Suppresses Google's top banner via CSS in index.css.
 * - Translates all 25 pages, dynamic API text, tables, and descriptions across 13 Indian/global languages.
 */
export const GoogleTranslateBridge: React.FC = () => {
  const { lang } = useApp();
  const location = useLocation();
  const prevLangRef = useRef<string>(lang);

  useEffect(() => {
    // Performance: NEVER block initial page load fetching Google Translate SDK while on English!
    if (lang === 'en') return;

    window.googleTranslateElementInit = () => {
      try {
        if (!window.google?.translate?.TranslateElement) return;
        const container = document.getElementById('google_translate_element');
        if (!container || container.childNodes.length > 0) return;
        new window.google.translate.TranslateElement(
          {
            pageLanguage: 'en',
            includedLanguages: INCLUDED_LANGS,
            autoDisplay: false,
            multilanguagePage: true,
          },
          'google_translate_element'
        );
        window.__annadataGtLoaded = true;
      } catch {
        // Offline or blocked — keep local native dictionary running cleanly
      }
    };

    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.async = true;
      script.defer = true;
      script.onerror = () => {
        // Graceful offline fallback
      };
      document.body.appendChild(script);
    }
  }, [lang]);

  useEffect(() => {
    const wasNonEn = prevLangRef.current !== 'en';
    prevLangRef.current = lang;

    setGoogTransCookie(lang);

    if (lang === 'en') {
      const isGoogleTranslated =
        document.documentElement.classList.contains('translated-ltr') ||
        document.documentElement.classList.contains('translated-rtl');
      triggerSelect('en');
      if (wasNonEn && isGoogleTranslated) {
        // Clean reload restores original English React text nodes untouched
        window.setTimeout(() => window.location.reload(), 80);
      }
      return;
    }

    // Retry briefly while SDK script initializes, then trigger translation
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      const ok = triggerSelect(lang);
      if (ok || attempts >= 18) {
        window.clearInterval(timer);
      }
    }, 350);

    return () => window.clearInterval(timer);
  }, [lang, location.pathname]);

  return <div id="google_translate_element" className="notranslate hidden" aria-hidden="true" />;
};
