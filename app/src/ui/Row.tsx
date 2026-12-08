import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/** Grouped list: a title and rows separated by thin lines, no box around (v4.6: fewer cards). */
export function Group({ children, title }: { children: ReactNode; title?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      {title ? <Text variant="headline">{title}</Text> : null}
      <View style={[styles.group, { borderTopColor: c.line, borderBottomColor: c.line }]}>{children}</View>
    </View>
  );
}

/** A tappable row inside a Group: icon, title, optional subtitle and trailing value, chevron. */
export function Row({
  title, subtitle, value, icon, onPress, danger, trailing, last, testID,
}: {
  title: string; subtitle?: string; value?: string; icon?: IconName; onPress?: () => void;
  danger?: boolean; trailing?: ReactNode; last?: boolean; testID?: string;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }, pressed && { opacity: 0.7 }]}>
      {icon ? <Icon name={icon} size={20} color={danger ? c.danger : c.text} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="body" tone={danger ? 'danger' : 'default'}>{title}</Text>
        {subtitle ? <Text variant="footnote" tone="dim">{subtitle}</Text> : null}
      </View>
      {value ? <Text variant="callout" tone="dim">{value}</Text> : null}
      {trailing}
      {onPress && !trailing ? <Icon name="chevron-forward" size={18} color={c.textDim} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { minHeight: 52, paddingHorizontal: 2, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
