import type { JSX } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import type { Listing } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Loading } from '@/ui';

import { useFavorites } from '../favorites';
import { ListingCard } from './ListingCard';

/** 2-column grid of listing cards, with optional header, empty state, refresh and pagination. */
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
  return (
    <FlatList
      testID={testID}
      data={listings}
      keyExtractor={(l) => l.id}
      numColumns={2}
      ListHeaderComponent={header ?? undefined}
      ListEmptyComponent={empty ?? undefined}
      ListFooterComponent={loadingMore ? <Loading /> : <View style={{ height: space.xxl }} />}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.textDim} /> : undefined}
      renderItem={({ item }) => (
        <View style={styles.cell}>
          <ListingCard
            listing={item}
            me={userId}
            favorite={fav.has(item.id)}
            onToggleFavorite={() => (status === 'ready' ? void fav.toggle(item.id) : router.push('/connexion'))}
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
