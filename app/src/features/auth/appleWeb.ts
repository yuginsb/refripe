// Site : connexion Apple en fenêtre Apple (Sign in with Apple JS) au lieu de la redirection par Supabase.
// Apple affiche alors refripe.ci, pas l'adresse Supabase. Le jeton reçu est passé à Supabase
// (signInWithIdToken) avec un nonce : Apple recopie son empreinte SHA-256, Supabase la vérifie.
// Prérequis côté Apple : le Services ID ci.refripe.web déclare le domaine refripe.ci et l'adresse de
// retour https://refripe.ci/connexion. Le script et le nonce sont préparés à l'avance, pour que la
// fenêtre s'ouvre directement au clic (sinon le navigateur la bloque).

const SCRIPT = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/fr_FR/appleid.auth.js';
export const APPLE_WEB_CLIENT_ID = 'ci.refripe.web';

type AppleAuth = {
  init(o: Record<string, unknown>): void;
  signIn(): Promise<{ authorization?: { id_token?: string } }>;
};
type AppleWindow = Window & { AppleID?: { auth?: AppleAuth } };

let scriptPromise: Promise<AppleAuth> | null = null;
let nonce: { raw: string; hashed: string } | null = null;

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function freshNonce() {
  const raw = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  nonce = { raw, hashed: await sha256Hex(raw) };
}

function loadApple(): Promise<AppleAuth> {
  const w = window as AppleWindow;
  if (w.AppleID?.auth) return Promise.resolve(w.AppleID.auth);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<AppleAuth>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (w.AppleID?.auth ? resolve(w.AppleID.auth) : reject(new Error('apple')));
    s.onerror = () => { scriptPromise = null; reject(new Error('apple')); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/** À appeler dès l'affichage de la page de connexion. */
export function preloadAppleWeb() {
  loadApple().catch(() => {});
  if (!nonce) freshNonce().catch(() => {});
}

/** null : pas prêt (script bloqué…) → l'appelant passe par la redirection. */
export function appleWebReady() {
  return Boolean((window as AppleWindow).AppleID?.auth && nonce);
}

/** Ouvre la fenêtre Apple. Renvoie le jeton et le nonce brut, ou null si la personne ferme la fenêtre. */
export async function appleWebSignIn(): Promise<{ token: string; rawNonce: string } | null> {
  const auth = (window as AppleWindow).AppleID?.auth;
  const n = nonce;
  if (!auth || !n) throw new Error('apple-not-ready');
  auth.init({
    clientId: APPLE_WEB_CLIENT_ID,
    scope: 'name email',
    redirectURI: `${window.location.origin}/connexion`,
    nonce: n.hashed,
    usePopup: true,
  });
  nonce = null;
  freshNonce().catch(() => {});
  try {
    const res = await auth.signIn();
    const token = res.authorization?.id_token;
    return token ? { token, rawNonce: n.raw } : null;
  } catch (e) {
    const err = (e as { error?: string })?.error;
    if (err === 'popup_closed_by_user' || err === 'user_cancelled_authorize') return null;
    throw e;
  }
}
