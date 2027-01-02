import { StyleSheet, View } from 'react-native';

import type { Listing } from '@/api/types';
import { WEB_URL } from '@/lib/config';
import { fcfa } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Button, Icon, Photo, Screen, Text, useToast } from '@/ui';

import { shareLink } from './share';
import { listingSlug } from '@/lib/ref';

export function SellSuccess({ listing, onView, onAnother }: { listing: Listing; onView: () => void; onAnother: () => void }) {
  const { c } = useTheme();
  const toast = useToast();
  const pending = listing.moderation?.state === 'pending';
  const share = async () => {
    try {
      const r = await shareLink(`${WEB_URL}/annonce/${listingSlug(listing)}`, `${listing.title} à ${fcfa(listing.price)} sur ReFripe`);
      if (r === 'copied') toast('Lien copié');
    } catch { toast('Partage impossible'); }
  };
  return (
    <Screen>
      <View style={styles.wrap} testID="sell.success">
        <View style={styles.check}>
          <Icon name="checkmark-circle-outline" size={56} color={c.money} />
        </View>
        <Text variant="largeTitle" center>{pending ? 'Presque en ligne' : "C'est en ligne !"}</Text>
        {pending ? (
          <Text variant="body" tone="dim" center testID="sell.pending">
            Votre annonce sera visible après une vérification rapide par l’équipe, en général en quelques heures. Vous serez prévenu.
          </Text>
        ) : null}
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
          <Button testID="sell.another" title="Publier un autre article" icon="add" onPress={onAnother} />
          {pending ? null : (
            <Button testID="sell.share" title="Partager" icon="share-outline" kind="secondary" onPress={share} />
          )}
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
