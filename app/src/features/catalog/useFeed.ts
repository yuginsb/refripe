import { useCallback, useEffect, useRef, useState } from 'react';

import { repo } from '@/api';
import type { Listing, ListingFilters } from '@/api/types';

export const PAGE = 40;

/** Feed + total for the current filters, with refresh and "load more" (40 per page). Stale answers are dropped. */
export function useFeed(filters: ListingFilters) {
  const [items, setItems] = useState<Listing[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [hasMore, setHasMore] = useState(false);
  const req = useRef(0);

  const load = useCallback(async (mode: 'initial' | 'refresh') => {
    const id = ++req.current;
    if (mode === 'refresh') setRefreshing(true); else setLoading(true);
    try {
      const [list, f] = await Promise.all([repo.feed(filters, { limit: PAGE, offset: 0 }), repo.facets(filters)]);
      if (id !== req.current) return;
      setItems(list); setTotal(f.total); setHasMore(list.length === PAGE); setError(null);
    } catch (e) {
      if (id === req.current) setError(e);
    } finally {
      if (id === req.current) { setLoading(false); setRefreshing(false); }
    }
  }, [filters]);

  useEffect(() => { void load('initial'); }, [load]);

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore || loading) return;
    const id = req.current;
    setLoadingMore(true);
    try {
      const next = await repo.feed(filters, { limit: PAGE, offset: items.length });
      if (id !== req.current) return;
      setItems((prev) => [...prev, ...next.filter((n) => !prev.some((p) => p.id === n.id))]);
      setHasMore(next.length === PAGE);
    } catch { /* keep the current page; pull to refresh retries */ } finally {
      setLoadingMore(false);
    }
  }, [filters, hasMore, items.length, loading, loadingMore]);

  return { items, total, loading, refreshing, loadingMore, error, refresh: () => load('refresh'), reload: () => load('initial'), loadMore };
}
