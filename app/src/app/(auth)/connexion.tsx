import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';

import { auth, MIN_PASSWORD, type CodeKind } from '@/auth/adapter';
import { GoogleWebButton } from '@/features/auth/GoogleWebButton';
import { GUEST_BROWSING } from '@/auth/guest';
import { useSession } from '@/auth/AuthProvider';
import { DEMO } from '@/lib/config';
import { PRELAUNCH } from '@/lib/prelaunch';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { AppearanceButton, Button, Field, Icon, type IconName, Screen, Text, Wordmark, useWideWeb } from '@/ui';

type Mode = 'login' | 'signup' | 'reset';
const RESEND_SECONDS = 60;

/**
 * Sign-in / sign-up: e-mail + password, then a 6-digit code sent by e-mail (second step).
 * Also Google, Apple, and "Mot de passe oublié" (code + new password).
 */
export default function Connexion() {
  const { c, dark } = useTheme();
  const wide = useWideWeb();
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; pour?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'signup' ? 'signup' : 'login');
  useEffect(() => { if (params.mode === 'signup' || params.mode === 'login') setMode(params.mode); }, [params.mode]);
  const { config } = useSession();
  // Inscription courte : Google et Apple d'abord, un seul mot de passe à saisir (l'œil permet de le relire).
  const short = PRELAUNCH && mode === 'signup';
  const selling = PRELAUNCH && params.pour === 'vendre';
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [codeKind, setCodeKind] = useState<CodeKind | null>(null);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [apple, setApple] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => { auth.appleAvailable().then(setApple).catch(() => {}); }, []);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  // Seule la dernière action affiche son erreur : une réponse tardive (ex. Apple qui revient après qu'on
  // a commencé l'inscription par e-mail) ne vient pas écraser le formulaire en cours.
  const runSeq = useRef(0);
  const run = async (key: string, fn: () => Promise<void>) => {
    const my = ++runSeq.current;
    setBusy(key); setError(null); setInfo(null);
    try { await fn(); } catch (e) {
      if (my === runSeq.current) setError(e instanceof Error && e.message ? e.message : 'Une erreur est survenue. Réessayez.');
    } finally { if (my === runSeq.current) setBusy(null); }
  };
  const codeSent = (kind: CodeKind) => { setCodeKind(kind); setCode(''); setWait(RESEND_SECONDS); };
  const switchMode = (m: Mode) => { setMode(m); setCodeKind(null); setError(null); setInfo(null); setCode(''); };

  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const pwOk = password.length >= MIN_PASSWORD;
  const canSubmit = mode === 'login' ? emailOk && password.length > 0
    : mode === 'signup' ? emailOk && pwOk && (short || password === password2)
      : emailOk;

  const submit = () => run('submit', async () => {
    if (mode === 'login') { const k = await auth.signIn(email, password); if (k !== 'done') codeSent(k); }
    else if (mode === 'signup') { if ((await auth.signUp(email, password)) === 'code') codeSent('signup'); }
    else { await auth.requestPasswordReset(email); codeSent('recovery'); }
  });
  const verify = () => run('verify', async () => {
    if (codeKind === 'recovery') await auth.resetPassword(email, code, newPassword);
    else if (codeKind) await auth.verifyCode(email, code, codeKind);
  });
  const resend = () => run('resend', async () => {
    if (!codeKind) return;
    await auth.resendCode(email, codeKind);
    setWait(RESEND_SECONDS);
    setInfo('Nouveau code envoyé.');
  });

  const title = codeKind ? 'Vérifiez vos e-mails' : mode === 'signup' ? 'Créer un compte' : mode === 'reset' ? 'Mot de passe oublié' : null;

  const orLine = (label: string) => (
    <View style={styles.or}>
      <View style={[styles.rule, { backgroundColor: c.line }]} />
      <Text variant="footnote" tone="dim">{label}</Text>
      <View style={[styles.rule, { backgroundColor: c.line }]} />
    </View>
  );
  const social = (
    <View style={{ gap: space.sm }}>
      {Platform.OS === 'web' && !DEMO ? (
        // Site : bouton officiel Google (affiche refripe.ci) ; l'ancien bouton reste en secours.
        <GoogleWebButton dark={dark} disabled={busy === 'google'}
          onCredential={(token, nonce) => run('google', () => auth.signInWithGoogleIdToken(token, nonce))}
          fallback={(
            <OAuthButton testID="login.google" label="Continuer avec Google" logo="logo-google" busy={busy === 'google'}
              onPress={() => run('google', () => auth.signInWithGoogle())} />
          )} />
      ) : (
        <OAuthButton testID="login.google" label="Continuer avec Google" logo="logo-google" busy={busy === 'google'}
          onPress={() => run('google', () => auth.signInWithGoogle())} />
      )}
      {apple ? (
        <OAuthButton testID="login.apple" label="Continuer avec Apple" logo="logo-apple" busy={busy === 'apple'}
          onPress={() => run('apple', () => auth.signInWithApple())} />
      ) : null}
    </View>
  );

  return (
    <Screen edges={['top', 'bottom']}>
      {wide && !GUEST_BROWSING ? null : (
        <View style={[styles.topBar, GUEST_BROWSING && { justifyContent: 'space-between' }]}>
          {GUEST_BROWSING ? (
            <Button testID="login.browse" title="Voir les articles" kind="ghost" small icon="arrow-back" onPress={leave} />
          ) : null}
          {wide ? null : <AppearanceButton testID="login.appearance" />}
        </View>
      )}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.hero}>
          <Wordmark size={36} />
          {selling && !codeKind && mode !== 'reset' ? (
            <>
              <Text variant="title" center style={{ marginTop: 8 }}>{mode === 'signup' ? 'Créez votre compte pour vendre' : 'Connectez-vous pour vendre'}</Text>
              <Text variant="body" tone="dim" center>
                {config?.commissionRate === 0 ? 'C’est gratuit, et sans commission pour le moment.' : 'Créer un compte et publier, c’est gratuit.'}
              </Text>
            </>
          ) : <Text variant="body" tone="dim" center>La fripe près de chez vous.</Text>}
        </View>

        {!codeKind && mode !== 'reset' ? (
          <View style={[styles.tabs, { backgroundColor: c.paperDim }]}>
            {(['login', 'signup'] as const).map((m) => (
              <Pressable key={m} testID={`login.tab.${m}`} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
                onPress={() => switchMode(m)}
                style={[styles.tab, mode === m && { backgroundColor: c.card }]}>
                <Text variant="button" style={{ color: mode === m ? c.text : c.textDim }}>{m === 'login' ? 'Se connecter' : 'Créer un compte'}</Text>
              </Pressable>
            ))}
          </View>
        ) : title ? <Text variant="title3" style={{ marginBottom: space.md }}>{title}</Text> : null}

        {short && !codeKind ? <>{social}{orLine('ou avec votre e-mail')}</> : null}

        <View style={{ gap: space.md }}>
          {!codeKind ? (
            <>
              <Field testID="login.email" label="E-mail" placeholder="vous@exemple.com" value={email} onChangeText={setEmail}
                autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" autoCorrect={false} />
              {mode !== 'reset' ? (
                <PasswordField testID="login.password" label="Mot de passe" value={password} onChange={setPassword}
                  show={showPassword} onToggle={() => setShowPassword(!showPassword)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  hint={mode === 'signup' ? `${MIN_PASSWORD} caractères minimum` : undefined}
                  error={mode === 'signup' && password && !pwOk ? `${MIN_PASSWORD} caractères minimum` : null} />
              ) : null}
              {mode === 'signup' && !short ? (
                <PasswordField testID="login.password2" label="Confirmez le mot de passe" value={password2} onChange={setPassword2}
                  show={showPassword} onToggle={() => setShowPassword(!showPassword)} autoComplete="new-password"
                  error={password2 && password2 !== password ? 'Les deux mots de passe sont différents' : null} />
              ) : null}
              <Button testID="login.submit" title={mode === 'login' ? 'Continuer' : mode === 'signup' ? 'Créer mon compte' : 'Recevoir un code'}
                disabled={!canSubmit} loading={busy === 'submit'} onPress={submit} />
              {mode === 'login' ? <Button title="Mot de passe oublié ?" kind="ghost" small onPress={() => switchMode('reset')} /> : null}
              {mode === 'reset' ? <Button title="Retour" kind="ghost" small onPress={() => switchMode('login')} /> : null}
            </>
          ) : (
            <>
              <Text variant="callout" tone="dim">
                {codeKind === 'recovery' ? 'Code envoyé à ' : 'Code de vérification envoyé à '}{email.trim()}
              </Text>
              <Field testID="login.code" label="Code" placeholder="6 chiffres" value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
              {codeKind === 'recovery' ? (
                <PasswordField testID="login.newPassword" label="Nouveau mot de passe" value={newPassword} onChange={setNewPassword}
                  show={showPassword} onToggle={() => setShowPassword(!showPassword)} autoComplete="new-password"
                  hint={`${MIN_PASSWORD} caractères minimum`} />
              ) : null}
              <Button testID="login.verify" title={codeKind === 'recovery' ? 'Changer le mot de passe' : 'Valider'}
                disabled={code.length !== 6 || (codeKind === 'recovery' && newPassword.length < MIN_PASSWORD)}
                loading={busy === 'verify'} onPress={verify} />
              <Button testID="login.resend" title={wait > 0 ? `Renvoyer le code (${wait} s)` : 'Renvoyer le code'} kind="ghost" small
                disabled={wait > 0} loading={busy === 'resend'} onPress={resend} />
              <Text variant="footnote" tone="dim" center>Rien reçu ? Regardez dans les spams.</Text>
              <Button title="Changer d'adresse" kind="ghost" small onPress={() => { setCodeKind(null); setCode(''); }} />
            </>
          )}
          {error ? <Text testID="login.error" variant="footnote" tone="danger" center>{error}</Text> : null}
          {info ? <Text variant="footnote" tone="money" center>{info}</Text> : null}
          {DEMO ? <Text variant="footnote" tone="dim" center>Démo : awa@refripe.demo / refripe123, code 123456</Text> : null}
        </View>

        {!codeKind && mode !== 'reset' && !short ? <>{orLine('ou')}{social}</> : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

function PasswordField({ label, value, onChange, show, onToggle, hint, error, autoComplete, testID }: {
  label: string; value: string; onChange: (v: string) => void; show: boolean; onToggle: () => void;
  hint?: string; error?: string | null; autoComplete: 'current-password' | 'new-password'; testID: string;
}) {
  const { c } = useTheme();
  return (
    <View>
      <Field testID={testID} label={label} value={value} onChangeText={onChange} secureTextEntry={!show}
        autoCapitalize="none" autoCorrect={false} autoComplete={autoComplete} textContentType={autoComplete === 'new-password' ? 'newPassword' : 'password'}
        hint={hint} error={error} style={{ paddingRight: 40 }} />
      <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        onPress={onToggle} style={styles.eye}>
        <Icon name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={c.textDim} />
      </Pressable>
    </View>
  );
}

function OAuthButton({ label, logo, onPress, busy, testID }: { label: string; logo: IconName; onPress: () => void; busy: boolean; testID: string }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={busy ? undefined : onPress}
      style={({ pressed }) => [styles.oauth, { borderColor: c.lineStrong, backgroundColor: c.card, opacity: busy ? 0.5 : pressed ? 0.8 : 1 }]}>
      <Icon name={logo} size={20} />
      <Text variant="button">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingTop: space.sm },
  hero: { alignItems: 'center', gap: 8, paddingTop: 24, paddingBottom: 28 },
  tabs: { flexDirection: 'row', borderRadius: radius.lg, padding: 4, marginBottom: space.lg },
  tab: { flex: 1, minHeight: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  eye: { position: 'absolute', right: 4, top: 26, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: space.xl },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  oauth: { minHeight: 48, borderRadius: radius.lg, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
});
