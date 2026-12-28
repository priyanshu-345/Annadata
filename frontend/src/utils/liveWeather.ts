/**
 * Real-time Weather Fetcher (zero stale cache, zero fake hardcoded temps!).
 * Strategy:
 *  1. Calls FastAPI backend /api/weather/intelligence with cache: 'no-store' + cache-buster timestamp.
 *  2. If backend is offline OR returns offline-fallback, fetches LIVE directly from Open-Meteo API
 *     in the browser (no API key required, CORS enabled, real-time ~15-min updates).
 *  3. Reports exact `source` and `isLive` honestly — never disguises fallback numbers as live data.
 */

export interface LiveWeatherBrief {
  tempC: number;
  feelsLikeC: number;
  condition: string;
  wmoCode: number;
  cloudCoverPct: number;
  precipitationMm: number;
  humidityPct: number;
  windKmh: number;
  rain7dMm: number;
  sprayAction: string;
  topAlertTitle: string | null;
  topAlertVariant: 'good' | 'warn' | 'risk';
  source: string;
  isLive: boolean;
  observedAt: string;
  fetchedAt: string;
}

const WMO_TEXT: Record<number, string> = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime Fog',
  51: 'Light Drizzle',
  53: 'Moderate Drizzle',
  55: 'Dense Drizzle',
  61: 'Slight Rain',
  63: 'Moderate Rain',
  65: 'Heavy Rain',
  71: 'Light Snow',
  75: 'Heavy Snow',
  80: 'Slight Rain Showers',
  81: 'Moderate Rain Showers',
  82: 'Heavy Rain Showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm + Hail',
  99: 'Heavy Hailstorm',
};

function windDirLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function classifySpray(tempC: number, rh: number, windKmh: number, rainProb: number, rainMm: number): { status: 'Ideal' | 'Caution' | 'Hold'; reason: string } {
  const reasons: string[] = [];
  let status: 'Ideal' | 'Caution' | 'Hold' = 'Ideal';
  if (rainMm >= 0.4 || rainProb >= 45) {
    status = 'Hold';
    reasons.push(`Rain risk (${rainProb}%, ${rainMm} mm)`);
  }
  if (windKmh > 15) {
    status = 'Hold';
    reasons.push(`High wind (${windKmh} km/h)`);
  } else if (windKmh > 10 && status !== 'Hold') {
    status = 'Caution';
    reasons.push(`Breeze (${windKmh} km/h)`);
  }
  if (tempC >= 33) {
    status = 'Hold';
    reasons.push(`Hot (${tempC}°C)`);
  } else if (tempC < 8 && status !== 'Hold') {
    status = 'Caution';
    reasons.push(`Cold (${tempC}°C)`);
  }
  if (rh < 35 && status === 'Ideal') {
    status = 'Caution';
    reasons.push(`Low RH (${rh}%)`);
  }
  if (rh > 88 && status === 'Ideal') {
    status = 'Caution';
    reasons.push(`High RH (${rh}%)`);
  }
  return { status, reason: reasons.length ? reasons.join(' · ') : 'Calm wind & safe temp' };
}

export async function fetchOpenMeteoDirect(
  lat: number,
  lng: number,
  crop = 'Wheat',
  soilMoisture = 38,
  frostC = 6,
  heatC = 38
) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lng))}` +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m' +
    '&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,wind_speed_10m,weather_code' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,relative_humidity_2m_mean,uv_index_max,et0_fao_evapotranspiration,sunrise,sunset' +
    '&forecast_days=15&timezone=auto' +
    `&_t=${Date.now()}`;

  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const data = await res.json();
  const c = data.current || {};
  const d = data.daily || {};
  const h = data.hourly || {};

  const wmoNow = Number(c.weather_code ?? 0);
  const windDeg = Number(c.wind_direction_10m ?? 0);
  const windNow = Number(Number(c.wind_speed_10m ?? 0).toFixed(1));

  const current = {
    tempC: Number(Number(c.temperature_2m ?? 0).toFixed(1)),
    feelsLikeC: Number(Number(c.apparent_temperature ?? c.temperature_2m ?? 0).toFixed(1)),
    humidityPct: Math.round(Number(c.relative_humidity_2m ?? 0)),
    precipitationMm: Number(Number(c.precipitation ?? 0).toFixed(1)),
    cloudCoverPct: Math.round(Number(c.cloud_cover ?? 0)),
    pressureHpa: Number(Number(c.surface_pressure ?? 1013).toFixed(1)),
    windKmh: windNow,
    windGustsKmh: Number(Number(c.wind_gusts_10m ?? windNow).toFixed(1)),
    windDirDeg: Math.round(windDeg),
    windDirLabel: windDirLabel(windDeg),
    wmoCode: wmoNow,
    condition: WMO_TEXT[wmoNow] || 'Clear Sky',
    driftRisk: windNow > 15 ? 'Unsafe (>15 km/h)' : windNow > 10 ? 'Caution (10–15 km/h)' : 'Safe (<10 km/h)',
    observedAt: String(c.time || new Date().toISOString()),
  };

  const times: string[] = d.time || [];
  const days = times.map((dtStr, i) => {
    const wmo = Number((d.weather_code || [])[i] ?? 0);
    const tmax = Number(Number((d.temperature_2m_max || [])[i] ?? 0).toFixed(1));
    const tmin = Number(Number((d.temperature_2m_min || [])[i] ?? 0).toFixed(1));
    const rain = Number(Number((d.precipitation_sum || [])[i] ?? 0).toFixed(1));
    const rprob = Math.round(Number((d.precipitation_probability_max || [])[i] ?? 0));
    const wind = Number(Number((d.wind_speed_10m_max || [])[i] ?? 0).toFixed(1));
    const gusts = Number(Number((d.wind_gusts_10m_max || [])[i] ?? wind).toFixed(1));
    const rh = Math.round(Number((d.relative_humidity_2m_mean || [])[i] ?? 0));
    const uv = Number(Number((d.uv_index_max || [])[i] ?? 0).toFixed(1));
    const et0 = Number(Number((d.et0_fao_evapotranspiration || [])[i] ?? 0).toFixed(2));
    const sunrise = String((d.sunrise || [])[i] ?? '').slice(-5);
    const sunset = String((d.sunset || [])[i] ?? '').slice(-5);
    let alert = 'Clear';
    if (wmo === 95 || wmo === 96 || wmo === 99 || rain >= 15 || gusts >= 45) alert = 'Storm Alert';
    else if (tmin <= frostC) alert = 'Frost Watch';
    else if (tmax >= heatC) alert = 'Heatwave';
    else if (rprob >= 55 || rain >= 4 || wind > 18) alert = 'Spray Hold';
    else if (rprob < 20 && wind < 12) alert = 'Ideal Window';
    const dayLabel = new Date(`${dtStr}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', day: '2-digit' });
    return {
      date: dtStr,
      day: dayLabel,
      wmoCode: wmo,
      condition: WMO_TEXT[wmo] || 'Clear',
      tempMax: tmax,
      tempMin: tmin,
      rainMm: rain,
      rainProb: rprob,
      humidity: rh,
      windKmh: wind,
      gustsKmh: gusts,
      uvMax: uv,
      et0Mm: et0,
      sunrise,
      sunset,
      alert,
    };
  });

  const nowHourPrefix = String(current.observedAt).slice(0, 13);
  const hTimes: string[] = h.time || [];
  let startIdx = hTimes.findIndex((t) => t.slice(0, 13) >= nowHourPrefix);
  if (startIdx < 0) startIdx = 0;

  const hourly48 = hTimes.slice(startIdx, startIdx + 48).map((tStr, offset) => {
    const idx = startIdx + offset;
    const tc = Number(Number((h.temperature_2m || [])[idx] ?? current.tempC).toFixed(1));
    const rh = Math.round(Number((h.relative_humidity_2m || [])[idx] ?? current.humidityPct));
    const dp = Number(Number((h.dew_point_2m || [])[idx] ?? tc - 5).toFixed(1));
    const rp = Math.round(Number((h.precipitation_probability || [])[idx] ?? 0));
    const rm = Number(Number((h.precipitation || [])[idx] ?? 0).toFixed(2));
    const wk = Number(Number((h.wind_speed_10m || [])[idx] ?? current.windKmh).toFixed(1));
    const sp = classifySpray(tc, rh, wk, rp, rm);
    return {
      time: tStr,
      label: tStr.slice(5, 16).replace('T', ' '),
      hour: tStr.slice(11, 16),
      tempC: tc,
      humidityPct: rh,
      dewPointC: dp,
      rainProb: rp,
      rainMm: rm,
      windKmh: wk,
      sprayStatus: sp.status,
      sprayReason: sp.reason,
    };
  });

  const rain7dMm = Number(days.slice(0, 7).reduce((a, b) => a + b.rainMm, 0).toFixed(1));
  const rain15dMm = Number(days.reduce((a, b) => a + b.rainMm, 0).toFixed(1));
  const min7dC = days.length ? Math.min(...days.slice(0, 7).map((x) => x.tempMin)) : current.tempC;
  const max7dC = days.length ? Math.max(...days.slice(0, 7).map((x) => x.tempMax)) : current.tempC;
  const maxGust7d = days.length ? Math.max(...days.slice(0, 7).map((x) => x.gustsKmh)) : current.windGustsKmh;
  const highRhHours48h = hourly48.filter((x) => x.humidityPct >= 82).length;
  const rain3d = Number(days.slice(0, 3).reduce((a, b) => a + b.rainMm, 0).toFixed(1));
  const et03d = Number(days.slice(0, 3).reduce((a, b) => a + b.et0Mm, 0).toFixed(2));

  const alerts = [
    {
      id: 'storm',
      title: 'Storm / Heavy Rain Alert',
      level: rain7dMm >= 25 || maxGust7d >= 45 ? 'Risk' : rain7dMm >= 10 ? 'Watch' : 'Safe',
      variant: (rain7dMm >= 25 || maxGust7d >= 45 ? 'risk' : rain7dMm >= 10 ? 'warn' : 'good') as 'good' | 'warn' | 'risk',
      metric: `7d Rain ${rain7dMm} mm · Max Gust ${maxGust7d} km/h`,
      action: rain7dMm >= 15 ? 'Ensure clear field drainage & delay spraying.' : 'No severe storm expected in next 7 days.',
    },
    {
      id: 'frost',
      title: 'Frost Alert',
      level: min7dC <= 3 ? 'Risk' : min7dC <= frostC ? 'Watch' : 'Safe',
      variant: (min7dC <= 3 ? 'risk' : min7dC <= frostC ? 'warn' : 'good') as 'good' | 'warn' | 'risk',
      metric: `7d Lowest Min: ${min7dC}°C (threshold ${frostC}°C)`,
      action: min7dC <= frostC ? 'Light evening irrigation helps buffer radiation frost.' : 'Night temperatures safely above frost threshold.',
    },
    {
      id: 'heat',
      title: 'Heatwave Alert',
      level: max7dC >= 40 ? 'Risk' : max7dC >= heatC ? 'Watch' : 'Safe',
      variant: (max7dC >= 40 ? 'risk' : max7dC >= heatC ? 'warn' : 'good') as 'good' | 'warn' | 'risk',
      metric: `7d Peak Max: ${max7dC}°C (threshold ${heatC}°C)`,
      action: max7dC >= heatC ? 'Use morning irrigation & straw mulch to cut heat stress.' : 'Crop thermal band comfortable.',
    },
    {
      id: 'humidity',
      title: 'Fungal Humidity Risk',
      level: highRhHours48h >= 10 ? 'Watch' : 'Low',
      variant: (highRhHours48h >= 10 ? 'warn' : 'good') as 'good' | 'warn' | 'risk',
      metric: `${highRhHours48h} hrs with RH ≥82% in 48h`,
      action: highRhHours48h >= 10 ? 'Scout lower canopy for blight/mildew.' : 'Leaf wetness duration low.',
    },
  ];

  const irrAction =
    rain3d >= 6
      ? 'SKIP Irrigation (Rain Incoming)'
      : soilMoisture >= 62
        ? 'DELAY Irrigation 2–3 Days'
        : 'IRRIGATE Recommended';

  return {
    source: 'open-meteo-browser-live',
    fetchedAt: new Date().toISOString(),
    timezone: String(data.timezone || 'Asia/Kolkata'),
    elevationM: Number(data.elevation ?? 0),
    lat,
    lng,
    crop,
    current,
    days,
    hourly48,
    summary: { rain7dMm, rain15dMm, min7dC, max7dC, maxGust7d, highRhHours48h },
    alerts,
    irrigationPlan: {
      action: irrAction,
      bestWindow: rain3d >= 6 ? 'Wait until rain clears' : '06:00–09:00 AM',
      rainNext3dMm: rain3d,
      et0Next3dMm: et03d,
      reason: `Soil moisture ${soilMoisture}% · 3d ET0 ${et03d} mm · 3d rain ${rain3d} mm.`,
    },
    bestSprayWindows: hourly48
      .filter((x) => x.sprayStatus === 'Ideal')
      .slice(0, 4)
      .map((x) => ({ start: x.label, end: x.hour, avgWind: x.windKmh, avgTemp: x.tempC })),
    idealSprayHours48: hourly48.filter((x) => x.sprayStatus === 'Ideal').length,
    farmingSuggestions: [
      `Live temp ${current.tempC}°C (${current.condition}) with ${current.humidityPct}% humidity.`,
      windNow > 15 ? 'High wind right now — avoid foliar pesticide spraying.' : 'Wind conditions safe for routine field checks.',
      rain3d >= 6 ? `Pause irrigation — ${rain3d} mm rain forecast over next 72h.` : 'Check top 5 cm soil moisture before evening irrigation.',
    ],
  };
}

import { API_BASE_URL } from '../config/apiBase';

export async function fetchLiveWeatherIntel(
  lat: number,
  lng: number,
  crop = 'Wheat',
  soilMoisture = 38,
  frostC = 6,
  heatC = 38
) {
  // Try FastAPI backend first ONLY when configured on localhost or explicit remote API base
  const isRemoteSite = typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname);
  const usingDefaultLocal = API_BASE_URL.includes('localhost:8010') || API_BASE_URL.includes('127.0.0.1:8010');
  if (!(isRemoteSite && usingDefaultLocal)) {
    try {
      const url =
        `${API_BASE_URL}/api/weather/intelligence?lat=${lat}&lng=${lng}` +
        `&crop=${encodeURIComponent(crop)}&soilMoisture=${soilMoisture}` +
        `&frostC=${frostC}&heatC=${heatC}&_t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const src = String(json?.source || '');
        if (json?.current && src.includes('live')) {
          return { ...json, fetchedAt: json.fetchedAt || new Date().toISOString() };
        }
      }
    } catch {
      // Fall through to direct Open-Meteo browser fetch
    }
  }
  // Direct live browser call (works 100% live on Netlify HTTPS & Android APK!)
  return fetchOpenMeteoDirect(lat, lng, crop, soilMoisture, frostC, heatC);
}

export function toBrief(d: any): LiveWeatherBrief | null {
  if (!d?.current) return null;
  const warn = (d.alerts || []).find((a: { variant: string }) => a.variant !== 'good');
  const src = String(d.source || '');
  return {
    tempC: Number(d.current.tempC),
    feelsLikeC: Number(d.current.feelsLikeC ?? d.current.tempC),
    condition: String(d.current.condition || 'Clear'),
    wmoCode: Number(d.current.wmoCode ?? 0),
    cloudCoverPct: Number(d.current.cloudCoverPct ?? 20),
    precipitationMm: Number(d.current.precipitationMm ?? 0),
    humidityPct: Number(d.current.humidityPct ?? 50),
    windKmh: Number(d.current.windKmh ?? 0),
    rain7dMm: Number(d.summary?.rain7dMm ?? 0),
    sprayAction: String(d.irrigationPlan?.action || ''),
    topAlertTitle: warn ? String(warn.title) : null,
    topAlertVariant: (warn?.variant || 'good') as 'good' | 'warn' | 'risk',
    source: src,
    isLive: src.includes('live'),
    observedAt: String(d.current.observedAt || ''),
    fetchedAt: String(d.fetchedAt || new Date().toISOString()),
  };
}
