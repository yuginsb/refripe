import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Kind = 'primary' | 'secondary' | 'ghost' | 'blue' | 'danger';

export interface ButtonProps {
  title: string;
  onPress?: () => void;
  kind?: Kind;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: ViewStyle;
  testID?: string;
}

/** Primary = orange fill; secondary = orange tint; blue = brand blue fill; ghost = text only. Min height 44. */
export function Button({ title, onPress, kind = 'primary', icon, disabled, loading, small, style, testID }: ButtonProps) {
  const { c } = useTheme();
  const bg = { primary: c.accent, secondary: c.accentTint, blue: c.brandBlue, ghost: 'transparent', danger: c.dangerTint }[kind];
  const fg = { primary: c.onAccent, secondary: c.accentText, blue: c.onBlue, ghost: c.accentText, danger: c.danger }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg, minHeight: small ? 36 : 48, paddingHorizontal: small ? 14 : 18, opacity: off ? 0.45 : pressed ? 0.85 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
          <Text variant="button" style={{ color: fg }}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
