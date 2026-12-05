import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';

import { auth } from '@/auth/adapter';
import { DEMO } from '@/lib/config';
import { APPEARANCE_LABEL, type AppearanceMode, useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Field, Icon, type IconName, Screen, Text, Wordmark } from '@/ui';

/** Sign-in: e-mail code, Google, Apple (iOS). Also offers the appearance choice. */
export default function Connexion() {
  const { c } = useTheme();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<null | 'send' | 'verify' | 'google' | 'apple'>(null);
  const [error, setError] = useState<string | null>(null);
  const [apple, setApple] = useState(false);

  useEffect(() => { auth.appleAvailable().then(setApple).catch(() => {}); }, []);

  const run = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => {
    setBusy(kind); setError(null);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : 'Réessaie.'); } finally { setBusy(null); }
  };
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <AppearanceButton />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.hero}>
          <Wordmark size={36} />
          <Text variant="body" tone="dim" center>La fripe près de chez toi.</Text>
        </View>

        <View style={{ gap: space.md }}>
          {!sent ? (
            <>
              <Field
                testID="login.email" label="E-mail" placeholder="toi@exemple.com" value={email} onChangeText={setEmail}
                autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email"
                returnKeyType="send" onSubmitEditing={() => emailOk && run('send', async () => { await auth.sendEmailCode(email); setSent(true); })}
              />
              <Button testID="login.send" title="Recevoir un code" disabled={!emailOk} loading={busy === 'send'}
                onPress={() => run('send', async () => { await auth.sendEmailCode(email); setSent(true); })} />
            </>
          ) : (
            <>
              <Text variant="callout" tone="dim">Code envoyé à {email.trim()}</Text>
              <Field
                testID="login.code" label="Code" placeholder="6 chiffres" value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              />
              <Button testID="login.verify" title="Valider" disabled={code.length !== 6} loading={busy === 'verify'}
                onPress={() => run('verify', () => auth.verifyEmailCode(email, code))} />
              <Button title="Changer d'adresse" kind="ghost" small onPress={() => { setSent(false); setCode(''); }} />
            </>
          )}
          {error ? <Text variant="footnote" tone="danger" center>{error}</Text> : null}
          {DEMO ? <Text variant="footnote" tone="dim" center>Démo : n'importe quel e-mail, code 123456</Text> : null}
        </View>

        <View style={styles.or}>
          <View style={[styles.rule, { backgroundColor: c.line }]} />
          <Text variant="footnote" tone="dim">ou</Text>
          <View style={[styles.rule, { backgroundColor: c.line }]} />
        </View>

        <View style={{ gap: space.sm }}>
          <OAuthButton testID="login.google" label="Continuer avec Google" logo="G" busy={busy === 'google'}
            onPress={() => run('google', () => auth.signInWithGoogle())} />
          {apple ? (
            <OAuthButton testID="login.apple" label="Continuer avec Apple" logo="" busy={busy === 'apple'}
              onPress={() => run('apple', () => auth.signInWithApple())} />
          ) : null}
        </View>

      </KeyboardAvoidingView>
    </Screen>
  );
}

const NEXT: Record<AppearanceMode, AppearanceMode> = { system: 'light', light: 'dark', dark: 'system' };
const MODE_ICON: Record<AppearanceMode, IconName> = { system: 'phone-portrait-outline', light: 'sunny-outline', dark: 'moon-outline' };

/** Top-bar button: Système → Clair → Sombre, the icon shows the current choice. */
function AppearanceButton() {
  const { c, mode, setMode } = useTheme();
  return (
    <Pressable
      testID="login.appearance"
      accessibilityRole="button"
      accessibilityLabel={`Apparence : ${APPEARANCE_LABEL[mode]}`}
      onPress={() => setMode(NEXT[mode])}
      style={({ pressed }) => [styles.modeBtn, { backgroundColor: c.paperDim, opacity: pressed ? 0.7 : 1 }]}>
      <Icon name={MODE_ICON[mode]} size={18} />
      <Text variant="footnote">{APPEARANCE_LABEL[mode]}</Text>
    </Pressable>
  );
}

function OAuthButton({ label, logo, onPress, busy, testID }: { label: string; logo: string; onPress: () => void; busy: boolean; testID: string }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={busy ? undefined : onPress}
      style={({ pressed }) => [styles.oauth, { borderColor: c.lineStrong, backgroundColor: c.card, opacity: busy ? 0.5 : pressed ? 0.8 : 1 }]}>
      <Text variant="headline" style={{ width: 20, textAlign: 'center' }}>{logo}</Text>
      <Text variant="button">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingTop: space.sm },
  modeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill },
  hero: { alignItems: 'center', gap: 8, paddingTop: 32, paddingBottom: 36 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: space.xl },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  oauth: { minHeight: 48, borderRadius: radius.lg, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
});
