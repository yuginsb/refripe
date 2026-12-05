import { Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { ListingStats, SellerSummary } from '@/api/types';
import { fcfa } from '@/lib/money';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, EmptyState, ErrorState, Icon, Loading, Photo, Screen, Text, type IconName } from '@/ui';

import { PriceEditor } from './PriceEditor';

const dash = (v: string | null) => v ?? '—';
const decimal = (n: number) => String(n).replace('.', ',');

function tiles(s: SellerSummary): { label: string; value: string }[] {
  return [
    { label: 'Annonces actives', value: String(s.activeListings) },
    { label: 'Ventes ce mois', value: String(s.salesThisMonth) },
    { label: 'Revenus nets ce mois', value: fcfa(s.netRevenueThisMonth) },
    { label: 'Délai avant 1re vente', value: dash(s.medianDaysToFirstSale == null ? null : `${decimal(s.medianDaysToFirstSale)} j`) },
    { label: 'Part vendue', value: dash(s.sellThroughRate == null ? null : `${Math.round(s.sellThroughRate * 100)} %`) },
  ];
}

export function StatsScreen() {
  const { c } = useTheme();
  const { data, error, loading, reload, setData } = useLoad(
    () => Promise.all([repo.sellerSummary(), repo.listingStats()]), [],
  );
  const [editing, setEditing] = useState<string | null>(null);

  const body = () => {
    if (loading && !data) return <Loading />;
    if (error && !data) return <ErrorState error={error} onRetry={reload} />;
    if (!data) return null;
    const [summary, stats] = data;
    return (
      <View style={{ gap: space.xl, paddingTop: space.md }}>
        <View style={styles.tiles}>
          {tiles(summary).map((t, i) => (
            <View key={t.label} style={[styles.tileCell, i === 4 && { width: '100%' }]}>
              <View style={[styles.tile, { backgroundColor: c.paperDim }]}>
                <Text variant="title3" style={{ fontVariant: ['tabular-nums'] }}>{t.value}</Text>
                <Text variant="footnote" tone="dim">{t.label}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={{ gap: 10 }}>
          <Text variant="headline">Par annonce</Text>
          {stats.length === 0 ? <EmptyState icon="pricetag-outline" title="Aucune annonce" message="Publie un article pour voir ses chiffres." /> : null}
          {stats.map((s) => (
            <ListingStatCard key={s.listingId} s={s} editing={editing === s.listingId}
              onEdit={() => setEditing(s.listingId)} onCancel={() => setEditing(null)}
              onSaved={(price) => {
                setEditing(null);
                setData([summary, stats.map((x) => (x.listingId === s.listingId ? { ...x, price } : x))]);
                void reload();
              }} />
          ))}
        </View>
      </View>
    );
  };

  return (
    <Screen edges={['bottom']} onRefresh={reload} refreshing={loading && !!data}>
      <Stack.Screen options={{ title: 'Statistiques' }} />
      {body()}
    </Screen>
  );
}

const STATUS: Record<string, string> = { active: 'En vente', reserved: 'Réservée', sold: 'Vendue' };

function ListingStatCard({ s, editing, onEdit, onCancel, onSaved }: {
  s: ListingStats; editing: boolean; onEdit: () => void; onCancel: () => void; onSaved: (price: number) => void;
}) {
  const { c } = useTheme();
  const counters: { icon: IconName; n: number; label: string }[] = [
    { icon: 'eye-outline', n: s.views, label: 'vues' },
    { icon: 'heart-outline', n: s.favorites, label: 'favoris' },
    { icon: 'chatbubble-outline', n: s.conversations, label: 'conversations' },
    { icon: 'pricetag-outline', n: s.offers, label: 'offres' },
  ];
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]} testID={`stats.listing.${s.listingId}`}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Photo photo={s.photo} id={s.listingId} style={styles.photo} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" numberOfLines={1}>{s.title}</Text>
          <Text variant="price">{fcfa(s.price)}</Text>
          <Text variant="footnote" tone="dim">
            {s.status !== 'active' ? `${STATUS[s.status] ?? ''} · ` : ''}{s.daysOnline} j en ligne
          </Text>
          <View style={styles.counters}>
            {counters.map((k) => (
              <View key={k.label} style={styles.counter} accessible accessibilityLabel={`${k.n} ${k.label}`}>
                <Icon name={k.icon} size={14} color={c.textDim} />
                <Text variant="footnote" tone="dim">{k.n}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
      {s.tip ? (
        <View style={[styles.tip, { backgroundColor: c.accentTint }]}>
          <Icon name="bulb-outline" size={16} color={c.accentText} />
          <Text variant="footnote" style={{ flex: 1, color: c.text }}>{s.tip}</Text>
        </View>
      ) : null}
      {s.status === 'active' ? (
        editing ? (
          <PriceEditor listingId={s.listingId} price={s.price} onCancel={onCancel} onSaved={(l) => onSaved(l.price)} testID="stats.price" />
        ) : (
          <Button title="Modifier le prix" kind="secondary" small icon="create-outline" onPress={onEdit} style={{ alignSelf: 'flex-start' }} />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  tileCell: { width: '50%', padding: 5 },
  tile: { borderRadius: radius.lg, padding: 14, gap: 2, minHeight: 76, justifyContent: 'center' },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 10 },
  photo: { width: 64, height: 84, borderRadius: radius.md },
  counters: { flexDirection: 'row', gap: 12, marginTop: 4 },
  counter: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tip: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: radius.md, alignItems: 'flex-start' },
});
