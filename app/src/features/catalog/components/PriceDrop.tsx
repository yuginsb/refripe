// Prix en baisse (comme leboncoin) : pastille verte avec la flèche de tendance vers le bas,
// suivie de l'ancien prix barré.
import { View } from 'react-native';

import type { Listing } from '@/api/types';
import { fcfa } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon, Text } from '@/ui';

export function PriceDrop({ listing, variant = 'footnote', currency = false, size = 13 }: {
  listing: Pick<Listing, 'price' | 'oldPrice'>; variant?: 'footnote' | 'callout'; currency?: boolean; size?: number;
}) {
  const { c } = useTheme();
  if (!listing.oldPrice || listing.oldPrice <= listing.price) return null;
  const pill = size + 7;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'center' }}
      accessibilityLabel={`Prix en baisse, avant ${fcfa(listing.oldPrice)}`}>
      <View style={{ width: pill, height: pill, borderRadius: pill / 2, backgroundColor: c.money, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="trending-down-outline" size={size} color={c.onAccent} />
      </View>
      <Text variant={variant} tone="dim" style={{ textDecorationLine: 'line-through' }}>{fcfa(listing.oldPrice, currency)}</Text>
    </View>
  );
}
