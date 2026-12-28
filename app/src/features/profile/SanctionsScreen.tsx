// Member side: my warnings and sanctions, with the option to contest each one once.
import { Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { admin, type Sanction } from '@/api/admin';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, EmptyState, ErrorState, Field, Loading, Screen, Text, useToast } from '@/ui';

const LABEL: Record<Sanction['kind'], string> = { warning: 'Avertissement', suspension: 'Suspension', ban: 'Compte fermé' };
const APPEAL: Record<Sanction['appealStatus'], string> = {
  none: '', pending: 'Contestation envoyée, l’équipe vous répond vite.', accepted: 'Contestation acceptée : sanction annulée.',
  rejected: 'Contestation refusée : sanction maintenue.',
};

const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export function SanctionsScreen() {
  const { data, error, loading, reload, setData } = useLoad(() => admin.mySanctions(), []);
  let body;
  if (loading && !data) body = <Loading />;
  else if (error && !data) body = <ErrorState error={error} onRetry={reload} />;
  else if (!data?.length) body = <EmptyState icon="shield-checkmark-outline" title="Aucun avertissement" />;
  else {
    body = data.map((s, i) => (
      <SanctionItem key={s.id} s={s} last={i === data.length - 1}
        onAppealed={() => setData(data.map((x) => (x.id === s.id ? { ...x, appealStatus: 'pending', canAppeal: false } : x)))} />
    ));
  }
  return (
    <Screen edges={['bottom']} onRefresh={reload} refreshing={loading && !!data}>
      <Stack.Screen options={{ title: 'Avertissements et sanctions' }} />
      <View style={{ paddingTop: space.md }}>{body}</View>
    </Screen>
  );
}

function SanctionItem({ s, last, onAppealed }: { s: Sanction; last: boolean; onAppealed: () => void }) {
  const { c } = useTheme();
  const toast = useToast();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await admin.appealSanction(s.id, text);
      onAppealed();
      setWriting(false);
      toast('Contestation envoyée');
    } catch (e) { toast(e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  return (
    <View style={[styles.item, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }]} testID={`sanctions.${s.id}`}>
      <Text variant="headline">{LABEL[s.kind]}{s.liftedAt ? ' (levée)' : ''}</Text>
      <Text variant="callout">{s.reason}</Text>
      <Text variant="footnote" tone="dim">
        Le {day(s.createdAt)}{s.endsAt && !s.liftedAt ? `, jusqu'au ${day(s.endsAt)}` : ''}
      </Text>
      {APPEAL[s.appealStatus] ? <Text variant="footnote" tone="dim">{APPEAL[s.appealStatus]}</Text> : null}
      {s.canAppeal && !writing ? (
        <Button title="Contester" kind="secondary" small onPress={() => setWriting(true)} style={{ alignSelf: 'flex-start' }} testID="sanctions.appeal" />
      ) : null}
      {writing ? (
        <View style={{ gap: 8 }}>
          <Field value={text} onChangeText={setText} placeholder="Expliquez ce qui s'est passé" multiline autoFocus testID="sanctions.appeal.text" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Annuler" kind="ghost" small onPress={() => setWriting(false)} style={{ flex: 1 }} />
            <Button title="Envoyer" small loading={busy} disabled={text.trim().length < 10} onPress={send} style={{ flex: 1 }} testID="sanctions.appeal.send" />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { paddingVertical: 14, gap: 6 },
});
