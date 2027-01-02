// Aperçu des liens partagés (WhatsApp, Facebook, Google) pour les pages annonce et membre.
// Ces pages sont une page commune : sans cette fonction, l'aperçu montre l'image et le titre génériques
// de ReFripe. On sert la même page, avec les balises og: de l'annonce ou du profil réécrites.
// Aucune donnée privée : uniquement la vue publique des annonces et des profils, avec la clé publique.
// Toute erreur, lenteur ou annonce introuvable renvoie la page telle quelle.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const SITE = 'https://refripe.ci';
const TIMEOUT_MS = 2500;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REF_RE = /^[0-9a-hjkmnp-tv-z]{10}$/;

const refPart = (raw) => (UUID_RE.test(raw) ? raw : String(raw).split('-')[0].toLowerCase());
const fcfa = (n) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} FCFA`;

function publicUrl(bucket, path) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  const clean = String(path).split('/').map(encodeURIComponent).join('/');
  return `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${clean}`;
}

async function api(path, init = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    });
    if (!res.ok) return null;
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

async function resolveId(kind, raw) {
  const ref = refPart(raw);
  if (UUID_RE.test(ref)) return ref;
  if (!REF_RE.test(ref)) return null;
  const id = await api('rpc/resolve_ref', { method: 'POST', body: JSON.stringify({ p_kind: kind, p_ref: ref }) });
  return typeof id === 'string' && UUID_RE.test(id) ? id : null;
}

async function listingMeta(raw) {
  const id = await resolveId('listing', raw);
  if (!id) return null;
  const rows = await api(`listings_public?id=eq.${id}&select=title,price,brand,size_label,city,district,photos&limit=1`);
  const l = Array.isArray(rows) ? rows[0] : null;
  if (!l || !l.title) return null;
  const where = [l.district, l.city].filter(Boolean).join(', ');
  const details = [l.brand, l.size_label ? `Taille ${l.size_label}` : null, where ? `à ${where}` : null].filter(Boolean).join(', ');
  const cap = details ? `${details[0].toUpperCase()}${details.slice(1)}. ` : '';
  return {
    title: `${l.title}, ${fcfa(l.price)}`,
    description: `${cap}À vendre sur ReFripe, avec un paiement protégé.`,
    image: publicUrl('listing-photos', (l.photos || [])[0]),
    large: true,
  };
}

async function profileMeta(raw) {
  const id = await resolveId('profile', raw);
  if (!id) return null;
  const rows = await api(`profiles?id=eq.${id}&select=username,city,avatar_url&limit=1`);
  const p = Array.isArray(rows) ? rows[0] : null;
  if (!p || !p.username) return null;
  return {
    title: `${p.username} sur ReFripe`,
    description: `Découvrez les articles de ${p.username}${p.city ? ` à ${p.city}` : ''} sur ReFripe, la fripe en ligne.`,
    image: publicUrl('avatars', p.avatar_url),
    large: false,
  };
}

function rewrite(page, meta, url) {
  const setContent = (value) => ({ element(el) { el.setAttribute('content', value); } });
  let rw = new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(`${meta.title} | ReFripe`); } })
    .on('meta[property="og:title"]', setContent(meta.title))
    .on('meta[property="og:description"]', setContent(meta.description))
    .on('meta[name="description"]', setContent(meta.description))
    .on('meta[property="og:type"]', setContent(meta.large ? 'product' : 'profile'))
    .on('head', { element(el) { el.append(`<meta property="og:url" content="${url.replace(/"/g, '&quot;')}" />`, { html: true }); } });
  if (meta.image) {
    rw = rw
      .on('meta[property="og:image"]', setContent(meta.image))
      // Taille de la photo inconnue ici : sans ces balises, WhatsApp lit l'image elle-même.
      .on('meta[property="og:image:width"]', { element(el) { el.remove(); } })
      .on('meta[property="og:image:height"]', { element(el) { el.remove(); } });
    if (!meta.large) rw = rw.on('meta[name="twitter:card"]', setContent('summary'));
  }
  return rw.transform(page);
}

export function previewHandler(kind) {
  return async (context) => {
    const { request, env, params } = context;
    const shell = new URL(`/${kind === 'listing' ? 'annonce' : 'membre'}/__id`, request.url);
    const page = await env.ASSETS.fetch(new Request(shell, request));
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || request.method !== 'GET' || !page.ok) return page;
    let meta = null;
    try {
      meta = await (kind === 'listing' ? listingMeta : profileMeta)(String(params.id || ''));
    } catch {
      meta = null;
    }
    if (!meta) return page;
    const u = new URL(request.url);
    const out = rewrite(page, meta, `${SITE}${u.pathname}`);
    const res = new Response(out.body, out);
    res.headers.set('Cache-Control', 'public, max-age=0, s-maxage=300');
    return res;
  };
}
