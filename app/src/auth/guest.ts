// Guest browsing (web): the catalogue, listings and member pages are open without an account,
// like a shop window. Any action (favourite, buy, offer, message, sell) asks to sign in first,
// then comes back to where the person was.
import { usePathname, useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { useSession } from './AuthProvider';

/** The web site opens on the catalogue; the iOS / Android apps open on the sign-in screen. */
export const GUEST_BROWSING = Platform.OS === 'web';

let pendingReturn: string | null = null;

/** Where to go back after sign-in (read once). */
export function takeReturnPath(): string | null {
  const p = pendingReturn;
  pendingReturn = null;
  return p;
}

/** Opens the sign-in screen, remembering the current page (or `returnTo`). */
export function useAskSignIn() {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback((mode: 'login' | 'signup' = 'login', returnTo?: string) => {
    pendingReturn = returnTo ?? (pathname && pathname !== '/connexion' ? pathname : null);
    router.push({ pathname: '/connexion', params: { mode } } as unknown as Href);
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
