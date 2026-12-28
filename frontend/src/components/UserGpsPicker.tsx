import React, { useEffect, useState } from 'react';
import { CheckCircle2, Crosshair, Loader2, MapPin, Mic, MicOff, Search, X } from 'lucide-react';
import { API_BASE_URL } from '../config/apiBase';

export interface UserGpsLocation {
  lat: number;
  lng: number;
  label: string;
  source: 'gps' | 'search' | 'manual';
  accuracyM?: number;
  updatedAt: string;
}

export const USER_GPS_STORAGE_KEY = 'annadata_user_gps_v1';

export function readStoredUserGps(): UserGpsLocation | null {
  try {
    const raw = localStorage.getItem(USER_GPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.lat === 'number' &&
      typeof parsed?.lng === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng) &&
      parsed.lat >= -90 &&
      parsed.lat <= 90 &&
      parsed.lng >= -180 &&
      parsed.lng <= 180
    ) {
      return parsed as UserGpsLocation;
    }
  } catch {
    // ignore corrupt storage
  }
  return null;
}

export function saveStoredUserGps(loc: UserGpsLocation | null): void {
  try {
    if (!loc) localStorage.removeItem(USER_GPS_STORAGE_KEY);
    else localStorage.setItem(USER_GPS_STORAGE_KEY, JSON.stringify(loc));
    window.dispatchEvent(new CustomEvent('annadata-gps-changed', { detail: loc }));
  } catch {
    // ignore storage errors
  }
}

export function useUserGps() {
  const [userGps, setUserGpsState] = useState<UserGpsLocation | null>(() => readStoredUserGps());

  useEffect(() => {
    const handler = (ev: Event) => {
      const ce = ev as CustomEvent<UserGpsLocation | null>;
      setUserGpsState(ce.detail ?? readStoredUserGps());
    };
    window.addEventListener('annadata-gps-changed', handler);
    return () => window.removeEventListener('annadata-gps-changed', handler);
  }, []);

  const setUserGps = (loc: UserGpsLocation | null) => {
    setUserGpsState(loc);
    saveStoredUserGps(loc);
  };

  return { userGps, setUserGps };
}

interface SearchHit {
  name: string;
  admin1: string;
  admin2: string;
  lat: number;
  lng: number;
}

interface UserGpsPickerProps {
  value: UserGpsLocation | null;
  onSelect: (loc: UserGpsLocation) => void;
  onClear?: () => void;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

const SEARCH_API = `${API_BASE_URL}/api/weather/search`;

export const UserGpsPicker: React.FC<UserGpsPickerProps> = ({
  value,
  onSelect,
  onClear,
  title = 'Choose Your Exact Farm GPS Location',
  subtitle = 'We never auto-load a fake location. Select your live GPS, search your village/city, or paste coordinates from Google Maps.',
  compact = false,
}) => {
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searchSource, setSearchSource] = useState<string | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);

  const [manualCoord, setManualCoord] = useState(value ? `${value.lat.toFixed(6)}, ${value.lng.toFixed(6)}` : '');
  const [manualLabel, setManualLabel] = useState(value?.label || '');

  const handleUseLiveGps = () => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Your browser does not support Geolocation. Search your village or paste coordinates below.');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Number(pos.coords.accuracy.toFixed(1));
        setGpsBusy(false);
        onSelect({
          lat,
          lng,
          label: `My Live GPS (±${acc} m)`,
          source: 'gps',
          accuracyM: acc,
          updatedAt: new Date().toISOString(),
        });
      },
      (err) => {
        setGpsBusy(false);
        setGpsError(`GPS permission/signal error: ${err.message}. Please allow location access, search your village, or paste Google Maps Lat/Lng.`);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const runSearchQuery = async (rawQ: string) => {
    const q = rawQ.trim();
    if (q.length < 2) {
      setGpsError('Type or speak at least 2 letters of your village, tehsil, or city.');
      return;
    }
    setGpsError(null);
    setSearching(true);
    // Try FastAPI backend first, then fall back DIRECTLY to Open-Meteo HTTPS geocoding (works on Netlify & APK!)
    try {
      const res = await fetch(`${SEARCH_API}?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = await res.json();
        if ((data.results || []).length > 0) {
          setHits(data.results);
          setSearchSource(data.source || 'backend');
          setSearching(false);
          return;
        }
      }
    } catch {
      // Fall through to direct Open-Meteo geocoding
    }
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&format=json&countryCode=IN`;
      const r2 = await fetch(url);
      if (r2.ok) {
        const d2 = await r2.json();
        const mapped: SearchHit[] = (d2.results || []).map((r: { name: string; admin1?: string; admin2?: string; latitude: number; longitude: number }) => ({
          name: r.name,
          admin1: r.admin1 || '',
          admin2: r.admin2 || '',
          lat: r.latitude,
          lng: r.longitude,
        }));
        setHits(mapped);
        setSearchSource('open-meteo-live');
        if (mapped.length === 0) {
          setGpsError(`No location matched "${q}". Try your nearest town or paste Lat, Lng.`);
        }
      } else {
        setGpsError(`No location matched "${q}".`);
      }
    } catch {
      setGpsError('Location search unavailable offline. Use Live GPS or paste Lat, Lng.');
    } finally {
      setSearching(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearchQuery(query);
  };

  const handleVoiceLocationSearch = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => { lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onerror: () => void; onend: () => void; start: () => void };
      webkitSpeechRecognition?: new () => { lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onerror: () => void; onend: () => void; start: () => void };
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setGpsError('Voice mic requires Chrome/Edge or Android WebView speech support.');
      return;
    }
    const rec = new SR();
    rec.lang = 'hi-IN';
    rec.interimResults = false;
    setVoiceListening(true);
    setGpsError(null);
    rec.onresult = (ev) => {
      const spoken = (ev.results?.[0]?.[0]?.transcript || '').trim();
      if (spoken) {
        setQuery(spoken);
        runSearchQuery(spoken);
      }
    };
    rec.onerror = () => setVoiceListening(false);
    rec.onend = () => setVoiceListening(false);
    rec.start();
  };

  const handleManualApply = (e: React.FormEvent) => {
    e.preventDefault();
    setGpsError(null);
    const cleaned = manualCoord.replace(/[^\d.,\-+\s]/g, ' ').trim();
    const parts = cleaned.split(/[\s,]+/).filter(Boolean);
    if (parts.length < 2) {
      setGpsError('Enter both Latitude and Longitude separated by comma (e.g. 26.8467, 80.9462).');
      return;
    }
    const lat = Number(parts[0]);
    const lng = Number(parts[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setGpsError('Invalid coordinates. Latitude must be -90..90 and Longitude -180..180.');
      return;
    }
    onSelect({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      label: manualLabel.trim() || `Custom Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      source: 'manual',
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className={`rounded-2xl border border-[#C6E6CE] bg-white shadow-sm ${compact ? 'p-3.5 space-y-3' : 'p-5 space-y-4'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-[#0A2F1F] font-extrabold text-sm sm:text-base">
            <MapPin className="h-4 w-4 text-[#059669]" />
            {title}
          </div>
          {!compact && <p className="text-xs text-[#46574E] mt-1">{subtitle}</p>}
        </div>
        {value && onClear && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] hover:bg-[#FEE2E2] hover:text-[#991B1B] px-2.5 py-1 text-[11px] font-bold text-[#46574E]"
          >
            <X className="h-3 w-3" /> Clear GPS
          </button>
        )}
      </div>

      {value && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2 text-xs text-[#065F46] flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            Active: {value.label}
          </span>
          <code className="text-[11px] bg-white/80 px-2 py-0.5 rounded border border-[#A7F3D0] tabular-nums">
            {value.lat.toFixed(6)}, {value.lng.toFixed(6)}
          </code>
        </div>
      )}

      {gpsError && (
        <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] px-3 py-2 text-xs font-semibold text-[#92400E]">
          {gpsError}
        </div>
      )}

      <div className={`grid grid-cols-1 ${compact ? 'lg:grid-cols-3' : 'md:grid-cols-3'} gap-3`}>
        {/* Option 1: Device Live GPS */}
        <div className="rounded-xl bg-[#F4FAF5] border border-[#DCE4DC] p-3 flex flex-col justify-between gap-2">
          <div>
            <div className="text-[11px] font-extrabold text-[#0A2F1F] uppercase">Option 1 · Live Device GPS</div>
            <div className="text-[11px] text-[#5B6D62] mt-0.5">Fetch your exact current phone/laptop coordinates.</div>
          </div>
          <button
            type="button"
            onClick={handleUseLiveGps}
            disabled={gpsBusy}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] disabled:opacity-60 py-2 text-xs font-bold text-white"
          >
            {gpsBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crosshair className="h-3.5 w-3.5 text-[#34D399]" />}
            {gpsBusy ? 'Detecting GPS...' : 'Use My Live GPS'}
          </button>
        </div>

        {/* Option 2: Village / City / District Search + Voice Mic */}
        <form onSubmit={handleSearch} className="rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-3 space-y-2">
          <div className="text-[11px] font-extrabold text-[#0A2F1F] uppercase">Option 2 · Search or Speak Village</div>
          <div className="flex gap-1.5">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Barabanki, Nashik, Lucknow"
              className="w-full min-w-0 rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 text-xs font-semibold"
            />
            <button
              type="button"
              onClick={handleVoiceLocationSearch}
              title="Speak village / city name"
              className={`inline-flex items-center justify-center rounded-lg px-2.5 text-xs font-bold text-white shrink-0 cursor-pointer ${voiceListening ? 'bg-red-600 animate-pulse' : 'bg-[#D97706] hover:bg-[#B45309]'}`}
            >
              {voiceListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center justify-center rounded-lg bg-[#0369A1] hover:bg-[#075985] px-2.5 text-xs font-bold text-white shrink-0 cursor-pointer"
            >
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            </button>
          </div>
          {hits.length > 0 && (
            <div className="max-h-[120px] overflow-y-auto space-y-1 pr-1">
              {hits.map((h, i) => (
                <button
                  type="button"
                  key={`${h.name}-${h.lat}-${i}`}
                  onClick={() => {
                    onSelect({
                      lat: Number(h.lat.toFixed(6)),
                      lng: Number(h.lng.toFixed(6)),
                      label: [h.name, h.admin2, h.admin1].filter(Boolean).join(', '),
                      source: 'search',
                      updatedAt: new Date().toISOString(),
                    });
                    setHits([]);
                    setQuery('');
                  }}
                  className="w-full text-left rounded-lg bg-white hover:bg-[#E4F2E8] border border-[#DCE4DC] px-2 py-1 text-[11px]"
                >
                  <div className="font-bold text-[#0A2F1F] truncate">
                    {h.name}{h.admin2 ? `, ${h.admin2}` : ''}
                  </div>
                  <div className="text-[10px] text-[#5B6D62] tabular-nums">
                    {h.admin1} · {h.lat.toFixed(4)}, {h.lng.toFixed(4)}
                  </div>
                </button>
              ))}
              {searchSource && <div className="text-[9px] text-[#5B6D62]">Source: {searchSource}</div>}
            </div>
          )}
        </form>

        {/* Option 3: Manual Google Maps Lat, Lng */}
        <form onSubmit={handleManualApply} className="rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-3 space-y-2">
          <div className="text-[11px] font-extrabold text-[#0A2F1F] uppercase">Option 3 · Paste Lat, Lng</div>
          <input
            value={manualCoord}
            onChange={(e) => setManualCoord(e.target.value)}
            placeholder="26.8467, 80.9462 (from Google Maps)"
            className="w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums"
          />
          <div className="flex gap-1.5">
            <input
              value={manualLabel}
              onChange={(e) => setManualLabel(e.target.value)}
              placeholder="Field name (optional)"
              className="w-full min-w-0 rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-1 text-[11px]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#D97706] hover:bg-[#B45309] px-3 py-1 text-xs font-bold text-white shrink-0"
            >
              Set
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
