// OWNER: ACHAT — Accueil: search, gender tabs, filters, "Pour toi" grid.
import { useFocusEffect, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import type { Listing } from '@/api/types';
import { FiltersPopup } from '@/features/catalog/components/FiltersPopup';
import { WebCategoryBar } from '@/features/catalog/components/WebCategoryBar';
import { Rail } from '@/features/home/Rail';
import { WebHero, type HeroAction } from '@/features/home/WebHero';
import { ListingGrid } from '@/features/catalog/components/ListingGrid';
import { GenderTabs, QuickFilters, SearchBox } from '@/features/catalog/components/FilterBar';
import { ZeroResults } from '@/features/catalog/components/ZeroResults';
import { activeFilterCount, filterStore, useFilters } from '@/features/catalog/filters';
import { useFeed } from '@/features/catalog/useFeed';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, Chip, ErrorState, Icon, Loading, Screen, Text, Wordmark, useWebLayout, useWideWeb } from '@/ui';

const WEB = Platform.OS === 'web';

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export default function Accueil() {
  const router = useRouter();
  const { c } = useTheme();
  const wide = useWideWeb();
  const { gutter } = useWebLayout();
  const { profile, status } = useSession();
  const signedIn = status === 'ready';
  const askSignIn = useAskSignIn();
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
    if (!signedIn) { setMySizes([]); return; }
    repo.loadPreferences()
      .then((p) => setMySizes([...new Set(Object.values(p.sizes).filter((s): s is string => !!s))]))
      .catch(() => setMySizes([]));
  }, [signedIn]);

  const [unread, setUnread] = useState(false);
  useFocusEffect(useCallback(() => {
    let alive = true;
    if (!signedIn) { setUnread(false); return () => { alive = false; }; }
    Promise.resolve().then(() => repo.notifications())
      .then((n) => { if (alive) setUnread(n.some((x) => !x.read)); })
      .catch(() => { if (alive) setUnread(false); });
    return () => { alive = false; };
  }, [signedIn]));

  const sizeOn = mySizes.length > 0 && sameSet(filters.sizes, mySizes);
  const budgetOn = filters.priceMax === 2000 && filters.priceMin == null;
  const myDistrict = profile?.district ?? '';
  const nearOn = !!myDistrict && filters.districts.length === 1 && filters.districts[0] === myDistrict;

  const clearAll = () => { setText(''); filterStore.clear(true); };
  const listRef = useRef<FlatList<Listing>>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const toGrid = () => setTimeout(() => listRef.current?.scrollToIndex({ index: 0, viewOffset: 24, animated: true }), 50);
  const onHero = (a: HeroAction) => {
    if (a === 'sell') { if (signedIn) router.push('/vendre'); else askSignIn('signup', '/vendre'); return; }
    if (a === 'how') { router.push('/comment-ca-marche'); return; }
    if (a === 'new') filterStore.patch({ sort: 'recent' });
    toGrid();
  };
  const browsing = !filters.query && activeFilterCount(filters) === 0;

  const count = feed.total ?? feed.items.length;
  const quick = (
    <>
      {mySizes.length ? (
        <Chip testID="home.quick.size" label="Ma taille" selected={sizeOn}
          onPress={() => filterStore.patch({ sizes: sizeOn ? [] : mySizes })} />
      ) : null}
      <Chip testID="home.quick.budget" label="Moins de 2 000 F" selected={budgetOn}
        onPress={() => filterStore.patch({ priceMax: budgetOn ? null : 2000, priceMin: null })} />
      {myDistrict ? (
        <Chip testID="home.quick.near" label="Près de moi" icon="location-outline" selected={nearOn}
          onPress={() => filterStore.patch({ districts: nearOn ? [] : [myDistrict] })} />
      ) : null}
    </>
  );

  const header = useMemo(() => (
    <View>
      {WEB && browsing ? <View style={{ paddingHorizontal: wide ? 10 : 6 }}><WebHero onAction={onHero} /></View> : null}
      {wide && browsing ? (
        <View style={{ paddingHorizontal: 10 }}>
          <Rail testID="home.coups" title="Nos coups de cœur" icon="heart" sort="popular" action="Voir tous"
            onAction={() => { filterStore.patch({ sort: 'popular' }); toGrid(); }} />
          <Rail testID="home.new" title="Nouveautés" sort="recent" action="Voir toutes les nouveautés"
            onAction={() => { filterStore.patch({ sort: 'recent' }); toGrid(); }} />
        </View>
      ) : null}
      <View style={[styles.sectionHead, wide && { paddingTop: 32, paddingHorizontal: 10 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, flexShrink: 1 }}>
          <Text variant={wide ? 'title' : 'title3'}>{filters.query ? 'Résultats' : wide ? 'Toutes les annonces' : signedIn ? 'Pour toi' : 'Les dernières pièces'}</Text>
          {feed.total != null && feed.total > 0 ? (
            <Text variant="footnote" tone="dim">{count} article{count > 1 ? 's' : ''}</Text>
          ) : null}
        </View>
      </View>
    </View>
  ), [feed.total, count, signedIn, filters.query, wide, browsing]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Screen wide scroll={false} padded={false}>
      <Head>
        <title>ReFripe, la fripe d&apos;Abidjan et de Dakar</title>
        <meta name="description" content="Vêtements de seconde main entre particuliers à Abidjan et Dakar. Paiement Wave ou Orange Money protégé jusqu'à la réception." />
      </Head>
      {wide ? (
        <View style={{ paddingHorizontal: gutter }}>
          <WebCategoryBar gender={filters.gender} onGender={(g) => filterStore.patch({ gender: g })}
            filterCount={activeFilterCount(filters)} onFilters={() => setFiltersOpen(true)}
            sort={filters.sort} onSort={(v) => filterStore.patch({ sort: v })}>
          </WebCategoryBar>
          <FiltersPopup open={filtersOpen} onClose={() => setFiltersOpen(false)} />
        </View>
      ) : (
      <View style={[styles.top, { borderBottomColor: c.line }]}>
        <View style={styles.bar}>
          {wide ? <View /> : <Wordmark size={22} />}
          {!signedIn ? (
            wide ? null : <Button testID="home.signin" title="Se connecter" kind="secondary" small onPress={() => askSignIn('login')} />
          ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {/* Mes achats (« panier ») just before the bell, on phones. */}
          <Pressable testID="home.purchases" onPress={() => router.push('/achats')} accessibilityRole="button"
            accessibilityLabel="Mes achats" style={styles.bell}>
            <Icon name="bag-handle-outline" size={24} />
          </Pressable>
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
          )}
        </View>
        <SearchBox value={text} onChange={setText} />
        <GenderTabs value={filters.gender} onChange={(g) => filterStore.patch({ gender: g })} />
        <QuickFilters count={activeFilterCount(filters)} onOpen={() => setFiltersOpen(true)}>
          {quick}
        </QuickFilters>
        <FiltersPopup open={filtersOpen} onClose={() => setFiltersOpen(false)} />
      </View>
      )}
      {feed.loading && !feed.items.length ? (
        <Loading />
      ) : feed.error && !feed.items.length ? (
        <ErrorState error={feed.error} onRetry={feed.reload} />
      ) : (
        <ListingGrid
          listRef={listRef}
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
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  dot: { position: 'absolute', top: 10, right: 11, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 6, paddingTop: 14, paddingBottom: 12 },
});
