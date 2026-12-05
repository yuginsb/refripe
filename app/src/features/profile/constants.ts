import { WEB_URL } from '@/lib/config';

// TODO: put the real ReFripe support WhatsApp number (international format, digits only) before launch.
export const HELP_WHATSAPP_NUMBER = '2250000000000';
export const HELP_URL = `https://wa.me/${HELP_WHATSAPP_NUMBER}?text=${encodeURIComponent('Bonjour ReFripe, j’ai une question.')}`;

// Placeholders until the pages exist on the web site.
export const TERMS_URL = `${WEB_URL}/cgu`;
export const PRIVACY_URL = `${WEB_URL}/confidentialite`;

/** "4,8" */
export const rating1 = (r: number) => (Math.round(r * 10) / 10).toFixed(1).replace('.', ',');

/** "~10 min", "~2 h" */
export function responseTime(min: number | null): string | null {
  if (min == null) return null;
  if (min < 60) return `~${Math.max(1, Math.round(min))} min`;
  return `~${Math.round(min / 60)} h`;
}

export const USERNAME_RE = /^[A-Za-z0-9_.]{3,30}$/;
