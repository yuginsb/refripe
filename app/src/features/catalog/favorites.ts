// Favorite ids shared by every catalogue screen, with optimistic toggling.
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { repo } from '@/api';
import type { UUID } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useToast } from '@/ui';

let ids = new Set<UUID>();
let loadedFor: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const get = () => ids;

export async function refreshFavoriteIds(): Promise<void> {
  try {
    ids = new Set(await repo.favoriteIds());
    emit();
  } catch { /* keep what we have */ }
}

/** Favorite ids (loaded once per account) and an optimistic toggle that rolls back with a toast on failure. */
export function useFavorites() {
  const set = useSyncExternalStore(subscribe, get, get);
  const toast = useToast();
  const { userId, status } = useSession();
  const signedIn = status === 'ready' && !!userId;
  useEffect(() => {
    if (!signedIn) {
      if (loadedFor !== null) { loadedFor = null; ids = new Set(); emit(); }
      return;
    }
    if (loadedFor !== userId) { loadedFor = userId; void refreshFavoriteIds(); }
  }, [signedIn, userId]);
  const toggle = useCallback(async (id: UUID) => {
    const on = !ids.has(id);
    const next = new Set(ids);
    if (on) next.add(id); else next.delete(id);
    ids = next; emit();
    try {
      await repo.setFavorite(id, on);
    } catch {
      const back = new Set(ids);
      if (on) back.delete(id); else back.add(id);
      ids = back; emit();
      toast('Favori non enregistré');
    }
  }, [toast]);
  return { has: (id: UUID) => set.has(id), toggle, ids: set, signedIn };
}
