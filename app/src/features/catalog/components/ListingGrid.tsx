import type { JSX } from 'react';
import { FlatList, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';

import type { Listing } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Loading, useWideWeb } from '@/ui';

import { useFavorites } from '../favorites';
import { ListingCard } from './ListingCard';

/** Responsive grid (2 columns on phones, 3–4 on large web screens) of listing cards, with optional header, empty state, refresh and pagination. */
export function ListingGrid({
  listings, header, empty, refreshing = false, onRefresh, onEndReached, loadingMore, testID,
}: {
  listings: Listing[]; header?: JSX.Element | null; empty?: JSX.Element | null; refreshing?: boolean;
  onRefresh?: () => void; onEndReached?: () => void; loadingMore?: boolean; testID?: string;
}) {
  const router = useRouter();
  const { c } = useTheme();
  const { userId, status } = useSession();
  const fav = useFavorites();
  const askSignIn = useAskSignIn();
  // Web on a large screen: 3 or 4 columns up to 1080 px (2 on phones).
  const { width } = useWindowDimensions();
  const wide = useWideWeb();
  const cols = wide ? (width >= 1024 ? 4 : 3) : 2;
  return (
    <FlatList
      key={`grid-${cols}`}
      testID={testID}
      data={listings}
      keyExtractor={(l) => l.id}
      numColumns={cols}
      ListHeaderComponent={header ?? undefined}
      ListEmptyComponent={empty ?? undefined}
      ListFooterComponent={loadingMore ? <Loading /> : <View style={{ height: space.xxl }} />}
      columnWrapperStyle={styles.row}
      contentContainerStyle={[styles.content, wide && { maxWidth: 1080 }]}
      keyboardShouldPersistTaps="handled"
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.textDim} /> : undefined}
      renderItem={({ item }) => (
        <View style={[styles.cell, { width: `${100 / cols}%` }]}>
          <ListingCard
            listing={item}
            me={userId}
            favorite={fav.has(item.id)}
            onToggleFavorite={() => (status === 'ready' ? void fav.toggle(item.id) : askSignIn())}
            onPress={() => router.push({ pathname: '/annonce/[id]', params: { id: item.id } })}
          />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.gutter - 6, width: '100%', maxWidth: 640, alignSelf: 'center' },
  row: { marginBottom: space.lg },
  cell: { width: '50%', paddingHorizontal: 6 },
});
