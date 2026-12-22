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
export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://refripe.ci';
export const APP_SCHEME = 'refripe';
/**
 * Google sign-in on the site (Google Identity Services): the OAuth « Web application » client ID (public).
 * Google then shows refripe.ci on its account picker instead of the Supabase address.
 */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
  ?? '982344418389-50gpfufjsjsjtgtq4a6k5dhp2gi0afce.apps.googleusercontent.com';

/** Compte de démonstration pour la vérification des stores : connexion par mot de passe, sans code e-mail. */
export const REVIEW_EMAIL = 'revue@refripe.ci';

/** App iPhone : connexion Google intégrée (client OAuth « iOS », public). Google affiche « ReFripe ». */
export const GOOGLE_IOS_CLIENT_ID = '982344418389-3i572ud1iqvuujmk4sd21j8jpf44ocnf.apps.googleusercontent.com';

/**
 * « Continuer avec Apple » sur le site : passe par le Services ID ci.refripe.web et le secret Apple posé
 * dans Supabase (posé le 21/12/2026, valable 180 jours : à renouveler avant le 19/06/2027). L'iPhone n'en dépend pas.
 */
export const APPLE_WEB_SIGN_IN = true;
/** Site : fenêtre Apple (affiche refripe.ci) au lieu de la redirection Supabase. À true une fois refripe.ci
 * et https://refripe.ci/connexion déclarés sur le Services ID ci.refripe.web chez Apple. */
export const APPLE_WEB_POPUP = true;
