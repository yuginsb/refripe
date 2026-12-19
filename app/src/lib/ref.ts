// Identifiants courts dans les adresses (/annonce/7d11q3pc38) et référence de commande (RF-7D11Q3PC38).
// Même calcul que public.short_ref (migration 20261215000001_short_refs.sql) : les 48 premiers bits de
// l'UUID XOR les 48 derniers, en base 32 de Crockford (10 caractères, sans i, l, o, u).
// Les liens avec l'UUID complet restent valables ; RouteRef retrouve l'UUID d'un lien court.

const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REF_RE = /^[0-9a-hjkmnp-tv-z]{10}$/;

export type RefKind = 'listing' | 'order' | 'conversation' | 'profile';

export const isUuid = (s: string) => UUID_RE.test(s);
export const isShortRef = (s: string) => REF_RE.test(s.toLowerCase());

/** XOR de deux nombres de 48 bits (les opérateurs binaires de JS s'arrêtent à 32 bits). */
function xor48(a: number, b: number): number {
  const lo = (a % 0x1000000) ^ (b % 0x1000000);
  const hi = Math.floor(a / 0x1000000) ^ Math.floor(b / 0x1000000);
  return hi * 0x1000000 + lo;
}

export function shortRef(id: string): string {
  if (!isUuid(id)) return id;
  const h = id.replace(/-/g, '').toLowerCase();
  let n = xor48(parseInt(h.slice(0, 12), 16), parseInt(h.slice(-12), 16));
  let out = '';
  for (let i = 0; i < 10; i++) {
    out = ALPHABET[n % 32] + out;
    n = Math.floor(n / 32);
  }
  cache.set(out, id);
  return out;
}

/** « robe-wax-imprimee » : the title in an address (accents removed, 60 characters at most). */
export function slugify(title: string): string {
  return title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
}

/**
 * Listing address like Vinted's: /annonce/7d11q3pc38-robe-wax-imprimee. Only the 10 characters before
 * the first « - » count (refPart); the title part is for people and search engines, and may be stale.
 * Orders and conversations keep the bare reference: their titles stay out of addresses.
 */
export function listingSlug(l: { id: string; title?: string | null }): string {
  const s = l.title ? slugify(l.title) : '';
  return s ? `${shortRef(l.id)}-${s}` : shortRef(l.id);
}

/** The reference in an address segment: a full UUID, or what comes before the first « - ». */
export const refPart = (raw: string) => (isUuid(raw) ? raw : raw.split('-')[0]);

/** « RF-7D11Q3PC38 » : la référence d'une commande affichée aux membres. */
export const orderRef = (id: string) => `RF-${shortRef(id).toUpperCase()}`;

/** Liens courts vus pendant la session → UUID (évite une requête en naviguant dans l'app). */
const cache = new Map<string, string>();
export const cachedUuid = (ref: string) => cache.get(ref.toLowerCase());
export const rememberRef = (ref: string, id: string) => { cache.set(ref.toLowerCase(), id); };
