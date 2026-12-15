import { View } from 'react-native';
import { useRouter } from 'expo-router';

import type { Listing } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';

import { useWebLayout } from '@/ui';

import { useFavorites } from '../favorites';
import { ListingCard } from './ListingCard';
import { shortRef } from '@/lib/ref';

/** Non-virtualized 2-column grid, for short lists inside a ScrollView (a member's dressing). */
export function CardGrid({ listings }: { listings: Listing[] }) {
  const router = useRouter();
  const { userId, status } = useSession();
  const fav = useFavorites();
  const askSignIn = useAskSignIn();
  const { cols: max } = useWebLayout();
  const cols = Math.min(max, 6);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, rowGap: 16 }}>
      {listings.map((l) => (
        <View key={l.id} style={{ width: `${100 / cols}%`, paddingHorizontal: 6 }}>
          <ListingCard
            listing={l}
            me={userId}
            favorite={fav.has(l.id)}
            onToggleFavorite={() => (status === 'ready' ? void fav.toggle(l.id) : askSignIn())}
            onPress={() => router.push({ pathname: '/annonce/[id]', params: { id: shortRef(l.id) } })}
          />
        </View>
      ))}
    </View>
  );
}
