// Adresses courtes : une page reçoit /commande/7d11q3pc38, /annonce/7d11q3pc38-robe-wax ou l'ancien /commande/<uuid>.
// withRouteRef retrouve l'UUID (cache de la session, sinon une requête), puis le donne à l'écran par
// useRouteParams. Sur le site, un ancien lien avec l'UUID est réécrit en adresse courte.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { createContext, useContext, useEffect, useState, type ComponentType } from 'react';
import { Platform } from 'react-native';

import { repo } from '@/api';
import { ErrorState, Loading, Screen } from '@/ui';

import { cachedUuid, isShortRef, isUuid, refPart, rememberRef, shortRef, type RefKind } from './ref';

const Override = createContext<Record<string, string>>({});

/** Comme useLocalSearchParams, avec l'UUID à la place de l'identifiant court. */
export function useRouteParams<T extends Record<string, string | undefined>>(): T {
  const local = useLocalSearchParams();
  const over = useContext(Override);
  return { ...local, ...over } as unknown as T;
}

export function withRouteRef(kind: RefKind, name: string, Inner: ComponentType) {
  function Route() {
    const params = useLocalSearchParams();
    const router = useRouter();
    const raw = refPart(String(params[name] ?? ''));
    const known = isUuid(raw) ? raw.toLowerCase() : cachedUuid(raw) ?? null;
    const [found, setFound] = useState<{ raw: string; id: string } | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [attempt, setAttempt] = useState(0);
    const id = known ?? (found?.raw === raw ? found.id : null);

    useEffect(() => {
      if (known || !raw) return;
      let alive = true;
      const ask = isShortRef(raw) ? repo.resolveRef(kind, raw) : Promise.reject(new Error('Cette page n’existe pas.'));
      ask.then((uuid) => {
        if (!alive) return;
        rememberRef(raw, uuid);
        setFound({ raw, id: uuid });
      }, (e: unknown) => { if (alive) setError(e); });
      return () => { alive = false; };
    }, [raw, known, attempt]);

    // Ancien lien (UUID) sur le site : l'adresse affichée devient courte.
    useEffect(() => {
      if (Platform.OS === 'web' && isUuid(raw)) router.setParams({ [name]: shortRef(raw) });
    }, [raw, router]);

    if (!id) {
      if (error) return <Screen><ErrorState error={error} onRetry={() => { setError(null); setAttempt((n) => n + 1); }} /></Screen>;
      return <Screen><Loading /></Screen>;
    }
    return <Override.Provider value={{ [name]: id }}><Inner /></Override.Provider>;
  }
  Route.displayName = `Ref(${Inner.displayName ?? Inner.name ?? 'Screen'})`;
  return Route;
}
