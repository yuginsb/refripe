// Build-time configuration. EXPO_PUBLIC_* variables are inlined by the bundler (set in CI from GitHub secrets).
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
/** Demo mode: in-memory data, no network. On when asked, or when no backend is configured. */
export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1' || !SUPABASE_URL || !SUPABASE_ANON_KEY;
/** Public web address (Supabase redirect URLs, share links). */
export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://refripe.expo.app';
export const APP_SCHEME = 'refripe';
