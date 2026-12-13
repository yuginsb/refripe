import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Listing, UUID } from '@/api/types';
import { fcfa } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { Icon, Photo, Text } from '@/ui';

/** Reserved for another member, reservation still running. */
export function reservedForOther(l: Listing, me: UUID | null, now = Date.now()): boolean {
  if (!l.reservedFor || l.reservedFor === me) return false;
  return !l.reservedUntil || new Date(l.reservedUntil).getTime() > now;
}

/** "M", "42", "4 ans"; nothing for items without a size (bags, accessories…). */
export const shortSize = (l: Listing) => l.sizeValue || '';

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
        <Icon name={on ? 'heart' : 'heart-outline'} size={18} color={on ? c.danger : c.text} />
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
  const own = !!me && listing.sellerId === me;
  if (Platform.OS === 'web') return <WebTile listing={listing} favorite={favorite} onToggleFavorite={onToggleFavorite} onPress={onPress} reserved={reserved} own={own} />;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${listing.title}, ${fcfa(listing.price)}`}
      style={({ pressed }) => [{ gap: 6, opacity: pressed ? 0.85 : 1 }]}>
      <View>
        <Photo photo={listing.photos[0]} id={listing.id} alt={listing.title} style={[styles.photo, { borderRadius: radius.lg }]} />
        <View style={styles.badges} pointerEvents="none">
          {listing.status === 'reserved' ? <Badge label="Réservé" tone="dim" onPhoto /> : listing.status !== 'active' ? <Badge label="Vendu" tone="danger" onPhoto /> : own ? <Badge label="Ton article" tone="dim" onPhoto /> : reserved ? <Badge label="Réservé" tone="dim" onPhoto /> : listing.oldPrice ? <Badge label="Prix en baisse" tone="money" onPhoto /> : null}
        </View>
        {own ? null : (
          <View style={styles.heartPos}>
            <HeartButton on={favorite} onPress={onToggleFavorite} />
          </View>
        )}
      </View>
      <View style={{ gap: 1, paddingHorizontal: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <Text variant="price">{fcfa(listing.price)}</Text>
          {listing.oldPrice ? <Text variant="footnote" tone="dim" style={{ textDecorationLine: 'line-through' }}>{fcfa(listing.oldPrice, false)}</Text> : null}
        </View>
        <Text variant="footnote" tone="dim" numberOfLines={1}>{[shortSize(listing), listing.district].filter(Boolean).join(', ')}</Text>
        <Text variant="subheadline" numberOfLines={1} style={{ color: c.text }}>{listing.title}</Text>
      </View>
    </Pressable>
  );
}

/** « Vendu », « -17 % », « Nouveau » (less than a week old) or « Réservé » for the web card's corner. */
function cornerBadge(l: Listing, reserved: boolean, own = false): { label: string; tone: 'deal' | 'new' | 'dim' } | null {
  if (l.status === 'reserved') return { label: 'Réservé', tone: 'dim' };
  if (l.status !== 'active') return { label: 'Vendu', tone: 'dim' };
  if (own) return { label: 'Ton article', tone: 'new' };
  if (reserved) return { label: 'Réservé', tone: 'dim' };
  if (l.oldPrice && l.oldPrice > l.price) return { label: `-${Math.round((1 - l.price / l.oldPrice) * 100)} %`, tone: 'deal' };
  if (Date.now() - new Date(l.createdAt).getTime() < 7 * 86400000) return { label: 'Nouveau', tone: 'new' };
  return null;
}

/**
 * Web marketplace card: rounded card, photo inset, badge top-left, heart top-right, title, price
 * (and the old one), size and commune, round « bag » button that opens the listing.
 */
function WebTile({ listing, favorite, onToggleFavorite, onPress, reserved, own }: {
  listing: Listing; favorite: boolean; onToggleFavorite: () => void; onPress: () => void; reserved: boolean; own: boolean;
}) {
  const { c, dark } = useTheme();
  const badge = cornerBadge(listing, reserved, own);
  // Light orange badges (« Nouveau », « -17 % », « Ton article »); « Réservé » / « Vendu » stay neutral.
  const orange = dark ? { bg: '#4A2B1B', fg: '#FFB68E' } : { bg: '#FDE6D4', fg: '#A8441A' };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${listing.title}, ${fcfa(listing.price)}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.tile, {
        backgroundColor: c.card, borderColor: hovered ? c.lineStrong : c.line, opacity: pressed ? 0.92 : 1,
        transform: [{ translateY: hovered ? -2 : 0 }],
      }]}>
      <View>
        <Photo photo={listing.photos[0]} id={listing.id} alt={listing.title} style={styles.tilePhoto} />
        {badge ? (
          <View pointerEvents="none" style={[styles.corner, {
            backgroundColor: badge.tone === 'dim' ? c.overlay : orange.bg,
          }]}>
            <Text variant="caption" style={{ color: badge.tone === 'dim' ? c.text : orange.fg, fontFamily: fonts.medium }}>{badge.label}</Text>
          </View>
        ) : null}
        {own ? null : (
        <Pressable testID={`card.heart.${listing.id}`} onPress={onToggleFavorite} hitSlop={6} accessibilityRole="button"
          accessibilityLabel={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} accessibilityState={{ selected: favorite }}
          style={[styles.tileHeart, { backgroundColor: c.overlay }]}>
          <Icon name={favorite ? 'heart' : 'heart-outline'} size={18} color={favorite ? c.danger : c.text} />
        </Pressable>
        )}
      </View>
      <View style={styles.foot}>
        {/* The article first: title above, a discreet price under it. */}
        <Text numberOfLines={1} style={{ color: c.text, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 }}>{listing.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 3 }}>
          <Text style={{ fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: c.text, fontVariant: ['tabular-nums'] }}>{fcfa(listing.price)}</Text>
          {listing.oldPrice ? <Text variant="footnote" tone="dim" style={{ textDecorationLine: 'line-through' }}>{fcfa(listing.oldPrice, false)}</Text> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, paddingRight: 44 }}>
          <Icon name="location-outline" size={13} color={c.textDim} />
          <Text variant="footnote" tone="dim" numberOfLines={1} style={{ flex: 1 }}>{[shortSize(listing), listing.district].filter(Boolean).join(', ')}</Text>
        </View>
        <View style={[styles.go, { backgroundColor: c.accent }]} pointerEvents="none">
          <Icon name="bag-handle-outline" size={18} color={c.onAccent} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 16, borderWidth: 1, padding: 10 },
  tilePhoto: { width: '100%', aspectRatio: 1, borderRadius: 12 },
  corner: { position: 'absolute', left: 8, top: 8, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7 },
  tileHeart: { position: 'absolute', right: 8, top: 8, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  foot: { paddingHorizontal: 4, paddingTop: 10, paddingBottom: 2 },
  go: { position: 'absolute', right: 2, bottom: 0, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', aspectRatio: 4 / 5 },
  badges: { position: 'absolute', left: 8, top: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  heartPos: { position: 'absolute', right: 2, top: 2 },
  heartTarget: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heart: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
