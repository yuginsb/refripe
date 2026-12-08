// Centred empty state with a big round « + » (Favoris, Mes achats, Mes ventes).
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts, space } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export function BigEmpty({ title, message, actionLabel, onAction, icon = 'add', testID }: {
  title: string; message: string; actionLabel: string; onAction: () => void; icon?: IconName; testID?: string;
}) {
  const { c } = useTheme();
  const { height } = useWindowDimensions();
  return (
    <View style={[styles.wrap, { minHeight: Math.max(320, height * 0.6) }]} testID={testID}>
      <Pressable testID={testID ? `${testID}.action` : undefined} accessibilityRole="button" accessibilityLabel={actionLabel} onPress={onAction}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.plus, {
          backgroundColor: c.accent, transform: [{ scale: pressed ? 0.96 : hovered ? 1.04 : 1 }],
        }]}>
        <Icon name={icon} size={48} color={c.onAccent} />
      </Pressable>
      <Text style={{ fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: c.text, textAlign: 'center' }}>{title}</Text>
      <Text variant="callout" tone="dim" center style={{ maxWidth: 320 }}>{message}</Text>
      <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}>
        <Text variant="callout" style={{ color: c.accentText, fontFamily: fonts.medium }}>{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: space.xl },
  plus: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', marginBottom: 8,
    shadowColor: '#EA580C', shadowOpacity: 0.4, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } },
});
