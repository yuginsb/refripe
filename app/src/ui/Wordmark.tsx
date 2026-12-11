import { Platform, Text as RNText } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

/**
 * The ReFripe logo. Apps: « Re » blue, « Fripe » orange.
 * Web: theme colours (« Re » sauge, « Fripe » vert foncé, crème la nuit).
 */
export function Wordmark({ size = 22 }: { size?: number }) {
  const { c } = useTheme();
  const text = (
    <RNText accessibilityLabel="ReFripe" style={{ fontFamily: fonts.brand, fontSize: size, letterSpacing: Platform.OS === 'web' ? 0 : -0.5, lineHeight: size * 1.1 }}>
      <RNText style={{ color: c.logoRe }}>Re</RNText>
      <RNText style={{ color: c.brandOrange }}>Fripe</RNText>
    </RNText>
  );
  return text;
}
