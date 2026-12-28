/**
 * Single Source of Truth for Land Area & Distance Calculations
 * Shared identically by GeoPulse Timeline, GeoPulse Distance Tracker, and GPS Fields Measure
 * so ALL modules ALWAYS report the exact same Distance, Pucca Bigha, Kachha Bigha, Biswa, Acre & Hectare!
 */

export interface GeoCoord {
  lat: number;
  lng: number;
  acc?: number;
  ts?: number;
}

export const EARTH_RADIUS_M = 6378137.0;
export const UP_PUCCA_BIGHA_SQM = 2529.285264;
export const UP_KACHHA_BIGHA_SQM = 843.095088; // Exact 1/3 of Pucca Bigha
export const ACRE_SQM = 4046.856422;
export const HECTARE_SQM = 10000.0;
export const SQM_TO_SQFT = 10.7639104167;

export const BIGHA_STANDARDS: Record<string, { sqm: number; subName: string; subPerBigha: number }> = {
  'UP Pucca Bigha': { sqm: UP_PUCCA_BIGHA_SQM, subName: 'Biswa', subPerBigha: 20 },
  'UP Kachha Bigha': { sqm: UP_KACHHA_BIGHA_SQM, subName: 'Biswa', subPerBigha: 20 },
  'Rajasthan / MP Pucca Bigha': { sqm: UP_PUCCA_BIGHA_SQM, subName: 'Biswa', subPerBigha: 20 },
  'Rajasthan / MP Kachha Bigha': { sqm: 1618.742569, subName: 'Biswa', subPerBigha: 20 },
  'Bihar / Jharkhand Bigha': { sqm: UP_PUCCA_BIGHA_SQM, subName: 'Katha', subPerBigha: 20 },
  'Punjab / Haryana (Killa)': { sqm: ACRE_SQM, subName: 'Kanal', subPerBigha: 8 },
  'Gujarat Bigha': { sqm: 1618.742569, subName: 'Guntha', subPerBigha: 16 },
  'West Bengal / Assam Bigha': { sqm: 1337.803776, subName: 'Katha', subPerBigha: 20 },
  'Maharashtra (Guntha)': { sqm: 101.17141, subName: 'Sq.m', subPerBigha: 101 },
};

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/** Exact WGS84 Haversine distance in meters between two coordinates */
export function haversineDistanceM(a: GeoCoord, b: GeoCoord): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLat = lat2 - lat1;
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, s)));
}

/** Exact compass bearing (0..360 deg) and cardinal label (N/NE/E/SE/S/SW/W/NW) */
export function computeBearing(a: GeoCoord, b: GeoCoord): { deg: number; label: string } {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const deg = (toDeg(Math.atan2(y, x)) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return { deg: Number(deg.toFixed(1)), label: dirs[Math.round(deg / 45) % 8] };
}

/** Exact WGS84 spherical polygon area in square meters */
export function computeSphericalPolygonAreaM2(path: GeoCoord[]): number {
  if (path.length < 3) return 0;
  let total = 0;
  const prev = path[path.length - 1];
  let prevTanLat = Math.tan((Math.PI / 2 - toRad(prev.lat)) / 2);
  let prevLng = toRad(prev.lng);
  for (const pt of path) {
    const tanLat = Math.tan((Math.PI / 2 - toRad(pt.lat)) / 2);
    const lng = toRad(pt.lng);
    const dLng = lng - prevLng;
    total += 2 * Math.atan2(tanLat * prevTanLat * Math.sin(dLng), 1 + tanLat * prevTanLat * Math.cos(dLng));
    prevTanLat = tanLat;
    prevLng = lng;
  }
  return Math.abs(total * EARTH_RADIUS_M * EARTH_RADIUS_M);
}

/** Dual Pucca + Kachha Bigha conversion bundle */
export function convertAreaUnits(sqMeters: number, activeStandard = 'UP Pucca Bigha') {
  const std = BIGHA_STANDARDS[activeStandard] || BIGHA_STANDARDS['UP Pucca Bigha'];
  const puccaTotal = sqMeters / UP_PUCCA_BIGHA_SQM;
  const puccaWhole = Math.floor(puccaTotal);
  const puccaBiswa = Number(((puccaTotal - puccaWhole) * 20).toFixed(2));

  const kachhaTotal = sqMeters / UP_KACHHA_BIGHA_SQM;
  const kachhaWhole = Math.floor(kachhaTotal);
  const kachhaBiswa = Number(((kachhaTotal - kachhaWhole) * 20).toFixed(2));

  const activeTotal = sqMeters / std.sqm;
  const activeWhole = Math.floor(activeTotal);
  const activeSub = Number(((activeTotal - activeWhole) * std.subPerBigha).toFixed(2));

  return {
    sqMeters: Number(sqMeters.toFixed(2)),
    sqFeet: Number((sqMeters * SQM_TO_SQFT).toFixed(1)),
    acres: Number((sqMeters / ACRE_SQM).toFixed(4)),
    hectares: Number((sqMeters / HECTARE_SQM).toFixed(4)),
    puccaBigha: Number(puccaTotal.toFixed(3)),
    puccaLabel: `${puccaWhole} Pucca Bigha ${puccaBiswa} Biswa`,
    kachhaBigha: Number(kachhaTotal.toFixed(3)),
    kachhaLabel: `${kachhaWhole} Kachha Bigha ${kachhaBiswa} Biswa`,
    activeBigha: Number(activeTotal.toFixed(3)),
    activeLabel: `${activeWhole} Bigha ${activeSub} ${std.subName}`,
    activeStd: std,
  };
}
