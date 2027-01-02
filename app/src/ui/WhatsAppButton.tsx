// Bouton « Partager sur WhatsApp » : vert WhatsApp, logo, texte foncé (contraste suffisant sur ce vert).
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { radius } from '@/theme/tokens';

import { Icon } from './Icon';
import { Text } from './Text';

const GREEN = '#25D366';
const INK = '#06351A';

export function WhatsAppButton({ title = 'Partager sur WhatsApp', onPress, small, style, testID }: {
  title?: string; onPress: () => void; small?: boolean; style?: ViewStyle; testID?: string;
}) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
      style={({ pressed }) => [styles.base, { minHeight: small ? 36 : 52, paddingHorizontal: small ? 14 : 18, opacity: pressed ? 0.85 : 1 }, style]}>
      <View style={styles.row}>
        <Icon name="logo-whatsapp" size={small ? 16 : 22} color={INK} />
        <Text variant="button" style={{ color: INK }}>{title}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: GREEN, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
