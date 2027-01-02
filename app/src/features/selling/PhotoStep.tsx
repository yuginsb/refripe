import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { LocalPhoto } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { Icon, Text } from '@/ui';

import { GUIDED_SLOTS, type PhotoSlot } from './draftStore';
import { CAN_USE_CAMERA } from './photos';
import { photoCount } from './rules';

/** En dessous, conseil non bloquant d'ajouter des photos. */
const TIP_PHOTOS = 3;

export function PhotoStep({
  photos, slots, min, max, busy, onAdd, onRemove, onFirst, suggesting = false,
}: {
  photos: LocalPhoto[]; slots: PhotoSlot[]; min: number; max: number; busy: boolean;
  /** Analyse de la première photo en cours (proposition du titre et du type). */
  suggesting?: boolean;
  onAdd: (source: 'library' | 'camera' | 'ask', slot: PhotoSlot | null) => void;
  onRemove: (i: number) => void; onFirst: (i: number) => void;
}) {
  const { c } = useTheme();
  // The defect is described at the next step, not as a photo tile; a defect photo stays possible via « + ».
  const missing = GUIDED_SLOTS.filter((g) => g.slot !== 'defaut' && !slots.includes(g.slot));
  const full = photos.length >= max;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Text variant="title">Vos photos</Text>
        <Text variant="callout" tone="dim">
          {photos.length < min ? `${photoCount(min)} minimum. ` : `${photos.length}/${max} photos. `}Lumière du jour, fond uni
        </Text>
        {photos.length < TIP_PHOTOS ? (
          <Text variant="footnote" tone="dim" testID="sell.photoTip">Astuce : les annonces avec 3 photos ou plus se vendent plus vite.</Text>
        ) : null}
      </View>

      <View style={styles.grid}>
        {photos.map((p, i) => (
          <View key={`${p.uri.slice(-24)}-${i}`} style={styles.cell}>
            <View style={[styles.tile, { backgroundColor: c.paperDim }]}>
              <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
              {i === 0 ? (
                <View style={[styles.badge, { backgroundColor: c.overlay }]}>
                  <Text variant="caption" numberOfLines={1}>Principale</Text>
                </View>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Retirer la photo" onPress={() => onRemove(i)}
                hitSlop={8} style={[styles.remove, { backgroundColor: c.overlay }]}>
                <Icon name="close" size={16} />
              </Pressable>
            </View>
            {i > 0 ? (
              <Pressable accessibilityRole="button" onPress={() => onFirst(i)} style={styles.first} hitSlop={6}>
                <Text variant="footnote" tone="blue">Mettre en premier</Text>
              </Pressable>
            ) : <View style={styles.first} />}
          </View>
        ))}
        {!full && missing.map((g) => (
          <View key={g.slot} style={styles.cell}>
            <Pressable testID={`sell.slot.${g.slot}`} accessibilityRole="button" accessibilityLabel={`Ajouter : ${g.label}`}
              onPress={() => onAdd('ask', g.slot)} disabled={busy}
              style={({ pressed }) => [styles.tile, styles.empty, { borderColor: c.lineStrong, backgroundColor: c.paperDim, opacity: pressed ? 0.7 : 1 }]}>
              <Icon name="camera-outline" size={28} color={c.textDim} />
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
            </Pressable>
            <View style={styles.first} />
          </View>
        ) : null}
      </View>

      {suggesting ? (
        <View style={styles.suggesting} testID="sell.suggesting">
          <ActivityIndicator size="small" color={c.textDim} />
          <Text variant="footnote" tone="dim">Analyse de la photo…</Text>
        </View>
      ) : null}

      {!full ? (
        <View style={{ flexDirection: 'row', gap: 24, justifyContent: 'center' }}>
          {/* Plain text buttons: no box, a bigger icon and label. */}
          <Pressable testID="sell.library" accessibilityRole="button" disabled={busy} onPress={() => onAdd('library', null)}
            style={({ pressed }) => [styles.pick, { opacity: busy ? 0.5 : pressed ? 0.6 : 1 }]}>
            <Icon name="images-outline" size={28} color={c.accentText} />
            <Text variant="headline" style={{ color: c.accentText, fontFamily: fonts.medium, fontSize: 18 }}>Galerie</Text>
          </Pressable>
          {CAN_USE_CAMERA ? (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => onAdd('camera', null)}
              style={({ pressed }) => [styles.pick, { opacity: busy ? 0.5 : pressed ? 0.6 : 1 }]}>
              <Icon name="camera-outline" size={28} color={c.accentText} />
              <Text variant="headline" style={{ color: c.accentText, fontFamily: fonts.medium, fontSize: 18 }}>Appareil photo</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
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
  suggesting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
});
