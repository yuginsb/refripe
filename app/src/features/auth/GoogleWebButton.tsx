// Site : bouton officiel « Continuer avec Google » (Google Identity Services). Google affiche alors
// refripe.ci sur son écran de choix du compte (et non l'adresse Supabase). Le jeton d'identité reçu est
// passé à Supabase (signInWithIdToken) avec un nonce : Google signe son empreinte SHA-256, Supabase la vérifie.
// Si le script Google ne se charge pas (réseau, bloqueur), `fallback` (l'ancien bouton par redirection) s'affiche.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { GOOGLE_WEB_CLIENT_ID } from '@/lib/config';

type GsiId = {
  initialize(o: Record<string, unknown>): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
};
type GsiWindow = Window & { google?: { accounts?: { id?: GsiId } } };

let scriptPromise: Promise<GsiId> | null = null;

/** Charge https://accounts.google.com/gsi/client une seule fois. */
function loadGsi(): Promise<GsiId> {
  const w = window as GsiWindow;
  if (w.google?.accounts?.id) return Promise.resolve(w.google.accounts.id);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<GsiId>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client?hl=fr';
    s.async = true;
    s.defer = true;
    s.onload = () => (w.google?.accounts?.id ? resolve(w.google.accounts.id) : reject(new Error('gsi')));
    s.onerror = () => { scriptPromise = null; reject(new Error('gsi')); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const randomNonce = () =>
  (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function GoogleWebButton({ dark, onCredential, fallback, disabled }: {
  dark: boolean;
  /** Le jeton Google et le nonce brut à envoyer à Supabase. */
  onCredential: (idToken: string, rawNonce: string) => void;
  fallback: ReactNode;
  disabled?: boolean;
}) {
  // Sur le site, la vue est un élément HTML : Google y dessine son bouton.
  const host = useRef<HTMLElement | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [width, setWidth] = useState(0);
  // Le dernier rappel, sans réinitialiser Google à chaque rendu.
  const cb = useRef(onCredential);
  useEffect(() => { cb.current = onCredential; }, [onCredential]);
  // Nouveau nonce après chaque tentative (un nonce ne sert qu'une fois).
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'web' || !GOOGLE_WEB_CLIENT_ID || width === 0) return undefined;
    let live = true;
    (async () => {
      try {
        const gsi = await loadGsi();
        const raw = randomNonce();
        const hashed = await sha256Hex(raw);
        if (!live) return;
        gsi.initialize({
          client_id: GOOGLE_WEB_CLIENT_ID,
          nonce: hashed,
          ux_mode: 'popup',
          auto_select: false,
          use_fedcm_for_prompt: true,
          itp_support: true,
          callback: (res: { credential?: string }) => {
            if (res.credential) cb.current(res.credential, raw);
            setRound((r) => r + 1);
          },
        });
        const el = host.current;
        if (!el) return;
        el.innerHTML = '';
        gsi.renderButton(el, {
          type: 'standard',
          theme: dark ? 'filled_black' : 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'center',
          locale: 'fr',
          width: Math.min(400, Math.max(200, Math.floor(width))),
        });
        setState('ready');
      } catch {
        if (live) setState('failed');
      }
    })();
    return () => { live = false; };
  }, [dark, width, round]);

  // Pas de bouton après 6 s (script bloqué, origine non autorisée…) : l'ancien bouton prend le relais.
  useEffect(() => {
    if (state !== 'loading') return undefined;
    const t = setTimeout(() => setState((s) => (s === 'loading' ? 'failed' : s)), 6000);
    return () => clearTimeout(t);
  }, [state]);

  if (Platform.OS !== 'web' || !GOOGLE_WEB_CLIENT_ID || state === 'failed') return <>{fallback}</>;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ minHeight: 44, alignItems: 'center', opacity: disabled ? 0.5 : 1 }}
      pointerEvents={disabled ? 'none' : 'auto'} testID="login.google.gsi">
      <View ref={host as never} style={{ alignItems: 'center' }} />
    </View>
  );
}
