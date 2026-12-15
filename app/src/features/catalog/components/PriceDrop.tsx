// Ancien prix barré, à côté du prix (page de l'annonce, Mes annonces, carte de l'app).
// Sur les cartes du site, la baisse est une pastille sur la photo (ListingCard, dropPercent).
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Listing } from '@/api/types';
import { fcfa } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Icon, Text } from '@/ui';

export function PriceDrop({ listing, variant = 'footnote', currency = false }: {
  listing: Pick<Listing, 'price' | 'oldPrice'>; variant?: 'footnote' | 'callout'; currency?: boolean;
}) {
  if (!listing.oldPrice || listing.oldPrice <= listing.price) return null;
  return <Text variant={variant} tone="dim" style={{ textDecorationLine: 'line-through' }}>{fcfa(listing.oldPrice, currency)}</Text>;
}

/** Baisse en pourcentage, ou null (article plus en vente ou pas de baisse). */
export function dropPercent(l: Pick<Listing, 'price' | 'oldPrice' | 'status'>): number | null {
  if (!l.oldPrice || l.oldPrice <= l.price || (l.status !== 'active' && l.status !== 'reserved')) return null;
  return Math.max(1, Math.round((1 - l.price / l.oldPrice) * 100));
}

/** Pastille verte « ↘ -17 % » (photo des cartes, page de l'annonce). */
export function DropPill({ listing, style }: { listing: Pick<Listing, 'price' | 'oldPrice' | 'status'>; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const drop = dropPercent(listing);
  if (!drop) return null;
  return (
    <View pointerEvents="none" style={[pill.box, { backgroundColor: c.money }, style]}
      accessibilityLabel={`Prix en baisse de ${drop} %, avant ${fcfa(listing.oldPrice ?? 0)}`}>
      <Icon name="trending-down-outline" size={14} color={c.onAccent} />
      <Text variant="caption" style={{ color: c.onAccent, fontFamily: fonts.semibold }}>-{drop} %</Text>
    </View>
  );
}

const pill = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, alignSelf: 'center' },
});
