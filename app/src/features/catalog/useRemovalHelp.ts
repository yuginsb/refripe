import { useEffect, useState } from 'react';

import { repo } from '@/api';
import type { ListingFilters } from '@/api/types';

import { activeFilters, type ActiveFilter } from './filters';

export interface RemovalOption extends ActiveFilter { count: number }

/**
 * When a search gives nothing: for each active filter (4 at most), how many articles we'd get without it.
 * Sorted by count, best first. Empty while loading or when total > 0.
 */
export function useRemovalHelp(filters: ListingFilters, total: number | null): RemovalOption[] {
  const [options, setOptions] = useState<RemovalOption[]>([]);
  useEffect(() => {
    let alive = true;
    if (total !== 0) { setOptions([]); return; }
    const candidates = activeFilters(filters).slice(0, 4);
    Promise.all(candidates.map(async (a) => {
      try { return { ...a, count: (await repo.facets(a.without(filters))).total }; } catch { return { ...a, count: 0 }; }
    })).then((res) => { if (alive) setOptions(res.sort((x, y) => y.count - x.count)); });
    return () => { alive = false; };
  }, [filters, total]);
  return options;
}
