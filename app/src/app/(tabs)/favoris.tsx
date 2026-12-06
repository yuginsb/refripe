// OWNER: ACHAT — Favoris tab.
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef } from 'react';
import { View } from 'react-native';

import { repo } from '@/api';
import { ListingGrid } from '@/features/catalog/components/ListingGrid';
import { refreshFavoriteIds } from '@/features/catalog/favorites';
import { useLoad } from '@/lib/useLoad';
import { space } from '@/theme/tokens';
import { withAccount } from '@/features/guest/GuestGate';
import { EmptyState, ErrorState, Loading, Screen, Text } from '@/ui';

export default withAccount('favoris', Favoris);

function Favoris() {
  const { data, error, loading, reload } = useLoad(() => repo.favorites(), []);
  const first = useRef(true);
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return; }
    void reload(); void refreshFavoriteIds();
  }, [reload]));

  // Hearts toggled off here stay until the next refresh, so an accidental tap can be undone.
  const shown = useMemo(() => data ?? [], [data]);

  return (
    <Screen wide scroll={false} padded={false}>
      <View style={{ paddingHorizontal: space.gutter, paddingTop: space.md, paddingBottom: space.md, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <Text variant="title">Favoris</Text>
      </View>
      {loading && !data ? <Loading /> : error && !data ? <ErrorState error={error} onRetry={reload} /> : (
        <ListingGrid
          testID="favorites.grid"
          listings={shown}
          refreshing={loading && !!data}
          onRefresh={reload}
          empty={<EmptyState icon="heart-outline" title="Aucun favori" message="Touche ♡ pour garder un article" />}
        />
      )}
    </Screen>
  );
}
