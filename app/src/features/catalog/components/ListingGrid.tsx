import type { JSX, ReactNode, Ref } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import type { Listing } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Loading, useWebLayout } from '@/ui';

import { useFavorites } from '../favorites';
import { ListingCard } from './ListingCard';
import { listingSlug } from '@/lib/ref';

/** Responsive grid (2 columns on phones, 3–4 on large web screens) of listing cards, with optional header, empty state, refresh and pagination. */
export function ListingGrid({
  listings, header, empty, refreshing = false, onRefresh, onEndReached, loadingMore, testID, listRef, footer,
}: {
  listings: Listing[]; header?: JSX.Element | null; empty?: JSX.Element | null; refreshing?: boolean;
  onRefresh?: () => void; onEndReached?: () => void; loadingMore?: boolean; testID?: string;
  listRef?: Ref<FlatList<Listing>>;
  /** Shown once the end of the list is reached (web footer). */
  footer?: ReactNode;
}) {
  const router = useRouter();
  const { c } = useTheme();
  const { userId, status } = useSession();
  const fav = useFavorites();
  const askSignIn = useAskSignIn();
  // Web on a large screen: as many columns as fit the window (2 on phones).
  const { wide, cols, gutter } = useWebLayout();
  return (
    <FlatList
      ref={listRef}
      key={`grid-${cols}`}
      testID={testID}
      data={listings}
      keyExtractor={(l) => l.id}
      numColumns={cols}
      ListHeaderComponent={header ?? undefined}
      ListEmptyComponent={empty ?? undefined}
      ListFooterComponent={loadingMore ? <Loading /> : footer ? <>{footer}</> : <View style={{ height: space.xxl }} />}
      // Short list: the footer still reaches the bottom of the window.
      ListFooterComponentStyle={footer ? { flexGrow: 1, justifyContent: 'flex-end' } : undefined}
      // Large screens: an incomplete last row sits in the middle, not against the left edge.
      columnWrapperStyle={[styles.row, wide && { justifyContent: 'center' }]}
      contentContainerStyle={[styles.content, { flexGrow: 1 }, wide && { maxWidth: '100%', paddingHorizontal: gutter - 10 }]}
      keyboardShouldPersistTaps="handled"
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.textDim} /> : undefined}
      renderItem={({ item }) => (
        <View style={[styles.cell, { width: `${100 / cols}%` }, wide && { paddingHorizontal: 10 }]}>
          <ListingCard
            listing={item}
            me={userId}
            favorite={fav.has(item.id)}
            onToggleFavorite={() => (status === 'ready' ? void fav.toggle(item.id) : askSignIn())}
            onPress={() => router.push({ pathname: '/annonce/[id]', params: { id: listingSlug(item) } })}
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
