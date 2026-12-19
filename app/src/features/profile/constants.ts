import { WEB_URL } from '@/lib/config';

/** Adresses e-mail (Cloudflare Email Routing vers la boîte de l'équipe). */
export const CONTACT_EMAIL = 'contact@refripe.ci';
export const SUPPORT_EMAIL = 'support@refripe.ci';

/** Numéro WhatsApp de l'équipe (format international, chiffres seulement). Vide : l'aide passe par e-mail. */
export const HELP_WHATSAPP_NUMBER = '';
/** « Écrire à l'équipe » : WhatsApp si un numéro est renseigné, sinon un e-mail à support@refripe.ci. */
export const HELP_BY_WHATSAPP = HELP_WHATSAPP_NUMBER.length > 0;
export const HELP_URL = HELP_BY_WHATSAPP ? `https://wa.me/${HELP_WHATSAPP_NUMBER}?text=${encodeURIComponent('Bonjour ReFripe, j’ai une question.')}`
  : `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Aide ReFripe')}`;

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
