import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Listing } from '@/api/types';
import { confirm } from '@/lib/confirm';
import { fcfa } from '@/lib/money';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, EmptyState, ErrorState, Loading, Photo, Screen, Text, WhatsAppButton, useToast } from '@/ui';

import { PriceEditor } from './PriceEditor';
import { listingShareText, shareOnWhatsApp } from './share';
import { listingSlug } from '@/lib/ref';
import { PriceDrop } from '@/features/catalog/components/PriceDrop';

const STATUS: Record<Listing['status'], string> = { active: 'En vente', reserved: 'Réservée', sold: 'Vendue', removed: 'Retirée' };
const MODERATION: Record<NonNullable<Listing['moderation']>['state'], string> = {
  pending: 'En vérification', hidden: 'Retirée par ReFripe', owner_banned: 'Compte fermé',
};

export function MyListingsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { data, error, loading, reload, setData } = useLoad(() => repo.myListings(), []);
  const [editing, setEditing] = useState<string | null>(null);

  const remove = async (l: Listing) => {
    if (!(await confirm('Supprimer cette annonce ?',
      `« ${l.title} » disparaîtra du site et de votre dressing. Vos ventes passées restent dans votre historique.`, 'Supprimer', true))) return;
    try {
      await repo.deleteListing(l.id);
      setData((data ?? []).filter((x) => x.id !== l.id));
      toast('Annonce supprimée');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Réessayez.');
    }
  };

  let body;
  if (loading && !data) body = <Loading />;
  else if (error && !data) body = <ErrorState error={error} onRetry={reload} />;
  else if (!data?.length) {
    body = <EmptyState icon="shirt-outline" title="Votre dressing est vide" message="Publiez votre premier article."
      action="Vendre un article" onAction={() => router.push('/vendre')} />;
  } else {
    body = (
      <View style={{ gap: 10, paddingTop: space.md }}>
        <Text variant="footnote" tone="dim">{data.length} article{data.length > 1 ? 's' : ''}</Text>
        {data.map((l) => (
          <MyListingRow key={l.id} l={l} editing={editing === l.id}
            onOpen={() => router.push({ pathname: '/annonce/[id]', params: { id: listingSlug(l) } })}
            onEdit={() => setEditing(l.id)} onCancel={() => setEditing(null)}
            onSaved={(n) => { setEditing(null); setData(data.map((x) => (x.id === n.id ? n : x))); }}
            onRemove={() => remove(l)} />
        ))}
      </View>
    );
  }
  return (
    <Screen edges={['bottom']} onRefresh={reload} refreshing={loading && !!data}>
      <Stack.Screen options={{ title: 'Mon dressing' }} />
      {body}
    </Screen>
  );
}

function MyListingRow({ l, editing, onOpen, onEdit, onCancel, onSaved, onRemove }: {
  l: Listing; editing: boolean; onOpen: () => void; onEdit: () => void; onCancel: () => void;
  onSaved: (l: Listing) => void; onRemove: () => void;
}) {
  const { c } = useTheme();
  const toast = useToast();
  const active = l.status === 'active';
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]} testID={`myListings.${l.id}`}>
      <Pressable accessibilityRole="button" onPress={l.moderation ? undefined : onOpen} style={{ flexDirection: 'row', gap: 12 }}>
        <Photo photo={l.photos[0]} id={l.id} style={styles.photo} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" numberOfLines={2}>{l.title}</Text>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'baseline' }}>
            <Text variant="price">{fcfa(l.price)}</Text>
            <PriceDrop listing={l} currency />
          </View>
          <Text variant="footnote" tone="dim">{l.sizeLabel}</Text>
          <View style={[styles.status, { backgroundColor: active ? c.moneyTint : c.paperDim }]}>
            <Text variant="caption" style={{ color: active ? c.money : c.textDim }}>
              {l.moderation ? MODERATION[l.moderation.state] : STATUS[l.status]}
            </Text>
          </View>
          {l.moderation?.state === 'pending' ? (
            <Text variant="footnote" tone="dim">L’équipe la regarde, elle sera visible très vite.</Text>
          ) : l.moderation?.reason ? (
            <Text variant="footnote" tone="dim">{l.moderation.reason}</Text>
          ) : null}
        </View>
      </Pressable>
      {active ? (
        editing ? (
          <PriceEditor listingId={l.id} price={l.price} onCancel={onCancel} onSaved={onSaved} testID="myListings.price" />
        ) : (
          <View style={{ gap: 8 }}>
            <WhatsAppButton small testID="myListings.whatsapp"
              onPress={() => { shareOnWhatsApp(listingShareText(l)).catch(() => toast('Partage impossible')); }} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Modifier le prix" kind="secondary" small icon="create-outline" onPress={onEdit} style={{ flex: 1 }} />
              <Button title="Supprimer" kind="ghost" small icon="trash-outline" onPress={onRemove} style={{ flex: 1 }} testID="myListings.delete" />
            </View>
          </View>
        )
      ) : l.status !== 'reserved' ? (
        <Button title="Supprimer l’annonce" kind="ghost" small icon="trash-outline" onPress={onRemove} testID="myListings.delete" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 10 },
  photo: { width: 72, height: 96, borderRadius: radius.md },
  status: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, marginTop: 2 },
});
