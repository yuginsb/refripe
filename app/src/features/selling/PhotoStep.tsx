import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import type { LocalPhoto } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Button, Field, Icon, Text } from '@/ui';

import { GUIDED_SLOTS, slotLabel, type PhotoSlot } from './draftStore';
import { CAN_USE_CAMERA } from './photos';

export function PhotoStep({
  photos, slots, min, max, busy, onAdd, onRemove, onFirst, defectComment, onDefectComment,
}: {
  photos: LocalPhoto[]; slots: PhotoSlot[]; min: number; max: number; busy: boolean;
  defectComment: string; onDefectComment: (t: string) => void;
  onAdd: (source: 'library' | 'camera' | 'ask', slot: PhotoSlot | null) => void;
  onRemove: (i: number) => void; onFirst: (i: number) => void;
}) {
  const { c } = useTheme();
  // The defect is a text field (below), not a photo tile; a defect photo stays possible via « + ».
  const missing = GUIDED_SLOTS.filter((g) => g.slot !== 'defaut' && !slots.includes(g.slot));
  const full = photos.length >= max;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Text variant="title">Tes photos</Text>
        <Text variant="callout" tone="dim">
          {photos.length < min ? `${min} photos minimum. ` : `${photos.length}/${max} photos. `}Lumière du jour, fond uni
        </Text>
      </View>

      <View style={styles.grid}>
        {photos.map((p, i) => (
          <View key={`${p.uri.slice(-24)}-${i}`} style={styles.cell}>
            <View style={[styles.tile, { backgroundColor: c.paperDim }]}>
              <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
              <View style={[styles.badge, { backgroundColor: c.overlay }]}>
                <Text variant="caption" numberOfLines={1}>{i === 0 ? 'Principale' : slotLabel(slots[i] ?? 'autre')}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Retirer la photo" onPress={() => onRemove(i)}
                hitSlop={8} style={[styles.remove, { backgroundColor: c.overlay }]}>
                <Icon name="close" size={16} />
              </Pressable>
            </View>
            {i > 0 ? (
              <Pressable accessibilityRole="button" onPress={() => onFirst(i)} style={styles.first} hitSlop={6}>
                <Text variant="footnote" tone="blue">Mettre en premier</Text>
              </Pressable>
            ) : <View style={styles.first}><Text variant="footnote" tone="dim">{slotLabel(slots[0] ?? 'autre')}</Text></View>}
          </View>
        ))}
        {!full && missing.map((g) => (
          <View key={g.slot} style={styles.cell}>
            <Pressable testID={`sell.slot.${g.slot}`} accessibilityRole="button" accessibilityLabel={`Ajouter : ${g.label}`}
              onPress={() => onAdd('ask', g.slot)} disabled={busy}
              style={({ pressed }) => [styles.tile, styles.empty, { borderColor: c.lineStrong, backgroundColor: c.paperDim, opacity: pressed ? 0.7 : 1 }]}>
              <Icon name={g.slot === 'defaut' ? 'search-outline' : 'camera-outline'} size={24} color={c.textDim} />
              <Text variant="footnote" tone="dim" center>{g.label}</Text>
            </Pressable>
            <View style={styles.first} />
          </View>
        ))}
        {!full ? (
          <View style={styles.cell}>
            <Pressable testID="sell.slot.autre" accessibilityRole="button" accessibilityLabel="Ajouter une autre photo"
              onPress={() => onAdd('ask', 'autre')} disabled={busy}
              style={({ pressed }) => [styles.tile, styles.empty, { borderColor: c.lineStrong, opacity: pressed ? 0.7 : 1 }]}>
              <Icon name="add" size={28} color={c.textDim} />
              <Text variant="footnote" tone="dim">Ajouter</Text>
            </Pressable>
            <View style={styles.first} />
          </View>
        ) : null}
      </View>

      {!full ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button testID="sell.library" title="Galerie" icon="images-outline" kind="secondary" loading={busy}
            onPress={() => onAdd('library', null)} style={{ flex: 1 }} />
          {CAN_USE_CAMERA ? (
            <Button title="Appareil photo" icon="camera-outline" kind="secondary" disabled={busy}
              onPress={() => onAdd('camera', null)} style={{ flex: 1 }} />
          ) : null}
        </View>
      ) : null}

      <Field testID="sell.photoDefect" label="Défaut" placeholder="Un défaut ? Décris-le ici (facultatif)"
        value={defectComment} onChangeText={onDefectComment} maxLength={500} multiline />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  cell: { width: '33.333%', paddingHorizontal: 5, marginBottom: 6 },
  tile: { aspectRatio: 3 / 4, borderRadius: radius.lg, overflow: 'hidden' },
  empty: { borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 6 },
  badge: { position: 'absolute', left: 6, bottom: 6, maxWidth: '88%', paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.sm },
  remove: { position: 'absolute', right: 6, top: 6, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  first: { minHeight: 28, justifyContent: 'center', alignItems: 'center' },
});
