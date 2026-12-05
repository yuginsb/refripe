// Build-time configuration. EXPO_PUBLIC_* variables are inlined by the bundler (set in CI from GitHub secrets).
/**
 * Project URL only ("https://<ref>.supabase.co"). The dashboard also shows endpoints such as
 * ".../rest/v1/": anything after the host is dropped, otherwise auth calls go to a wrong path.
 */
export function normalizeSupabaseUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  const m = /^(https?:\/\/[^/?#\s]+)/i.exec(v.startsWith('http') ? v : `https://${v}`);
  return m ? m[1] : '';
}
export const SUPABASE_URL = normalizeSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '');
export const SUPABASE_ANON_KEY = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
/** Demo mode: in-memory data, no network. On when asked, or when no backend is configured. */
export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1' || !SUPABASE_URL || !SUPABASE_ANON_KEY;
/** Public web address (Supabase redirect URLs, share links). */
export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://refripe.expo.app';
export const APP_SCHEME = 'refripe';
