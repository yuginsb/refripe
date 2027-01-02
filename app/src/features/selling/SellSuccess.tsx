import { StyleSheet, View } from 'react-native';

import type { Listing } from '@/api/types';
import { fcfa } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Button, Icon, Photo, Screen, Text, WhatsAppButton, useToast } from '@/ui';

import { copyLink, listingShareText, listingUrl, shareOnWhatsApp } from './share';

export function SellSuccess({ listing, onView, onAnother }: { listing: Listing; onView: () => void; onAnother: () => void }) {
  const { c } = useTheme();
  const toast = useToast();
  const pending = listing.moderation?.state === 'pending';
  const whatsapp = () => { shareOnWhatsApp(listingShareText(listing)).catch(() => toast('Partage impossible')); };
  const copy = () => { copyLink(listingUrl(listing)).then(() => toast('Lien copié'), () => toast('Copie impossible')); };
  return (
    <Screen>
      <View style={styles.wrap} testID="sell.success">
        <View style={styles.check}>
          <Icon name="checkmark-circle-outline" size={56} color={c.money} />
        </View>
        <Text variant="largeTitle" center>{pending ? 'Presque en ligne' : 'C’est en ligne !'}</Text>
        {pending ? (
          <Text variant="body" tone="dim" center testID="sell.pending">
            Votre annonce sera visible après une vérification rapide par l’équipe, en général en quelques heures. Vous serez prévenu.
          </Text>
        ) : (
          // Partage juste sous le titre (une annonce en vérification n'est pas encore visible : pas de partage).
          <View style={{ alignSelf: 'stretch', gap: 10 }}>
            <WhatsAppButton testID="sell.whatsapp" onPress={whatsapp} />
            <Button testID="sell.copy" title="Copier le lien" icon="copy-outline" kind="secondary" onPress={copy} />
          </View>
        )}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
          <Photo photo={listing.photos[0]} id={listing.id} style={styles.photo} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline" numberOfLines={2}>{listing.title}</Text>
            <Text variant="footnote" tone="dim">{[listing.sizeLabel, listing.district].filter(Boolean).join(', ')}</Text>
            <Text variant="price">{fcfa(listing.price)}</Text>
          </View>
        </View>
        <View style={{ alignSelf: 'stretch', gap: 10 }}>
          {/* Publier la suite tout de suite : nouveau brouillon à l'étape photos, avec les choix retenus. */}
          <Button testID="sell.another" title="Publier un autre article" icon="add" kind={pending ? 'primary' : 'blue'} onPress={onAnother} />
          <Button testID="sell.view" title="Voir l’annonce" kind="ghost" onPress={onView} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 20, paddingTop: 48 },
  check: { alignItems: 'center', justifyContent: 'center' },
  card: { alignSelf: 'stretch', flexDirection: 'row', gap: 12, padding: 10, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  photo: { width: 64, height: 84, borderRadius: radius.md },
});
