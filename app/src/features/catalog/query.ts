// Pure catalogue search logic — same semantics as private.search_base / search_listings / search_facets
// (supabase/migrations/20261205000001_v4.sql). Used by the demo repo and unit-tested.
import type { FilterFacets, Listing, ListingFilters, UUID } from '@/api/types';
import { SEARCH_SYNONYMS } from '@/lib/catalog';

export type FacetDimension = 'item_types' | 'sizes' | 'districts' | 'conditions';

export const EMPTY_FILTERS: ListingFilters = {
  query: '', gender: null, itemTypes: [], sizes: [], districts: [], priceMax: null, priceMin: null,
  conditions: [], negotiableOnly: false, sort: 'recent',
};

/** Lower-case, accents removed (like `unaccent(lower(x))`). */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Search tokens: alphanumeric words of 2 characters or more, deduplicated. */
export function tokens(query: string): string[] {
  return [...new Set(normalize(query).split(/[^a-z0-9]+/).filter((t) => t.length >= 2))];
}

const norm = (s: string) => s.trim().toLowerCase();

export interface SearchContext {
  me: UUID | null;
  /** Members I blocked or who blocked me. */
  blocked: Set<UUID>;
}

/** Does a listing match every filter (except the skipped dimension)? */
export function matches(l: Listing, f: ListingFilters, ctx: SearchContext, skip: FacetDimension | null = null): boolean {
  // Paid items stay visible with « Vendu » until the buyer confirms reception (then « sold »).
  if (l.status !== 'active' && l.status !== 'reserved') return false;
  if (ctx.blocked.has(l.sellerId)) return false;
  // « mixte » (Tout) listings show under Femme and Homme too.
  if (f.gender && l.gender !== f.gender && !(l.gender === 'mixte' && (f.gender === 'femme' || f.gender === 'homme'))) return false;
  if (f.priceMax != null && l.price > f.priceMax) return false;
  if (f.priceMin != null && l.price < f.priceMin) return false;
  if (f.negotiableOnly && !l.negotiable) return false;
  if (skip !== 'item_types' && f.itemTypes.length && !f.itemTypes.includes(l.itemType)) return false;
  if (skip !== 'sizes' && f.sizes.length && !f.sizes.some((s) => norm(s) === norm(l.sizeValue))) return false;
  if (skip !== 'districts' && f.districts.length && !f.districts.some((d) => norm(d) === norm(l.district))) return false;
  if (skip !== 'conditions' && f.conditions.length && !f.conditions.includes(l.condition)) return false;
  const toks = tokens(f.query);
  if (toks.length) {
    const hay = normalize([l.title, l.brand, l.color, l.description].join(' '));
    for (const t of toks) {
      if (hay.includes(t)) continue;
      if (l.itemType === t) continue;
      if (SEARCH_SYNONYMS[t]?.includes(l.itemType)) continue;
      return false;
    }
  }
  return true;
}

export function sortListings(list: Listing[], sort: ListingFilters['sort']): Listing[] {
  const byRecent = (a: Listing, b: Listing) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
  const score = (l: Listing) => l.favoritesCount * 3 + l.views;
  return [...list].sort((a, b) => {
    if (sort === 'price_asc' && a.price !== b.price) return a.price - b.price;
    if (sort === 'price_desc' && a.price !== b.price) return b.price - a.price;
    if (sort === 'popular' && score(a) !== score(b)) return score(b) - score(a);
    return byRecent(a, b);
  });
}

export function search(all: Listing[], f: ListingFilters, ctx: SearchContext, page = { limit: 40, offset: 0 }): Listing[] {
  const limit = Math.max(1, Math.min(page.limit ?? 40, 100));
  const offset = Math.max(0, page.offset ?? 0);
  return sortListings(all.filter((l) => matches(l, f, ctx)), f.sort).slice(offset, offset + limit);
}

export function facets(all: Listing[], f: ListingFilters, ctx: SearchContext): FilterFacets {
  const count = <K extends string>(dim: FacetDimension, key: (l: Listing) => K | '') => {
    const out: Record<string, number> = {};
    for (const l of all) {
      if (!matches(l, f, ctx, dim)) continue;
      const k = key(l);
      if (!k || !k.trim()) continue;
      out[k] = (out[k] ?? 0) + 1;
    }
    return out;
  };
  return {
    total: all.filter((l) => matches(l, f, ctx)).length,
    itemTypes: count('item_types', (l) => l.itemType),
    sizes: count('sizes', (l) => l.sizeValue),
    districts: count('districts', (l) => l.district),
    conditions: count('conditions', (l) => l.condition),
  };
}
