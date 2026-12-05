import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/** Filter / choice chip. Selected = blue (v4: blue marks selection, orange marks actions). Disabled when count is 0. */
export function Chip({
  label, selected, onPress, icon, count, disabled, testID,
}: {
  label: string; selected?: boolean; onPress?: () => void; icon?: IconName;
  count?: number; disabled?: boolean; testID?: string;
}) {
  const { c } = useTheme();
  const off = disabled && !selected;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!off }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? c.blueTint : c.card,
          borderColor: selected ? c.brandBlue : c.lineStrong,
          opacity: off ? 0.4 : pressed ? 0.8 : 1,
        },
      ]}>
      {icon ? <Icon name={icon} size={16} color={selected ? c.brandBlue : c.text} /> : null}
      <Text variant="callout" style={{ color: selected ? c.brandBlue : c.text, fontFamily: selected ? 'DMSans_600SemiBold' : 'DMSans_400Regular' }}>
        {label}
      </Text>
      {count !== undefined ? <Text variant="footnote" tone="dim">{count}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
});
