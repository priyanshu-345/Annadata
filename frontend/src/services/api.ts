import { API_BASE_URL } from '../config/apiBase';

const API_BASE = `${API_BASE_URL}/api`;
const TOKEN_KEY = 'annadata_bearer_token_v1';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface ApiUser {
  id: string;
  name: string;
  phone: string;
  email: string;
  role: 'farmer' | 'fpo' | 'buyer' | 'expert' | 'exporter';
  village: string;
  district: string;
  state: string;
  ownershipType: 'Owned' | 'Leased' | 'Shared / Batai';
  kisanId: string;
  verifiedOtp: boolean;
  joinedAt: string;
}

export interface ApiFarm {
  id: string;
  name: string;
  village: string;
  district: string;
  state: string;
  ownershipType: 'Owned' | 'Leased' | 'Shared / Batai';
  ownerName: string;
  khasraNumber: string;
  leaseExpiry: string;
  areaAcres: number;
  areaSqFt: number;
  areaBighaUp: number;
  perimeterFt: number;
  gpsLat: number;
  gpsLng: number;
  boundary: Array<{ x: number; y: number; lat: number; lng: number }>;
  soilTexture: string;
  waterSource: string;
  currentCrop: string;
  ndvi: number;
  shareWithBuyers: boolean;
  createdAt: string;
}

export interface ApiCropHistory {
  id: string;
  farmId: string;
  season: string;
  year: number;
  crop: string;
  variety: string;
  areaAcres: number;
  yieldQuintals: number;
  costInr: number;
  revenueInr: number;
  notes: string;
}

export interface ApiDashboardSummary {
  totalFarms: number;
  totalAcres: number;
  totalBighaUp: number;
  totalSqFt: number;
  ownedFarms: number;
  leasedFarms: number;
  totalSeasonsLogged: number;
  totalYieldQ: number;
  totalRevenueInr: number;
  totalCostInr: number;
  totalProfitInr: number;
}
