// OWNER: ACHAT — Favoris tab: saved listings with quick filters; empty state with a big « + »
// that leads back to the catalogue.
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Listing } from '@/api/types';
import { ListingGrid } from '@/features/catalog/components/ListingGrid';
import { refreshFavoriteIds } from '@/features/catalog/favorites';
import { withAccount } from '@/features/guest/GuestGate';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, space } from '@/theme/tokens';
import { BackButton, BigEmpty, Chip, ErrorState, Icon, Loading, Screen, Text, useWebLayout } from '@/ui';

export default withAccount('favoris', Favoris);

type Tab = 'all' | 'available' | 'drop' | 'gone';
const available = (l: Listing) => l.status === 'active';
const TABS: { key: Tab; label: string; test: (l: Listing) => boolean }[] = [
  { key: 'all', label: 'Tous', test: () => true },
  { key: 'available', label: 'Disponibles', test: available },
  { key: 'drop', label: 'Prix en baisse', test: (l) => available(l) && !!l.oldPrice && l.oldPrice > l.price },
  { key: 'gone', label: 'Vendus ou réservés', test: (l) => !available(l) },
];

function Favoris() {
  const { c } = useTheme();
  const router = useRouter();
  const { wide, gutter } = useWebLayout();
  const { data, error, loading, reload } = useLoad(() => repo.favorites(), []);
  const [tab, setTab] = useState<Tab>('all');
  const first = useRef(true);
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return; }
    void reload(); void refreshFavoriteIds();
  }, [reload]));

  // Hearts toggled off here stay until the next refresh, so an accidental tap can be undone.
  const all = useMemo(() => data ?? [], [data]);
  const shown = useMemo(() => all.filter(TABS.find((t) => t.key === tab)!.test), [all, tab]);
  const browse = () => router.navigate('/');
  const pad = wide ? gutter : space.gutter;

  const header = (
    <View style={{ gap: space.md, paddingBottom: space.md }}>
      <View style={styles.titleRow}>
        {/* Full-width page: the back arrow sits next to the title (other tabs get it in the layout). */}
        {wide ? <View style={{ alignSelf: 'flex-start', paddingTop: 0 }}><BackButton testID="favorites.back" /></View> : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: wide ? 30 : 26, lineHeight: wide ? 38 : 32, color: c.text }}>Favoris</Text>
          <Text variant="callout" tone="dim">
            {all.length ? `${all.length} pièce${all.length > 1 ? 's' : ''} gardée${all.length > 1 ? 's' : ''}` : 'Les pièces que vous gardez de côté'}
          </Text>
        </View>
        {all.length ? (
          <Pressable testID="favorites.browse" accessibilityRole="button" onPress={browse} style={[styles.more, { borderColor: c.lineStrong }]}>
            <Icon name="add" size={18} />
            <Text variant="callout" style={{ fontFamily: fonts.medium }}>Trouver d’autres articles</Text>
          </Pressable>
        ) : null}
      </View>
      {all.length ? (
        <View style={styles.tabs}>
          {TABS.map((t) => {
            const n = all.filter(t.test).length;
            if (t.key !== 'all' && n === 0) return null;
            return <Chip key={t.key} testID={`favorites.tab.${t.key}`} label={`${t.label} (${n})`} selected={tab === t.key} onPress={() => setTab(t.key)} />;
          })}
        </View>
      ) : null}
    </View>
  );

  const empty = (
    <BigEmpty testID="favorites.empty" title={tab === 'all' ? 'Aucun favori pour l’instant' : 'Rien dans cette catégorie'}
      message="Touchez le cœur sur un article pour le retrouver ici. Appuyez sur le « + » pour voir les articles disponibles."
      actionLabel="Voir les articles" onAction={browse} />
  );

  return (
    <Screen wide scroll={false} padded={false}>
      <View style={{ paddingHorizontal: pad, paddingTop: space.lg }}>{header}</View>
      {loading && !data ? <Loading /> : error && !data ? <ErrorState error={error} onRetry={reload} /> : shown.length === 0 ? empty : (
        <ListingGrid
          testID="favorites.grid"
          listings={shown}
          refreshing={loading && !!data}
          onRefresh={reload}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42, paddingHorizontal: 16, borderRadius: 21, borderWidth: 1 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
