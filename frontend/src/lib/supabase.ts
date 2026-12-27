/**
 * Frontend Supabase Configuration & Lightweight REST Helper.
 * Project: https://cmbcwsmttwdfvajqrbtw.supabase.co
 *
 * Uses ONLY the public anon key from frontend/.env (VITE_SUPABASE_ANON_KEY).
 * NEVER put SUPABASE_SERVICE_ROLE_KEY in frontend code or frontend/.env!
 */

const _env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};

export const SUPABASE_URL = (
  _env.VITE_SUPABASE_URL || 'https://cmbcwsmttwdfvajqrbtw.supabase.co'
).replace(/\/+$/, '');

export const SUPABASE_PUBLISHABLE_KEY = (
  _env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  _env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

// Backwards-compatible alias
export const SUPABASE_ANON_KEY = SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseFrontendConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

export async function fetchSupabasePublicRows<T = Record<string, unknown>>(
  table: string,
  query = 'select=*&limit=50'
): Promise<T[]> {
  if (!isSupabaseFrontendConfigured) return [];
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
    },
  });
  if (!res.ok) return [];
  return (await res.json()) as T[];
}
