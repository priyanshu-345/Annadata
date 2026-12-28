import React, { createContext, useContext, useEffect, useState } from 'react';
import { FarmPlot, Language, LedgerEntry, TraceabilityBatch, UserRole } from '../types';
import { INITIAL_BATCHES, INITIAL_FARMS, INITIAL_LEDGER } from '../data/farmData';
import { applyDomTranslation, translatePhrase, VALID_LANG_CODES } from '../i18n/translations';

interface AppContextValue {
  lang: Language;
  setLang: (l: Language) => void;
  t: (en: string, hi: string) => string;
  role: UserRole;
  setRole: (r: UserRole) => void;
  farms: FarmPlot[];
  activeFarmId: string;
  setActiveFarmId: (id: string) => void;
  activeFarm: FarmPlot;
  updateFarm: (updated: FarmPlot) => void;
  addFarm: (farm: FarmPlot) => void;
  ledger: LedgerEntry[];
  addLedgerEntry: (entry: Omit<LedgerEntry, 'id'>) => void;
  deleteLedgerEntry: (id: string) => void;
  batches: TraceabilityBatch[];
  addBatch: (batch: TraceabilityBatch) => void;
  offlineSavedTips: string[];
  toggleSaveTip: (tip: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_KEY = 'annadata_agri_nexus_state_v1';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const v = localStorage.getItem('annadata_lang_v1');
      if (v && VALID_LANG_CODES.has(v)) return v as Language;
    } catch {}
    return 'en';
  });
  const setLang = (l: Language) => {
    setLangState(l);
    try {
      localStorage.setItem('annadata_lang_v1', l);
    } catch {}
  };
  const [role, setRole] = useState<UserRole>('farmer');
  const [farms, setFarms] = useState<FarmPlot[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.farms) && parsed.farms.length > 0) return parsed.farms;
      }
    } catch {}
    return INITIAL_FARMS;
  });
  const [activeFarmId, setActiveFarmId] = useState<string>(() => farms[0]?.id || INITIAL_FARMS[0].id);
  const [ledger, setLedger] = useState<LedgerEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.ledger)) return parsed.ledger;
      }
    } catch {}
    return INITIAL_LEDGER;
  });
  const [batches, setBatches] = useState<TraceabilityBatch[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.batches)) return parsed.batches;
      }
    } catch {}
    return INITIAL_BATCHES;
  });
  const [offlineSavedTips, setOfflineSavedTips] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.offlineSavedTips)) return parsed.offlineSavedTips;
      }
    } catch {}
    return [
      'Wheat CRI stage irrigation: 20–25 days after sowing is critical for root crown development.',
      'Hold foliar spraying when rain probability exceeds 40% within 24 hours.',
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ farms, ledger, batches, offlineSavedTips })
      );
    } catch {}
  }, [farms, ledger, batches, offlineSavedTips]);

  const activeFarm = farms.find((f) => f.id === activeFarmId) || farms[0];

  const t = (en: string, hi: string) => translatePhrase(en, hi, lang);

  // Track previous lang so English initial load performs ZERO unnecessary DOM walks!
  const prevLangRef = React.useRef<Language>(lang);
  useEffect(() => {
    document.documentElement.lang = lang;
    const prevLang = prevLangRef.current;
    prevLangRef.current = lang;
    if (lang === 'en' && prevLang === 'en') {
      return;
    }
    const runPass = () => applyDomTranslation(document.getElementById('root'), lang);
    const id1 = window.setTimeout(runPass, 60);
    const id2 = window.setTimeout(runPass, 450);
    let debounceTimer: number | null = null;
    const observer = new MutationObserver(() => {
      if (lang === 'en') return;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(runPass, 260);
    });
    const root = document.getElementById('root');
    if (root && lang !== 'en') {
      observer.observe(root, { childList: true, subtree: true });
    }
    return () => {
      window.clearTimeout(id1);
      window.clearTimeout(id2);
      if (debounceTimer) window.clearTimeout(debounceTimer);
      observer.disconnect();
    };
  }, [lang]);

  const updateFarm = (updated: FarmPlot) => {
    setFarms((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
  };

  const addFarm = (farm: FarmPlot) => {
    setFarms((prev) => [...prev, farm]);
    setActiveFarmId(farm.id);
  };

  const addLedgerEntry = (entry: Omit<LedgerEntry, 'id'>) => {
    setLedger((prev) => [{ ...entry, id: `lg-${Date.now()}` }, ...prev]);
  };

  const deleteLedgerEntry = (id: string) => {
    setLedger((prev) => prev.filter((e) => e.id !== id));
  };

  const addBatch = (batch: TraceabilityBatch) => {
    setBatches((prev) => [batch, ...prev]);
  };

  const toggleSaveTip = (tip: string) => {
    setOfflineSavedTips((prev) => (prev.includes(tip) ? prev.filter((x) => x !== tip) : [tip, ...prev]));
  };

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        t,
        role,
        setRole,
        farms,
        activeFarmId,
        setActiveFarmId,
        activeFarm,
        updateFarm,
        addFarm,
        ledger,
        addLedgerEntry,
        deleteLedgerEntry,
        batches,
        addBatch,
        offlineSavedTips,
        toggleSaveTip,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
