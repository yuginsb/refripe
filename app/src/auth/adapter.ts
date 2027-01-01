// Sign-in methods (v4.2): e-mail + password with an e-mail code as second step, Google, Apple.
// Supabase in production, an in-memory fake in demo mode.
//
// Password + code:
//   • Sign-up: signUp(email, password) → Supabase e-mails a 6-digit code (template "Confirm signup")
//     → verifyCode(kind 'signup') opens the session.
//   • Sign-in: the password is checked on a throw-away client (its session is never stored, so the app
//     doesn't open), then a code is e-mailed (template "Magic Link") → verifyCode(kind 'login') opens the session.
//     E-mail access alone already allows a password reset, so the code protects against a leaked password.
//   • Forgotten password: code e-mailed (template "Reset Password") → resetPassword(email, code, new password).
import { createClient } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { getDemoDb } from '@/api';
import { DEMO_OTP, ids, uuid } from '@/api/demo/store';
import { RepoError } from '@/api/repository';
import { DEMO, SUPABASE_ANON_KEY, SUPABASE_URL, APPLE_WEB_SIGN_IN, APPLE_WEB_POPUP, GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID, REVIEW_EMAIL } from '@/lib/config';
import { appleWebReady, appleWebSignIn, preloadAppleWeb } from '@/features/auth/appleWeb';
import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

export type CodeKind = 'signup' | 'login' | 'recovery';
export const MIN_PASSWORD = 8;

export interface AuthAdapter {
  /** Creates the account and e-mails a code. Returns 'code' (verify next) or 'done' (no confirmation needed). */
  signUp(email: string, password: string): Promise<'code' | 'done'>;
  /** Checks the password, then e-mails a login code. Returns the kind of code that was sent. */
  /** 'done' : session ouverte sans code (compte de vérification Apple / Google seulement). */
  signIn(email: string, password: string): Promise<CodeKind | 'done'>;
  verifyCode(email: string, code: string, kind: CodeKind): Promise<void>;
  resendCode(email: string, kind: CodeKind): Promise<void>;
  /** E-mails a code to choose a new password. */
  requestPasswordReset(email: string): Promise<void>;
  resetPassword(email: string, code: string, newPassword: string): Promise<void>;
  signInWithGoogle(): Promise<void>;
  /** Site: Google's official button hands an ID token (+ the raw nonce whose hash it carries). */
  signInWithGoogleIdToken(token: string, rawNonce: string): Promise<void>;
  /** Native sheet on iOS; Apple web sign-in elsewhere. */
  signInWithApple(): Promise<void>;
  appleAvailable(): Promise<boolean>;
  signOut(): Promise<void>;
  /** Fires with the user id (or null) now and on every change. Returns unsubscribe. */
  onChange(cb: (userId: string | null) => void): () => void;
}

/** Where OAuth comes back: the web page itself, or refripe://auth/callback in the apps. */
export const authRedirect = () => (Platform.OS === 'web' ? `${window.location.origin}/` : Linking.createURL('auth/callback'));

const clean = (email: string) => email.trim().toLowerCase();

/** Supabase error → short French message. */
function authError(e: { message?: string; status?: number; code?: string } | null | undefined, fallback: string): RepoError {
  const m = e?.message ?? '';
  if (/rate limit|too many|security purposes|after \d+ seconds/i.test(m)) return new RepoError('Trop de demandes. Attendez une minute avant de redemander un code.', 'rate_limit');
  if (/invalid login credentials/i.test(m)) return new RepoError('E-mail ou mot de passe incorrect.', 'invalid_credentials');
  if (/already registered|already been registered|user_already_exists/i.test(m)) return new RepoError('Un compte existe déjà avec cet e-mail. Connectez-vous.', 'user_exists');
  if (/password should be|weak password|at least/i.test(m)) return new RepoError(`Mot de passe trop faible : ${MIN_PASSWORD} caractères minimum.`, 'weak_password');
  if (/expired|invalid.*(otp|token)|token.*(expired|invalid)/i.test(m)) return new RepoError('Code incorrect ou expiré.', 'otp');
  if (/signups not allowed|signup.*disabled/i.test(m)) return new RepoError('Les inscriptions sont fermées pour le moment.', 'signup_disabled');
  if (/Failed to fetch|Network request failed|NetworkError|Load failed|timed? ?out|ETIMEDOUT/i.test(m)) return new RepoError('Connexion au serveur impossible. Vérifiez votre réseau et réessayez.', 'network');
  if (/email not confirmed/i.test(m)) return new RepoError('Adresse e-mail pas encore confirmée : saisissez le code reçu par e-mail.', 'email_not_confirmed');
  if (/invalid format|validate email|invalid email|email address .* is invalid/i.test(m)) return new RepoError('Adresse e-mail invalide. Vérifiez-la.', 'invalid_email');
  if (/audience|id_token|nonce|provider .*(disabled|not enabled)|Unsupported provider|missing OAuth secret|oauth/i.test(m)) return new RepoError(`${fallback} Réessayez dans un instant ou créez votre compte avec votre e-mail.`, 'provider');
  if (/database error|unexpected_failure|internal server error|^5\d\d/i.test(m) || (e?.status ?? 0) >= 500) return new RepoError('Le service est momentanément indisponible. Réessayez dans un instant.', 'server');
  // Message technique (souvent en anglais) : jamais affiché tel quel, on garde une phrase claire.
  if (m) console.warn('[auth]', e?.code ?? '', m);
  const technical = !m || /^[\x00-\x7F]*$/.test(m);
  return new RepoError(technical ? fallback : m, e?.code ?? 'auth');
}

/** Browser OAuth (Google everywhere, Apple on web/Android). */
async function oauth(provider: 'google' | 'apple'): Promise<void> {
  const name = provider === 'google' ? 'Google' : 'Apple';
  const redirectTo = authRedirect();
  if (Platform.OS === 'web') {
    const { error } = await supabase().auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw authError(error, `Connexion ${name} impossible.`);
    return; // the page goes to the provider and comes back; detectSessionInUrl finishes the sign-in
  }
  const { data, error } = await supabase().auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data?.url) throw authError(error, `Connexion ${name} impossible.`);
  // Ephemeral session: iOS then skips its « ReFripe souhaite utiliser … pour se connecter » alert
  // (the price: Google doesn't reuse a sign-in from Safari, the person types their account once).
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo, { preferEphemeralSession: true });
  if (res.type !== 'success') return; // cancelled
  const code = new URL(res.url).searchParams.get('code');
  if (!code) throw new RepoError(`Connexion ${name} interrompue.`, 'oauth');
  const { error: e2 } = await supabase().auth.exchangeCodeForSession(code);
  if (e2) throw authError(e2, `Connexion ${name} impossible.`);
}

function supabaseAdapter(): AuthAdapter {
  const sb = () => supabase();
  /** Throw-away client: checks a password without storing the session (the app stays on the sign-in screen). */
  const checker = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'refripe-password-check' },
  });
  const otpType = (kind: CodeKind) => (kind === 'signup' ? 'signup' : kind === 'recovery' ? 'recovery' : 'email') as 'signup' | 'recovery' | 'email';

  const sendLoginCode = async (email: string) => {
    const { error } = await sb().auth.signInWithOtp({ email: clean(email), options: { shouldCreateUser: false } });
    if (error) throw authError(error, 'Envoi du code impossible.');
  };

  return {
    async signUp(email, password) {
      if (password.length < MIN_PASSWORD) throw new RepoError(`Mot de passe : ${MIN_PASSWORD} caractères minimum.`, 'weak_password');
      const { data, error } = await sb().auth.signUp({ email: clean(email), password, options: { emailRedirectTo: authRedirect() } });
      if (error) throw authError(error, 'Inscription impossible.');
      // Supabase answers an already-confirmed e-mail with a user without identities (no e-mail is sent).
      if (data.user && (data.user.identities?.length ?? 0) === 0) throw new RepoError('Un compte existe déjà avec cet e-mail. Connectez-vous.', 'user_exists');
      return data.session ? 'done' : 'code';
    },
    async signIn(email, password) {
      // Compte réservé aux équipes de vérification Apple / Google : elles ne reçoivent pas nos e-mails,
      // donc pas de code ; le mot de passe (long, connu d'elles seules) suffit.
      if (clean(email) === REVIEW_EMAIL) {
        const { error } = await sb().auth.signInWithPassword({ email: clean(email), password });
        if (error) throw authError(error, 'Connexion impossible.');
        return 'done';
      }
      const check = checker();
      const { error } = await check.auth.signInWithPassword({ email: clean(email), password });
      if (error) {
        if (/not confirmed/i.test(error.message)) {
          // Account created but e-mail never confirmed: send the sign-up code again.
          const { error: e2 } = await sb().auth.resend({ type: 'signup', email: clean(email) });
          if (e2) throw authError(e2, 'Envoi du code impossible.');
          return 'signup';
        }
        throw authError(error, 'Connexion impossible.');
      }
      await check.auth.signOut({ scope: 'local' }).catch(() => {});
      await sendLoginCode(email);
      return 'login';
    },
    async verifyCode(email, code, kind) {
      const { error } = await sb().auth.verifyOtp({ email: clean(email), token: code.trim(), type: otpType(kind) });
      if (error) throw authError(error, 'Code incorrect ou expiré.');
    },
    async resendCode(email, kind) {
      if (kind === 'signup') {
        const { error } = await sb().auth.resend({ type: 'signup', email: clean(email) });
        if (error) throw authError(error, 'Envoi du code impossible.');
      } else if (kind === 'recovery') {
        const { error } = await sb().auth.resetPasswordForEmail(clean(email), { redirectTo: authRedirect() });
        if (error) throw authError(error, 'Envoi du code impossible.');
      } else {
        await sendLoginCode(email);
      }
    },
    async requestPasswordReset(email) {
      const { error } = await sb().auth.resetPasswordForEmail(clean(email), { redirectTo: authRedirect() });
      if (error) throw authError(error, 'Envoi du code impossible.');
    },
    async resetPassword(email, code, newPassword) {
      if (newPassword.length < MIN_PASSWORD) throw new RepoError(`Mot de passe : ${MIN_PASSWORD} caractères minimum.`, 'weak_password');
      // Verify on the throw-away client, set the password there, then open the real session with a login code-free sign-in.
      const check = checker();
      const { error } = await check.auth.verifyOtp({ email: clean(email), token: code.trim(), type: 'recovery' });
      if (error) throw authError(error, 'Code incorrect ou expiré.');
      const { error: e2 } = await check.auth.updateUser({ password: newPassword });
      if (e2) throw authError(e2, 'Mot de passe refusé.');
      await check.auth.signOut({ scope: 'local' }).catch(() => {});
      // The person just proved access to the e-mail: sign in directly.
      const { error: e3 } = await sb().auth.signInWithPassword({ email: clean(email), password: newPassword });
      if (e3) throw authError(e3, 'Connexion impossible.');
    },
    async signInWithGoogle() {
      // iPhone : écran Google intégré (affiche ReFripe, pas l'adresse Supabase). Ailleurs : redirection.
      if (Platform.OS !== 'ios') { await oauth('google'); return; }
      const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } = await import('@react-native-google-signin/google-signin');
      GoogleSignin.configure({ iosClientId: GOOGLE_IOS_CLIENT_ID, webClientId: GOOGLE_WEB_CLIENT_ID });
      let token: string | null = null;
      try {
        const res = await GoogleSignin.signIn();
        if (!isSuccessResponse(res)) return; // fenêtre fermée
        token = res.data.idToken;
      } catch (e) {
        if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) return;
        throw new Error('Connexion Google impossible.');
      }
      if (!token) throw new Error('Connexion Google impossible.');
      const { error } = await sb().auth.signInWithIdToken({ provider: 'google', token });
      if (error) throw authError(error, 'Connexion Google impossible.');
    },
    async signInWithGoogleIdToken(token, rawNonce) {
      const { error } = await sb().auth.signInWithIdToken({ provider: 'google', token, nonce: rawNonce });
      if (error) throw authError(error, 'Connexion Google impossible.');
    },
    async signInWithApple() {
      if (Platform.OS === 'web' && APPLE_WEB_POPUP && appleWebReady()) {
        // Fenêtre Apple (affiche refripe.ci) ; en cas d'échec technique, l'ancienne redirection.
        let res: { token: string; rawNonce: string } | null;
        try { res = await appleWebSignIn(); } catch { await oauth('apple'); return; }
        if (!res) return; // fenêtre fermée
        const { error } = await sb().auth.signInWithIdToken({ provider: 'apple', token: res.token, nonce: res.rawNonce });
        if (error) throw authError(error, 'Connexion Apple impossible.');
        return;
      }
      if (Platform.OS !== 'ios') { await oauth('apple'); return; }
      const rawNonce = Crypto.randomUUID();
      const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
      try {
        const cred = await AppleAuthentication.signInAsync({
          requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
          nonce: hashed,
        });
        if (!cred.identityToken) throw new RepoError('Connexion Apple impossible.', 'oauth');
        const { error } = await sb().auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: rawNonce });
        if (error) throw authError(error, 'Connexion Apple impossible.');
      } catch (e) {
        if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return;
        throw e;
      }
    },
    async appleAvailable() {
      // iPhone : l'écran natif d'Apple. Site : seulement quand le Services ID et le secret Apple sont posés
      // dans Supabase (APPLE_WEB_SIGN_IN). Android : non.
      if (Platform.OS === 'web') {
        if (APPLE_WEB_SIGN_IN && APPLE_WEB_POPUP) preloadAppleWeb();
        return APPLE_WEB_SIGN_IN;
      }
      if (Platform.OS !== 'ios') return false;
      return AppleAuthentication.isAvailableAsync();
    },
    async signOut() { await sb().auth.signOut(); },
    onChange(cb) {
      sb().auth.getSession().then(({ data }) => cb(data.session?.user.id ?? null));
      const { data } = sb().auth.onAuthStateChange((_e, session) => cb(session?.user.id ?? null));
      return () => data.subscription.unsubscribe();
    },
  };
}

/**
 * Demo: accounts live in memory. awa@refripe.demo / refripe123 is Awa (seeded data); any new e-mail creates
 * a fresh account. Every code is 123456. Google / Apple sign in as Awa.
 */
function demoAdapter(): AuthAdapter {
  const listeners = new Set<(id: string | null) => void>();
  const accounts = new Map<string, { id: string; password: string; confirmed: boolean }>([
    ['awa@refripe.demo', { id: ids.awa, password: 'refripe123', confirmed: true }],
  ]);
  const set = (id: string | null) => {
    const db = getDemoDb();
    if (db) db.me = id;
    listeners.forEach((l) => l(id));
  };
  const valid = (email: string) => { if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new RepoError('Adresse e-mail invalide.', 'email'); };
  return {
    async signUp(email, password) {
      valid(email);
      if (password.length < MIN_PASSWORD) throw new RepoError(`Mot de passe : ${MIN_PASSWORD} caractères minimum.`, 'weak_password');
      const a = accounts.get(clean(email));
      if (a?.confirmed) throw new RepoError('Un compte existe déjà avec cet e-mail. Connectez-vous.', 'user_exists');
      accounts.set(clean(email), { id: a?.id ?? uuid(), password, confirmed: false });
      return 'code';
    },
    async signIn(email, password) {
      valid(email);
      const a = accounts.get(clean(email));
      if (!a || a.password !== password) throw new RepoError('E-mail ou mot de passe incorrect.', 'invalid_credentials');
      return a.confirmed ? 'login' : 'signup';
    },
    async verifyCode(email, code) {
      if (code.trim() !== DEMO_OTP) throw new RepoError('Code incorrect ou expiré.', 'otp');
      const a = accounts.get(clean(email));
      if (!a) throw new RepoError('Code incorrect ou expiré.', 'otp');
      a.confirmed = true;
      set(a.id);
    },
    async resendCode() {},
    async requestPasswordReset(email) { valid(email); },
    async resetPassword(email, code, newPassword) {
      if (code.trim() !== DEMO_OTP) throw new RepoError('Code incorrect ou expiré.', 'otp');
      if (newPassword.length < MIN_PASSWORD) throw new RepoError(`Mot de passe : ${MIN_PASSWORD} caractères minimum.`, 'weak_password');
      const a = accounts.get(clean(email));
      if (!a) throw new RepoError('Aucun compte avec cet e-mail.', 'not_found');
      a.password = newPassword;
      a.confirmed = true;
      set(a.id);
    },
    async signInWithGoogle() { set(ids.awa); },
    async signInWithGoogleIdToken() { set(ids.awa); },
    async signInWithApple() { set(ids.awa); },
    async appleAvailable() { return true; },
    async signOut() { set(null); },
    onChange(cb) {
      listeners.add(cb);
      cb(getDemoDb()?.me ?? null);
      return () => { listeners.delete(cb); };
    },
  };
}

export const auth: AuthAdapter = DEMO ? demoAdapter() : supabaseAdapter();
