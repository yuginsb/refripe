// Shared filter state between Accueil and the Filtres modal: a tiny module store (useSyncExternalStore).
import { useSyncExternalStore } from 'react';

import type { Gender, ItemType, ListingFilters, SizeType } from '@/api/types';
import {
  budgetOf, GENDERS, SIZES, SIZE_SCALE_NAME, SIZE_SECTION_LABEL, conditionLabel, itemTypeLabel, sizeTypeFor,
} from '@/lib/catalog';
import { fcfa } from '@/lib/money';

import { EMPTY_FILTERS } from './query';

let state: ListingFilters = EMPTY_FILTERS;
const listeners = new Set<() => void>();

export const filterStore = {
  get: () => state,
  set(next: ListingFilters | ((f: ListingFilters) => ListingFilters)) {
    state = typeof next === 'function' ? next(state) : next;
    listeners.forEach((l) => l());
  },
  patch(p: Partial<ListingFilters>) { filterStore.set((f) => ({ ...f, ...p })); },
  /** Clears every filter; keeps the search text, gender tab and sort unless `all`. */
  clear(all = false) {
    filterStore.set((f) => (all ? EMPTY_FILTERS : { ...EMPTY_FILTERS, query: f.query, gender: f.gender, sort: f.sort }));
  },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};

export function useFilters(): ListingFilters {
  return useSyncExternalStore(filterStore.subscribe, filterStore.get, filterStore.get);
}

export const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Size scales to show for the selected types (and gender). Empty = no size for these types. */
export function sizeScales(itemTypes: ItemType[], gender: Gender | null): SizeType[] {
  // No type chosen: sizes would mix letters, numbers and shoe sizes, so none are shown (except
  // ages for children, which fit every type).
  if (!itemTypes.length) return gender === 'enfant' || gender === 'bebe' ? ['enfant'] : [];
  const order: SizeType[] = ['haut', 'pantalon', 'chaussures', 'enfant'];
  const set = new Set(itemTypes.map((t) => sizeTypeFor(t, gender)).filter((s): s is SizeType => !!s));
  return order.filter((s) => set.has(s));
}

/** One section per size scale of the selected types; titles say which garments they are for. */
export function sizeSections(itemTypes: ItemType[], gender: Gender | null): { title: string; values: string[] }[] {
  const scales = sizeScales(itemTypes, gender);
  const both = scales.includes('haut') && scales.includes('pantalon');
  return scales.map((s) => ({
    title: both && (s === 'haut' || s === 'pantalon') ? SIZE_SCALE_NAME[s] : SIZE_SECTION_LABEL[s],
    values: [...SIZES[s]],
  }));
}

/** Keeps only the selected sizes that still apply to the selected types. */
export function pruneSizes(f: ListingFilters): ListingFilters {
  const allowed = new Set(sizeSections(f.itemTypes, f.gender).flatMap((s) => s.values));
  const sizes = f.sizes.filter((s) => allowed.has(s));
  return sizes.length === f.sizes.length ? f : { ...f, sizes };
}

/** "Pointure 39", "Taille M", "4 ans". */
export function sizeChipLabel(value: string, itemTypes: ItemType[] = []): string {
  if (SIZES.enfant.includes(value)) return value;
  const shoeOnly = SIZES.chaussures.includes(value) && !SIZES.pantalon.includes(value);
  const shoeTyped = SIZES.chaussures.includes(value) && itemTypes.length > 0 && itemTypes.every((t) => t === 'chaussures');
  return shoeOnly || shoeTyped ? `Pointure ${value}` : `Taille ${value}`;
}

/** Number shown on the "Filtres" button (gender tab and search are visible elsewhere, sort is not a filter). */
export function activeFilterCount(f: ListingFilters): number {
  return f.itemTypes.length + f.sizes.length + f.districts.length + f.conditions.length
    + (f.priceMax != null || f.priceMin != null ? 1 : 0) + (f.negotiableOnly ? 1 : 0);
}

export interface ActiveFilter {
  key: string;
  label: string;
  /** The filters without this one. */
  without: (f: ListingFilters) => ListingFilters;
}

/** Every active filter as a removable item (zero-result help). */
export function activeFilters(f: ListingFilters): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  for (const t of f.itemTypes) out.push({ key: `t:${t}`, label: itemTypeLabel(t), without: (x) => pruneSizes({ ...x, itemTypes: x.itemTypes.filter((v) => v !== t) }) });
  for (const s of f.sizes) out.push({ key: `s:${s}`, label: sizeChipLabel(s, f.itemTypes), without: (x) => ({ ...x, sizes: x.sizes.filter((v) => v !== s) }) });
  if (f.priceMax != null || f.priceMin != null) {
    const label = budgetOf(f.priceMin, f.priceMax)?.label
      ?? (f.priceMin != null && f.priceMax != null ? `${fcfa(f.priceMin, false)} à ${fcfa(f.priceMax)}`
        : f.priceMax != null ? `Moins de ${fcfa(f.priceMax)}` : `Plus de ${fcfa(f.priceMin!)}`);
    out.push({ key: 'price', label, without: (x) => ({ ...x, priceMax: null, priceMin: null }) });
  }
  for (const d of f.districts) out.push({ key: `d:${d}`, label: d, without: (x) => ({ ...x, districts: x.districts.filter((v) => v !== d) }) });
  for (const c of f.conditions) out.push({ key: `c:${c}`, label: conditionLabel(c), without: (x) => ({ ...x, conditions: x.conditions.filter((v) => v !== c) }) });
  if (f.negotiableOnly) out.push({ key: 'nego', label: 'Ouvert aux offres', without: (x) => ({ ...x, negotiableOnly: false }) });
  if (f.gender) {
    const label = GENDERS.find((g) => g.value === f.gender)?.label ?? '';
    out.push({ key: 'gender', label, without: (x) => ({ ...x, gender: null }) });
  }
  if (f.query.trim()) out.push({ key: 'query', label: `« ${f.query.trim()} »`, without: (x) => ({ ...x, query: '' }) });
  return out;
}

