// Sign-in methods (v4 decision: e-mail code + Google + Apple). Supabase in production, fake in demo mode.
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { getDemoDb } from '@/api';
import { RepoError } from '@/api/repository';
import { DEMO_OTP, ids } from '@/api/demo/store';
import { DEMO } from '@/lib/config';
import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

export interface AuthAdapter {
  /** Sends a 6-digit code by e-mail. */
  sendEmailCode(email: string): Promise<void>;
  verifyEmailCode(email: string, code: string): Promise<void>;
  signInWithGoogle(): Promise<void>;
  /** Native sheet on iOS; Apple web sign-in elsewhere. */
  signInWithApple(): Promise<void>;
  appleAvailable(): Promise<boolean>;
  signOut(): Promise<void>;
  /** Fires with the user id (or null) now and on every change. Returns unsubscribe. */
  onChange(cb: (userId: string | null) => void): () => void;
}

/** Where OAuth comes back: the web page itself, or refripe://auth/callback in the apps. */
export const authRedirect = () => (Platform.OS === 'web' ? `${window.location.origin}/` : Linking.createURL('auth/callback'));

/** Browser OAuth (Google everywhere, Apple on web/Android): full-page redirect on web, auth session in apps. */
async function oauth(provider: 'google' | 'apple'): Promise<void> {
  const name = provider === 'google' ? 'Google' : 'Apple';
  const redirectTo = authRedirect();
  if (Platform.OS === 'web') {
    const { error } = await supabase().auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw new RepoError(error.message, 'oauth');
    return; // the page goes to the provider and comes back; detectSessionInUrl finishes the sign-in
  }
  const { data, error } = await supabase().auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data?.url) throw new RepoError(error?.message ?? `Connexion ${name} impossible.`, 'oauth');
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return; // cancelled
  const code = new URL(res.url).searchParams.get('code');
  if (!code) throw new RepoError(`Connexion ${name} interrompue.`, 'oauth');
  const { error: e2 } = await supabase().auth.exchangeCodeForSession(code);
  if (e2) throw new RepoError(e2.message, 'oauth');
}

function supabaseAdapter(): AuthAdapter {
  const sb = () => supabase();
  return {
    async sendEmailCode(email) {
      const { error } = await sb().auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } });
      if (error) throw new RepoError(/rate/i.test(error.message) ? 'Trop de demandes. Réessaie dans une minute.' : error.message, 'otp');
    },
    async verifyEmailCode(email, code) {
      const { error } = await sb().auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
      if (error) throw new RepoError('Code incorrect ou expiré.', 'otp');
    },
    async signInWithGoogle() { await oauth('google'); },
    async signInWithApple() {
      // Web and Android: Apple's web sign-in through Supabase (Services ID configured in the dashboard).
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
        if (error) throw new RepoError(error.message, 'oauth');
      } catch (e) {
        if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return;
        throw e;
      }
    },
    async appleAvailable() {
      if (Platform.OS !== 'ios') return true;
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

/** Demo: any e-mail + code 123456 signs in as Awa; Google/Apple sign in as Awa directly. */
function demoAdapter(): AuthAdapter {
  const listeners = new Set<(id: string | null) => void>();
  const set = (id: string | null) => {
    const db = getDemoDb();
    if (db) db.me = id;
    listeners.forEach((l) => l(id));
  };
  return {
    async sendEmailCode(email) {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new RepoError('Adresse e-mail invalide.', 'otp');
    },
    async verifyEmailCode(_email, code) {
      if (code.trim() !== DEMO_OTP) throw new RepoError('Code incorrect ou expiré.', 'otp');
      set(ids.awa);
    },
    async signInWithGoogle() { set(ids.awa); },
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
