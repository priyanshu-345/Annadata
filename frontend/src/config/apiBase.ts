/**
 * Centralized API Base URL helper.
 * - On local dev (localhost / 127.0.0.1): uses http://localhost:8010
 * - On Netlify / Android APK / production: uses VITE_API_BASE_URL env var if set,
 *   otherwise defaults to the live deployed Render backend:
 *     https://annadata-backend-8fbk.onrender.com
 * - Can also be overridden via localStorage('annadata_api_base').
 */
const _env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};

export const PROD_API_BASE_URL = 'https://annadata-backend-8fbk.onrender.com';

function detectDefaultBase(): string {
  const fromEnv = (_env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (fromEnv) return fromEnv;
  try {
    const saved = (localStorage.getItem('annadata_api_base') || '').trim().replace(/\/+$/, '');
    if (saved) return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
      return 'http://localhost:8010';
    }
  }
  return PROD_API_BASE_URL;
}

export const API_BASE_URL = detectDefaultBase();

export function apiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${p}`;
}
