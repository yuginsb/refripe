// Prix en baisse : flèche vers le bas, puis l'ancien prix barré.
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
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'center' }}
      accessibilityLabel={`Prix en baisse, avant ${fcfa(listing.oldPrice)}`}>
      <Icon name="arrow-down" size={size} color={c.money} />
      <Text variant={variant} tone="dim" style={{ textDecorationLine: 'line-through' }}>{fcfa(listing.oldPrice, currency)}</Text>
    </View>
  );
}
