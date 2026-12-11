import { Pressable, StyleSheet } from 'react-native';

import { APPEARANCE_LABEL, type AppearanceMode, useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

const NEXT: Record<AppearanceMode, AppearanceMode> = { system: 'light', light: 'dark', dark: 'system' };
const MODE_ICON: Record<AppearanceMode, IconName> = { system: 'phone-portrait-outline', light: 'sunny-outline', dark: 'moon-outline' };

/** Système → Clair → Sombre; the icon shows the current choice. `compact` hides the label. */
export function AppearanceButton({ compact, testID = 'appearance.toggle' }: { compact?: boolean; testID?: string }) {
  const { c, mode, setMode } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`Apparence : ${APPEARANCE_LABEL[mode]}`}
      onPress={() => setMode(NEXT[mode])}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.btn, compact && styles.compact,
        { backgroundColor: hovered ? c.lineStrong : c.paperDim, opacity: pressed ? 0.7 : 1 },
      ]}>
      <Icon name={MODE_ICON[mode]} size={18} />
      {compact ? null : <Text variant="footnote">{APPEARANCE_LABEL[mode]}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: radius.control },
  compact: { width: 40, height: 40, paddingHorizontal: 0, justifyContent: 'center' },
});
