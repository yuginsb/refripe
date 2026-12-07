import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Listing, UUID } from '@/api/types';
import { fcfa } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { Icon, Photo, Text, useWideWeb } from '@/ui';

/** Reserved for another member, reservation still running. */
export function reservedForOther(l: Listing, me: UUID | null, now = Date.now()): boolean {
  if (!l.reservedFor || l.reservedFor === me) return false;
  return !l.reservedUntil || new Date(l.reservedUntil).getTime() > now;
}

/** "M", "42", "4 ans", "Unique" — short size for cards. */
export const shortSize = (l: Listing) => l.sizeValue || 'Unique';

/** Small status pill. `onPhoto`: solid background so it stays readable over any picture. */
export function Badge({ label, tone, onPhoto }: { label: string; tone: 'money' | 'dim' | 'accent' | 'danger'; onPhoto?: boolean }) {
  const { c } = useTheme();
  const bg = onPhoto ? c.overlay : { money: c.moneyTint, dim: c.paperDim, accent: c.accentTint, danger: c.dangerTint }[tone];
  const fg = { money: c.money, dim: onPhoto ? c.text : c.textDim, accent: c.accentText, danger: c.danger }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text variant="caption" style={{ color: fg }}>{label}</Text>
    </View>
  );
}

export function HeartButton({ on, onPress, overlay = true, testID }: { on: boolean; onPress: () => void; overlay?: boolean; testID?: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={on ? 'Retirer des favoris' : 'Ajouter aux favoris'}
      accessibilityState={{ selected: on }}
      style={styles.heartTarget}>
      <View style={[styles.heart, overlay && { backgroundColor: c.overlay }]}>
        <Icon name={on ? 'heart' : 'heart-outline'} size={18} color={on ? c.accent : c.text} />
      </View>
    </Pressable>
  );
}

export function ListingCard({
  listing, favorite, onToggleFavorite, onPress, me,
}: {
  listing: Listing; favorite: boolean; onToggleFavorite: () => void; onPress: () => void; me: UUID | null;
}) {
  const { c } = useTheme();
  const reserved = reservedForOther(listing, me);
  if (Platform.OS === 'web') return <WebTile listing={listing} favorite={favorite} onToggleFavorite={onToggleFavorite} onPress={onPress} reserved={reserved} />;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${listing.title}, ${fcfa(listing.price)}`}
      style={({ pressed }) => [{ gap: 6, opacity: pressed ? 0.85 : 1 }]}>
      <View>
        <Photo photo={listing.photos[0]} id={listing.id} alt={listing.title} style={[styles.photo, { borderRadius: radius.lg }]} />
        <View style={styles.badges} pointerEvents="none">
          {reserved ? <Badge label="Réservé" tone="dim" onPhoto /> : listing.oldPrice ? <Badge label="Prix en baisse" tone="money" onPhoto /> : null}
        </View>
        <View style={styles.heartPos}>
          <HeartButton on={favorite} onPress={onToggleFavorite} />
        </View>
      </View>
      <View style={{ gap: 1, paddingHorizontal: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <Text variant="price">{fcfa(listing.price)}</Text>
          {listing.oldPrice ? <Text variant="footnote" tone="dim" style={{ textDecorationLine: 'line-through' }}>{fcfa(listing.oldPrice, false)}</Text> : null}
        </View>
        <Text variant="footnote" tone="dim" numberOfLines={1}>{shortSize(listing)}, {listing.district}</Text>
        <Text variant="subheadline" numberOfLines={1} style={{ color: c.text }}>{listing.title}</Text>
      </View>
    </Pressable>
  );
}

/** Web: photo on top, price in a dark footer, « Prix en baisse » in turquoise (web mock-up). */
function WebTile({ listing, favorite, onToggleFavorite, onPress, reserved }: {
  listing: Listing; favorite: boolean; onToggleFavorite: () => void; onPress: () => void; reserved: boolean;
}) {
  const { c } = useTheme();
  const wide = useWideWeb();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${listing.title}, ${fcfa(listing.price)}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.tile, {
        backgroundColor: c.card, borderColor: hovered ? c.lineStrong : c.line, opacity: pressed ? 0.9 : 1,
        transform: [{ translateY: hovered ? -2 : 0 }],
      }]}>
      <View>
        <Photo photo={listing.photos[0]} id={listing.id} alt={listing.title} style={styles.tilePhoto} />
        {reserved ? <View style={styles.badges} pointerEvents="none"><Badge label="Réservé" tone="dim" onPhoto /></View> : null}
        {!reserved && listing.oldPrice ? (
          <View pointerEvents="none" style={[styles.drop, { backgroundColor: c.teal }]}>
            <Text variant="footnote" style={{ color: c.onTeal, fontFamily: fonts.semibold }}>Prix en baisse</Text>
          </View>
        ) : null}
        <View style={styles.heartPos}>
          <HeartButton on={favorite} onPress={onToggleFavorite} />
        </View>
      </View>
      <View style={styles.foot}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: c.text, fontVariant: ['tabular-nums'] }}>{fcfa(listing.price)}</Text>
          {listing.oldPrice ? <Text variant="footnote" tone="dim" style={{ textDecorationLine: 'line-through' }}>{fcfa(listing.oldPrice, false)}</Text> : null}
          {wide ? <Text variant="footnote" tone="dim" numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>{shortSize(listing)}, {listing.district}</Text> : null}
        </View>
        {wide ? null : <Text variant="footnote" tone="dim" numberOfLines={1}>{shortSize(listing)}, {listing.district}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  tilePhoto: { width: '100%', aspectRatio: 6 / 5 },
  drop: { position: 'absolute', left: 10, bottom: 10, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill },
  foot: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
  photo: { width: '100%', aspectRatio: 4 / 5 },
  badges: { position: 'absolute', left: 8, top: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  heartPos: { position: 'absolute', right: 2, top: 2 },
  heartTarget: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heart: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
