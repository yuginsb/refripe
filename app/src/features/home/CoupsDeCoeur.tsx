// Web home: one row of the most liked listings, « Voir tous » sorts the catalogue by popularity.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Listing } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { ListingCard } from '@/features/catalog/components/ListingCard';
import { useFavorites } from '@/features/catalog/favorites';
import { EMPTY_FILTERS } from '@/features/catalog/query';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Icon, Text, useWebLayout } from '@/ui';

export function CoupsDeCoeur({ onSeeAll }: { onSeeAll: () => void }) {
  const { c } = useTheme();
  const router = useRouter();
  const { cols } = useWebLayout();
  const { userId, status } = useSession();
  const fav = useFavorites();
  const askSignIn = useAskSignIn();
  const { data } = useLoad(() => repo.feed({ ...EMPTY_FILTERS, sort: 'popular' }, { limit: 8, offset: 0 }), []);
  const items = (data ?? []).filter((l: Listing) => l.status === 'active').slice(0, Math.min(cols, 6));
  if (items.length < 2) return null;
  return (
    <View style={{ marginTop: 28, gap: 14 }} testID="home.coups">
      <View style={styles.head}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 24, lineHeight: 32, color: c.text }}>Nos coups de cœur</Text>
          <Icon name="heart" size={22} color={c.brandOrange} />
        </View>
        <Pressable testID="home.coups.all" accessibilityRole="button" onPress={onSeeAll} style={styles.all}>
          <Text variant="body" style={{ color: c.tealText, fontFamily: fonts.semibold }}>Voir tous</Text>
          <Icon name="arrow-forward" size={20} color={c.tealText} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', marginHorizontal: -10 }}>
        {items.map((l) => (
          <View key={l.id} style={{ width: `${100 / Math.min(cols, 6)}%`, paddingHorizontal: 10 }}>
            <ListingCard listing={l} me={userId} favorite={fav.has(l.id)}
              onToggleFavorite={() => (status === 'ready' ? void fav.toggle(l.id) : askSignIn())}
              onPress={() => router.push({ pathname: '/annonce/[id]', params: { id: l.id } })} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  all: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
});
