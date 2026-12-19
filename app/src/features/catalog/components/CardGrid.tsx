import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useRouter } from 'expo-router';

import type { Listing } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';

import { useWebLayout } from '@/ui';

import { useFavorites } from '../favorites';
import { ListingCard } from './ListingCard';
import { listingSlug } from '@/lib/ref';

/** Largeur minimale d'une carte sur le site : le nombre de colonnes suit la place réellement disponible
 *  (une page étroite, comme le profil d'un membre, n'a pas les 6 colonnes de la fenêtre). */
const MIN_CARD_WIDTH = 210;

/** Non-virtualized grid, for short lists inside a ScrollView (a member's dressing, similar items). */
export function CardGrid({ listings }: { listings: Listing[] }) {
  const router = useRouter();
  const { userId, status } = useSession();
  const fav = useFavorites();
  const askSignIn = useAskSignIn();
  const { cols: max } = useWebLayout();
  const [width, setWidth] = useState(0);
  const fit = Platform.OS === 'web' && width > 0 ? Math.max(2, Math.floor(width / MIN_CARD_WIDTH)) : max;
  const cols = Math.min(max, fit, 6);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, rowGap: 16 }}>
      {listings.map((l) => (
        <View key={l.id} style={{ width: `${100 / cols}%`, paddingHorizontal: 6 }}>
          <ListingCard
            listing={l}
            me={userId}
            favorite={fav.has(l.id)}
            onToggleFavorite={() => (status === 'ready' ? void fav.toggle(l.id) : askSignIn())}
            onPress={() => router.push({ pathname: '/annonce/[id]', params: { id: listingSlug(l) } })}
          />
        </View>
      ))}
    </View>
  );
}
