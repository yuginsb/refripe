// Guest browsing (web): the catalogue, listings and member pages are open without an account,
// like a shop window. Any action (favourite, buy, offer, message, sell) asks to sign in first,
// then comes back to where the person was.
import { usePathname, useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { useSession } from './AuthProvider';

/** Site et apps : on ouvre sur le catalogue, la connexion n'est demandée qu'au moment d'agir. */
export const GUEST_BROWSING = true;

let pendingReturn: string | null = null;
// Site : la page de retour est aussi gardée dans l'onglet, pour survivre à un rechargement ou à la
// redirection Google / Apple. Le stockage peut être bloqué : la mémoire suffit alors.
const KEY = 'refripe.return';
const store = () => { try { return Platform.OS === 'web' && typeof window !== 'undefined' ? window.sessionStorage : null; } catch { return null; } };
function setReturn(path: string | null) {
  pendingReturn = path;
  try { if (path) store()?.setItem(KEY, path); else store()?.removeItem(KEY); } catch { /* mémoire seule */ }
}
/** La page de retour, sans la consommer. Seulement un chemin de ce site. */
export function peekReturnPath(): string | null {
  let p = pendingReturn;
  if (!p) { try { p = store()?.getItem(KEY) ?? null; } catch { p = null; } }
  return p && /^\/(?![/\\])/.test(p) ? p : null;
}

/** Where to go back after sign-in (read once). */
export function takeReturnPath(): string | null {
  const p = peekReturnPath();
  setReturn(null);
  return p;
}

/** Opens the sign-in screen, remembering the current page (or `returnTo`). */
export function useAskSignIn() {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback((mode: 'login' | 'signup' = 'login', returnTo?: string) => {
    const back = returnTo ?? (pathname && pathname !== '/connexion' ? pathname : null);
    setReturn(back);
    // « pour=vendre » : l'écran d'inscription parle alors de vente.
    router.push({ pathname: '/connexion', params: { mode, pour: back === '/vendre' ? 'vendre' : undefined } } as unknown as Href);
  }, [router, pathname]);
}

/** Wraps an action: runs it when signed in, otherwise asks to sign in first. */
export function useRequireAccount() {
  const { status } = useSession();
  const ask = useAskSignIn();
  return useCallback((fn: () => void, returnTo?: string) => () => {
    if (status === 'ready') fn();
    else ask('login', returnTo);
  }, [status, ask]);
}
