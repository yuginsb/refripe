// OWNER: ACHAT — Accueil: search, gender tabs, filters, "Pour toi" grid.
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import { useSession } from '@/auth/AuthProvider';
import { ListingGrid } from '@/features/catalog/components/ListingGrid';
import { GenderTabs, QuickFilters, SearchBox } from '@/features/catalog/components/FilterBar';
import { ZeroResults } from '@/features/catalog/components/ZeroResults';
import { activeFilterCount, filterStore, useFilters } from '@/features/catalog/filters';
import { useFeed } from '@/features/catalog/useFeed';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Chip, ErrorState, Icon, Loading, Screen, Text, Wordmark, useWideWeb } from '@/ui';

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export default function Accueil() {
  const router = useRouter();
  const { c } = useTheme();
  const wide = useWideWeb();
  const { profile } = useSession();
  const filters = useFilters();
  const feed = useFeed(filters);

  // Search text: typed locally, pushed to the shared filters after a short pause.
  const [text, setText] = useState(filters.query);
  useEffect(() => { setText((t) => (t.trim() === filters.query.trim() ? t : filters.query)); }, [filters.query]);
  useEffect(() => {
    if (text === filters.query) return;
    const t = setTimeout(() => filterStore.patch({ query: text }), 300);
    return () => clearTimeout(t);
  }, [text, filters.query]);

  const [mySizes, setMySizes] = useState<string[]>([]);
  useEffect(() => {
    repo.loadPreferences()
      .then((p) => setMySizes([...new Set(Object.values(p.sizes).filter((s): s is string => !!s))]))
      .catch(() => setMySizes([]));
  }, []);

  const [unread, setUnread] = useState(false);
  useFocusEffect(useCallback(() => {
    let alive = true;
    Promise.resolve().then(() => repo.notifications())
      .then((n) => { if (alive) setUnread(n.some((x) => !x.read)); })
      .catch(() => { if (alive) setUnread(false); });
    return () => { alive = false; };
  }, []));

  const sizeOn = mySizes.length > 0 && sameSet(filters.sizes, mySizes);
  const budgetOn = filters.priceMax === 5000;
  const myDistrict = profile?.district ?? '';
  const nearOn = !!myDistrict && filters.districts.length === 1 && filters.districts[0] === myDistrict;

  const clearAll = () => { setText(''); filterStore.clear(true); };
  const count = feed.total ?? feed.items.length;

  const header = useMemo(() => (
    <View style={styles.sectionHead}>
      <Text variant="title3">Pour toi</Text>
      {feed.total != null && feed.total > 0 ? (
        <Text variant="footnote" tone="dim">{count} article{count > 1 ? 's' : ''}</Text>
      ) : null}
    </View>
  ), [feed.total, count]);

  return (
    <Screen wide scroll={false} padded={false}>
      <View style={[styles.top, { borderBottomColor: c.line }, wide && { maxWidth: 1080 }]}>
        <View style={styles.bar}>
          {wide ? <View /> : <Wordmark size={22} />}
          <Pressable
            testID="home.notifications"
            onPress={() => router.push('/notifications')}
            accessibilityRole="button"
            accessibilityLabel={unread ? 'Notifications, nouvelles' : 'Notifications'}
            style={styles.bell}>
            <Icon name="notifications-outline" size={24} />
            {unread ? <View style={[styles.dot, { backgroundColor: c.brandOrange, borderColor: c.paper }]} /> : null}
          </Pressable>
        </View>
        <SearchBox value={text} onChange={setText} />
        <GenderTabs value={filters.gender} onChange={(g) => filterStore.patch({ gender: g })} />
        <QuickFilters count={activeFilterCount(filters)} onOpen={() => router.push('/filtres')}>
          {mySizes.length ? (
            <Chip testID="home.quick.size" label="Ma taille" selected={sizeOn}
              onPress={() => filterStore.patch({ sizes: sizeOn ? [] : mySizes })} />
          ) : null}
          <Chip testID="home.quick.budget" label="− 5 000" selected={budgetOn}
            onPress={() => filterStore.patch({ priceMax: budgetOn ? null : 5000 })} />
          {myDistrict ? (
            <Chip testID="home.quick.near" label="Près de moi" icon="location-outline" selected={nearOn}
              onPress={() => filterStore.patch({ districts: nearOn ? [] : [myDistrict] })} />
          ) : null}
        </QuickFilters>
      </View>
      {feed.loading && !feed.items.length ? (
        <Loading />
      ) : feed.error && !feed.items.length ? (
        <ErrorState error={feed.error} onRetry={feed.reload} />
      ) : (
        <ListingGrid
          testID="home.grid"
          listings={feed.items}
          header={feed.items.length ? header : null}
          empty={<ZeroResults filters={filters} onClearAll={clearAll} />}
          refreshing={feed.refreshing}
          onRefresh={feed.refresh}
          onEndReached={feed.loadMore}
          loadingMore={feed.loadingMore}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: space.gutter, gap: 10, paddingBottom: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  dot: { position: 'absolute', top: 10, right: 11, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 6, paddingTop: 14, paddingBottom: 12 },
});
