// Test phase (web only): try each colour theme on the whole site, then vote for one.
// One vote per member, can be changed; totals show once I have voted.
import { Redirect } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { ThemeVotes } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { THEME_NAMES, THEMES, type ThemeName } from '@/theme/themes';
import { fonts, radius, space } from '@/theme/tokens';
import { Button, Field, Icon, Screen, Text, useToast, useWebLayout } from '@/ui';

import { ThemePreview } from './ThemePreview';

export function ThemesScreen() {
  if (Platform.OS !== 'web') return <Redirect href="/" />;
  return <Themes />;
}

function Themes() {
  const { c, theme, setTheme } = useTheme();
  const { wide, width } = useWebLayout();
  const { status } = useSession();
  const signedIn = status === 'ready';
  const ask = useAskSignIn();
  const toast = useToast();
  const { data, setData } = useLoad<ThemeVotes | null>(() => (signedIn ? repo.themeVotes() : Promise.resolve(null)), [signedIn]);
  const [choice, setChoice] = useState<ThemeName | null>(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    if (data.mine && (THEME_NAMES as string[]).includes(data.mine)) setChoice(data.mine as ThemeName);
    setComment(data.comment);
  }, [data]);

  const cols = wide && width >= 1100 ? 2 : 1;
  const changed = !!choice && (choice !== data?.mine || comment.trim() !== (data?.comment ?? ''));

  const send = async () => {
    if (!signedIn) { ask('login', '/themes'); return; }
    if (!choice) return;
    setBusy(true); setError(null);
    try {
      setData(await repo.voteTheme(choice, comment));
      toast(data?.mine ? 'Vote modifié, merci' : 'Merci pour ton vote');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Réessaie dans un instant.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen wide edges={['bottom']}>
      <Head><title>Choisis les couleurs de ReFripe</title></Head>
      <View style={[styles.page, { maxWidth: 1120 }]}>
        <View style={{ gap: 6 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: wide ? 28 : 22, lineHeight: wide ? 36 : 30, color: c.text }}>Choisis les couleurs de ReFripe</Text>
          <Text variant="body" tone="dim">
            Essaie chaque thème sur tout le site, de jour et de nuit, puis vote pour ton préféré. Tu peux changer d’avis tant que le test dure.
          </Text>
        </View>

        <View style={[styles.grid, { flexDirection: cols > 1 ? 'row' : 'column' }]}>
          {THEME_NAMES.map((n) => {
            const t = THEMES[n];
            const picked = choice === n;
            const current = theme.name === n;
            return (
              <Pressable key={n} testID={`themes.card.${n}`} accessibilityRole="radio" accessibilityState={{ checked: picked }}
                onPress={() => setChoice(n)}
                style={[styles.card, cols > 1 && { width: '48.5%' }, { backgroundColor: c.card, borderColor: picked ? c.brandBlue : c.line, borderWidth: picked ? 2 : 1 }]}>
                <View style={styles.head}>
                  <Icon name={picked ? 'radio-button-on' : 'radio-button-off'} size={22} color={picked ? c.brandBlue : c.textDim} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="headline">{t.label}</Text>
                    <Text variant="footnote" tone="dim">{t.blurb}</Text>
                  </View>
                  <View style={styles.swatches}>
                    {t.swatches.map((s) => <View key={s} style={[styles.swatch, { backgroundColor: s, borderColor: c.lineStrong }]} />)}
                  </View>
                </View>
                <ThemePreview theme={t} />
                <View style={styles.foot}>
                  {current ? (
                    <View style={styles.inUse}><Icon name="checkmark" size={16} color={c.textDim} /><Text variant="footnote" tone="dim">Thème affiché en ce moment</Text></View>
                  ) : (
                    <Button testID={`themes.try.${n}`} title="Essayer sur le site" kind="secondary" small onPress={() => setTheme(n)} />
                  )}
                  {data && data.total > 0 && data.mine ? (
                    <Text variant="footnote" tone="dim">{data.counts[n] ?? 0} vote{(data.counts[n] ?? 0) > 1 ? 's' : ''}, {Math.round(((data.counts[n] ?? 0) / data.total) * 100)} %</Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.vote, { backgroundColor: c.card, borderColor: c.line }]}>
          <Text variant="headline">{data?.mine ? `Ton vote : ${THEMES[data.mine as ThemeName]?.label ?? data.mine}` : 'Ton vote'}</Text>
          <Field testID="themes.comment" label="Un mot sur ton choix (facultatif)" value={comment} onChangeText={setComment}
            placeholder="Ce qui te plaît, ce qui te gêne…" multiline maxLength={500} />
          {error ? <Text variant="footnote" tone="danger">{error}</Text> : null}
          <Button testID="themes.vote" loading={busy}
            disabled={signedIn ? !changed : false}
            title={!signedIn ? 'Se connecter pour voter' : !choice ? 'Choisis un thème' : data?.mine ? 'Modifier mon vote' : `Voter pour « ${THEMES[choice].label} »`}
            onPress={send} />
          {data?.mine ? <Text variant="footnote" tone="dim">{data.total} membre{data.total > 1 ? 's ont' : ' a'} voté pour l’instant.</Text> : null}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', alignSelf: 'center', gap: space.xl, paddingVertical: space.xl },
  grid: { flexWrap: 'wrap', gap: space.lg, justifyContent: 'space-between' },
  card: { borderRadius: radius.xl, padding: space.lg, gap: space.md },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  swatches: { flexDirection: 'row', gap: 4, paddingTop: 2 },
  swatch: { width: 16, height: 16, borderRadius: 8, borderWidth: 1 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 36 },
  inUse: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  vote: { borderRadius: radius.xl, borderWidth: 1, padding: space.lg, gap: space.md, maxWidth: 640, width: '100%', alignSelf: 'center' },
});
