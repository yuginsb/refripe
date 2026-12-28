// Top of the catalogue for visitors without an account (web): what ReFripe is, in three promises,
// and the two ways in. Members never see it.
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAskSignIn } from '@/auth/guest';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Icon, type IconName, Text, useWideWeb } from '@/ui';

const POINTS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'lock-closed-outline', title: 'Paiement protégé', text: 'Le vendeur est payé après votre réception.' },
  { icon: 'storefront-outline', title: 'Près de chez vous', text: 'En main propre ou livré à domicile.' },
  { icon: 'shirt-outline', title: 'Entre particuliers', text: 'Des pièces vendues par des particuliers près de chez vous.' },
];

export function GuestWelcome() {
  const { c } = useTheme();
  const wide = useWideWeb();
  const router = useRouter();
  const ask = useAskSignIn();
  return (
    <View testID="guest.welcome" style={[styles.band, { backgroundColor: c.paperDim }, wide && styles.bandWide]}>
      <View style={[styles.lead, wide && { flex: 1.1 }]}>
        <Text variant="largeTitle">La fripe de votre quartier, sans risque.</Text>
        <Text variant="body" tone="dim">Achetez et vendez des vêtements de seconde main entre particuliers. Regardez librement, créez un compte quand une pièce vous plaît.</Text>
        <View style={styles.ctas}>
          <Button testID="guest.sell" title="Vendre un article" icon="add" onPress={() => ask('signup', '/vendre')} />
          <Button testID="guest.how" title="Comment ça marche" kind="secondary" onPress={() => router.push('/comment-ca-marche')} />
        </View>
      </View>
      <View style={[styles.points, wide && { flex: 1 }]}>
        {POINTS.map((p) => (
          <View key={p.title} style={styles.point}>
            <View style={[styles.pi, { backgroundColor: c.card }]}><Icon name={p.icon} size={20} color={c.accentText} /></View>
            <View style={{ flex: 1 }}>
              <Text variant="headline">{p.title}</Text>
              <Text variant="callout" tone="dim">{p.text}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { borderRadius: radius.xl, padding: space.xl, gap: space.xl, marginTop: space.md, marginHorizontal: 6 },
  bandWide: { flexDirection: 'row', alignItems: 'center', padding: 32, gap: 40 },
  lead: { gap: space.md },
  ctas: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: space.sm },
  points: { gap: space.lg },
  point: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  pi: { width: 40, height: 40, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
});
