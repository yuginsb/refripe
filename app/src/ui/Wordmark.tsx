import { Platform, Text as RNText, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

import { Hanger } from './Hanger';

/**
 * The ReFripe logo. Apps: « Re » blue, « Fripe » orange.
 * Web: « Re » turquoise, « Fripe » orange, with a coat hanger above « Re ».
 */
export function Wordmark({ size = 22 }: { size?: number }) {
  const { c } = useTheme();
  const text = (
    <RNText accessibilityLabel="ReFripe" style={{ fontFamily: fonts.brand, fontSize: size, letterSpacing: Platform.OS === 'web' ? -0.3 : -0.5, lineHeight: size * 1.1 }}>
      <RNText style={{ color: Platform.OS === 'web' ? c.teal : c.brandBlue }}>Re</RNText>
      <RNText style={{ color: c.brandOrange }}>Fripe</RNText>
    </RNText>
  );
  if (Platform.OS !== 'web') return text;
  return (
    <View style={{ alignItems: 'flex-start' }}>
      <View style={{ marginLeft: size * 0.28, marginBottom: -size * 0.08 }}><Hanger size={size * 0.75} color={c.brandOrange} /></View>
      {text}
    </View>
  );
}
