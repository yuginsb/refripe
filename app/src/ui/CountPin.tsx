import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

import { Text } from './Text';

/** Orange circle with a number (« 3 », « 9+ ») over an icon: unread notifications or messages. */
export const PIN_ORANGE = '#E8692E';

export function CountPin({ count, top = 4, right = 2 }: { count: number; top?: number; right?: number }) {
  const { c } = useTheme();
  if (count <= 0) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden style={[styles.pin, { top, right, backgroundColor: PIN_ORANGE, borderColor: c.paper }]}>
      <Text style={styles.txt}>{count > 9 ? '9+' : String(count)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pin: { position: 'absolute', minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  txt: { color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 10.5, lineHeight: 13 },
});
