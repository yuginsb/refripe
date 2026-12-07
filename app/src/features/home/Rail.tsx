// Web home: a titled row of listing cards that scrolls sideways with round arrows
// (« Nos coups de cœur », « Nouveautés »).
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { repo } from '@/api';
import type { Listing, ListingSort } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { ListingCard } from '@/features/catalog/components/ListingCard';
import { useFavorites } from '@/features/catalog/favorites';
import { EMPTY_FILTERS } from '@/features/catalog/query';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Icon, type IconName, Text, useWebLayout } from '@/ui';

const GAP = 20;

export function SectionHead({ title, icon, action, onAction, testID }: { title: string; icon?: IconName; action: string; onAction: () => void; testID?: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.head}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 22, lineHeight: 30, color: c.text }}>{title}</Text>
        {icon ? <Icon name={icon} size={20} color={c.brandOrange} /> : null}
      </View>
      <Pressable testID={testID} accessibilityRole="button" onPress={onAction} style={styles.all}>
        {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
          <>
            <Text variant="callout" style={{ color: hovered ? c.text : c.textDim, fontFamily: fonts.medium }}>{action}</Text>
            <Icon name="arrow-forward" size={18} color={hovered ? c.text : c.textDim} />
          </>
        )}
      </Pressable>
    </View>
  );
}

export function Rail({ title, icon, sort, action, onAction, testID }: {
  title: string; icon?: IconName; sort: ListingSort; action: string; onAction: () => void; testID: string;
}) {
  const { c } = useTheme();
  const router = useRouter();
  const { cols } = useWebLayout();
  const { userId, status } = useSession();
  const fav = useFavorites();
  const askSignIn = useAskSignIn();
  const { data } = useLoad(() => repo.feed({ ...EMPTY_FILTERS, sort }, { limit: 12, offset: 0 }), [sort]);
  const items = (data ?? []).filter((l: Listing) => l.status === 'active');
  const [w, setW] = useState(0);
  const [x, setX] = useState(0);
  const [contentW, setContentW] = useState(0);
  const ref = useRef<ScrollViewInstance>(null);
  const n = Math.min(cols, 6);
  const cardW = w ? (w - GAP * (n - 1)) / n : 0;
  if (items.length < 2) return null;
  const page = (dir: 1 | -1) => ref.current?.scrollTo({ x: Math.max(0, x + dir * (cardW + GAP) * Math.max(1, n - 1)), animated: true });
  const canLeft = x > 4;
  const canRight = x + w < contentW - 4;

  return (
    <View style={{ marginTop: 34, gap: 16 }} testID={testID}>
      <SectionHead title={title} icon={icon} action={action} onAction={onAction} testID={`${testID}.all`} />
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {cardW ? (
          <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={32}
            onScroll={(e) => setX(e.nativeEvent.contentOffset.x)} onContentSizeChange={(cw) => setContentW(cw)}
            contentContainerStyle={{ gap: GAP }}>
            {items.map((l) => (
              <View key={l.id} style={{ width: cardW }}>
                <ListingCard listing={l} me={userId} favorite={fav.has(l.id)}
                  onToggleFavorite={() => (status === 'ready' ? void fav.toggle(l.id) : askSignIn())}
                  onPress={() => router.push({ pathname: '/annonce/[id]', params: { id: l.id } })} />
              </View>
            ))}
          </ScrollView>
        ) : null}
        {cardW && canLeft ? <Arrow side="left" top={cardW / 2} onPress={() => page(-1)} c={c} /> : null}
        {cardW && canRight ? <Arrow side="right" top={cardW / 2} onPress={() => page(1)} c={c} /> : null}
      </View>
    </View>
  );
}

function Arrow({ side, top, onPress, c }: { side: 'left' | 'right'; top: number; onPress: () => void; c: ReturnType<typeof useTheme>['c'] }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={side === 'left' ? 'Précédents' : 'Suivants'} onPress={onPress}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.arrow, { top, [side]: -22, backgroundColor: hovered ? c.paperDim : c.card, borderColor: c.lineStrong }]}>
      <Icon name={side === 'left' ? 'chevron-back' : 'chevron-forward'} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  all: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  arrow: { position: 'absolute', width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: -22,
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
});
