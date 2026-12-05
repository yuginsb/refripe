import { Text as RNText } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

/** The ReFripe logo: « Re » in brand blue, « Fripe » in brand orange. */
export function Wordmark({ size = 22 }: { size?: number }) {
  const { c } = useTheme();
  return (
    <RNText accessibilityLabel="ReFripe" style={{ fontFamily: fonts.brand, fontSize: size, letterSpacing: -0.5 }}>
      <RNText style={{ color: c.brandBlue }}>Re</RNText>
      <RNText style={{ color: c.brandOrange }}>Fripe</RNText>
    </RNText>
  );
}
