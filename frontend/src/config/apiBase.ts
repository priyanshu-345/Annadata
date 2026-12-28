/**
 * Centralized API Base URL helper.
 * - On localhost dev: defaults to http://localhost:8010
 * - On Netlify / Android APK / production: reads VITE_API_BASE_URL from env (set in Netlify env vars!)
 *   or allows overriding via localStorage('annadata_api_base') for LAN phone testing.
 */
const _env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};

function detectDefaultBase(): string {
  const fromEnv = (_env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (fromEnv) return fromEnv;
  try {
    const saved = (localStorage.getItem('annadata_api_base') || '').trim().replace(/\/+$/, '');
    if (saved) return saved;
  } catch {
    // ignore storage errors
  }
  return 'http://localhost:8010';
}

export const API_BASE_URL = detectDefaultBase();

export function apiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${p}`;
}
