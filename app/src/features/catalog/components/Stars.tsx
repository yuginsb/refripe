import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { Icon } from '@/ui';

export function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  const { c } = useTheme();
  return (
    <View accessibilityLabel={`${rating} sur 5`} style={{ flexDirection: 'row', gap: 1 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} size={size} color={c.star} name={rating >= i ? 'star' : rating >= i - 0.5 ? 'star-half' : 'star-outline'} />
      ))}
    </View>
  );
}

/** "4,8" */
export const ratingText = (r: number) => r.toFixed(1).replace('.', ',');
