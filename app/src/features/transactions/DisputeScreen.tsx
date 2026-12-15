// "Un problème ?" modal: reason, details, up to 3 photos → openDispute → back to the order.
import { useRouter } from 'expo-router';
import { useRouteParams } from '@/lib/routeRef';
import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { DisputeReason } from '@/api/types';
import { DISPUTE_REASONS } from '@/lib/catalog';
import { notify } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Chip, Field, Icon, Screen, Text, useToast } from '@/ui';

import { pickPhotos } from './photos';

const MAX = 3;

export function DisputeScreen() {
  const { orderId } = useRouteParams<{ orderId: string }>();
  const router = useRouter();
  const toast = useToast();
  const { c } = useTheme();
  const [reason, setReason] = useState<DisputeReason | null>(null);
  const [details, setDetails] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    try { const more = await pickPhotos(MAX - photos.length); setPhotos((p) => [...p, ...more].slice(0, MAX)); } catch (e) { notify('Photo', e instanceof Error ? e.message : undefined); }
  };
  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await repo.openDispute(orderId, reason, details, photos);
      toast('Signalement envoyé');
      router.back();
    } catch (e) { notify('Oups', e instanceof Error ? e.message : undefined); } finally { setBusy(false); }
  };

  return (
    <Screen edges={['bottom']} bottom={<Button title="Envoyer" onPress={send} loading={busy} disabled={!reason} testID="dispute.send" />}>
      <View style={{ gap: space.xl, paddingTop: space.lg }}>
        <View style={{ gap: 10 }}>
          <Text variant="headline">Que se passe-t-il ?</Text>
          <View style={styles.chips}>
            {DISPUTE_REASONS.map((r) => <Chip key={r.value} testID={`dispute.reason.${r.value}`} label={r.label} selected={reason === r.value} onPress={() => setReason(r.value)} />)}
          </View>
        </View>
        <Field testID="dispute.details" label="Détails" value={details} onChangeText={setDetails} multiline maxLength={2000} placeholder="Ce qui ne va pas" style={{ minHeight: 96, textAlignVertical: 'top' }} />
        <View style={{ gap: 10 }}>
          <Text variant="subheadline" tone="dim">Photos ({photos.length}/{MAX})</Text>
          <View style={styles.photos}>
            {photos.map((uri, i) => (
              <View key={uri + i}>
                <Image source={{ uri }} style={styles.photo} contentFit="cover" accessibilityLabel={`Photo ${i + 1}`} />
                <Pressable accessibilityRole="button" accessibilityLabel="Retirer la photo" onPress={() => setPhotos((p) => p.filter((_, j) => j !== i))} hitSlop={10}
                  style={[styles.remove, { backgroundColor: c.overlay }]}>
                  <Icon name="close" size={16} />
                </Pressable>
              </View>
            ))}
            {photos.length < MAX ? (
              <Pressable testID="dispute.addPhoto" accessibilityRole="button" accessibilityLabel="Ajouter une photo" onPress={add} style={[styles.photo, styles.add, { borderColor: c.lineStrong }]}>
                <Icon name="camera-outline" size={26} color={c.textDim} />
              </Pressable>
            ) : null}
          </View>
        </View>
        <Text variant="footnote" tone="dim">Le versement est suspendu le temps qu’on regarde.</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photos: { flexDirection: 'row', gap: 10 },
  photo: { width: 88, height: 88, borderRadius: radius.md },
  add: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
