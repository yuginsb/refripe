// OWNER: ACHAT — Accueil: search, gender tabs, filters, "Pour vous" grid.
import { useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import { useUnreadCounts } from '@/features/messages/unread';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import type { Listing } from '@/api/types';
import { FiltersPopup } from '@/features/catalog/components/FiltersPopup';
import { WebCategoryBar } from '@/features/catalog/components/WebCategoryBar';
import { WebHero, type HeroAction } from '@/features/home/WebHero';
import { ListingGrid } from '@/features/catalog/components/ListingGrid';
import { GenderTabs, QuickFilters, SearchBox } from '@/features/catalog/components/FilterBar';
import { ZeroResults } from '@/features/catalog/components/ZeroResults';
import { activeFilterCount, filterStore, useFilters } from '@/features/catalog/filters';
import { useFeed } from '@/features/catalog/useFeed';
import { PRELAUNCH } from '@/lib/prelaunch';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, Chip, CountPin, ErrorState, Icon, Loading, Screen, Text, WebFooter, Wordmark, useWebLayout, useWideWeb } from '@/ui';

const WEB = Platform.OS === 'web'; // bandeau d'accueil : site seulement, pas dans les apps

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

  const unread = useUnreadCounts().notifications;

  const sizeOn = mySizes.length > 0 && sameSet(filters.sizes, mySizes);
  const budgetOn = filters.priceMax === 2000 && filters.priceMin == null;
  const myDistrict = profile?.district ?? '';
  const nearOn = !!myDistrict && filters.districts.length === 1 && filters.districts[0] === myDistrict;

  const clearAll = () => { setText(''); filterStore.clear(true); };
  const listRef = useRef<FlatList<Listing>>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const toGrid = () => setTimeout(() => listRef.current?.scrollToIndex({ index: 0, viewOffset: 24, animated: true }), 50);
  const onHero = (a: HeroAction) => {
    if (a === 'sell') { if (signedIn) router.push('/vendre'); else if (PRELAUNCH) router.push('/vendeurs'); else askSignIn('signup', '/vendre'); return; }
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
      {/* No « coups de cœur » / « nouveautés » rails: nobody is favoured, the « Nouveau » badge is enough. */}
      <View style={[styles.sectionHead, wide && { paddingTop: 32, paddingHorizontal: 10 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, flexShrink: 1 }}>
          <Text variant={wide ? 'title' : 'title3'}>{filters.query ? 'Résultats' : wide ? 'Toutes les annonces' : signedIn ? 'Pour vous' : 'Les dernières pièces'}</Text>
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
        <title>ReFripe, la fripe en ligne entre particuliers</title>
        <meta name="description" content="Vêtements de seconde main entre particuliers en Côte d'Ivoire. Paiement protégé : le vendeur est payé après la réception." />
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
          <Pressable
            testID="home.notifications"
            onPress={() => router.push('/notifications')}
            accessibilityRole="button"
            accessibilityLabel={unread ? `Notifications, ${unread} non lues` : 'Notifications'}
            style={styles.bell}>
            <Icon name="notifications-outline" size={24} />
            <CountPin count={unread} top={5} right={3} />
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
          // No items yet (or none matching): the banner stays; the « Toutes les annonces » head goes.
          header={feed.items.length ? header : WEB && browsing ? <View style={{ paddingHorizontal: wide ? 10 : 6 }}><WebHero onAction={onHero} sellFirst={PRELAUNCH} /></View> : null}
          empty={PRELAUNCH && browsing ? <FirstSellers onSell={() => onHero('sell')} /> : <ZeroResults filters={filters} onClearAll={clearAll} />}
          refreshing={feed.refreshing}
          onRefresh={feed.refresh}
          onEndReached={feed.loadMore}
          footer={<WebFooter inset={wide ? gutter - 10 : space.gutter - 6} after={0} />}
          loadingMore={feed.loadingMore}
        />
      )}
    </Screen>
  );
}

/** Catalogue encore vide : on le dit, et on invite à vendre. */
function FirstSellers({ onSell }: { onSell: () => void }) {
  return (
    <View testID="home.firstSellers" style={{ paddingVertical: 48, paddingHorizontal: 16, alignItems: 'center', gap: 12 }}>
      <Text variant="title" center>Les premières pièces arrivent bientôt</Text>
      <Text variant="body" tone="dim" center style={{ maxWidth: 460 }}>ReFripe ouvre à Abidjan et cherche ses premiers vendeurs. Vous avez des vêtements à vendre ? Commencez maintenant.</Text>
      <Button testID="home.firstSellers.cta" title="Vendre sur ReFripe" onPress={onSell} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: space.gutter, gap: 10, paddingBottom: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  dot: { position: 'absolute', top: 10, right: 11, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 6, paddingTop: 14, paddingBottom: 12 },
});
