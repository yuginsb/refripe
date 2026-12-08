import { useState } from 'react';
import { ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import type { Photo as PhotoT } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Photo, Text } from '@/ui';

/** Width of one photo in the large-screen strip (4:5 at STRIP_H high) plus its gap. */
export const STRIP_H = 600;
export const STRIP_STEP = STRIP_H * 0.8 + 10;

/**
 * Horizontal paging photo gallery (4:5) with a "1 / N" counter.
 * `strip` (web, large screens): every photo side by side at full height, scrolled sideways.
 */
export function Gallery({ photos, id, title, strip = false }: { photos: PhotoT[]; id: string; title: string; strip?: boolean }) {
  const { c } = useTheme();
  if (strip) {
    const list = photos.length ? photos : [null];
    return (
      <ScrollView horizontal style={{ height: STRIP_H }} contentContainerStyle={{ gap: 10 }} accessibilityLabel={`Photos, ${list.length}`}>
        {list.map((p, i) => (
          <Photo key={i} photo={p} id={id} alt={`${title}, photo ${i + 1}`}
            style={{ width: STRIP_H * 0.8, height: STRIP_H, borderRadius: radius.xl }} />
        ))}
      </ScrollView>
    );
  }
  // Phones: the photos keep a margin on the sides and rounded corners (not edge to edge).
  return (
    <View style={styles.inset}>
      <Pager photos={photos} id={id} title={title} c={c} />
    </View>
  );
}

function Pager({ photos, id, title, c }: { photos: PhotoT[]; id: string; title: string; c: ReturnType<typeof useTheme>['c'] }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const list = photos.length ? photos : [null];
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(Math.max(0, Math.min(list.length - 1, i)));
  };
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: 4 / 5, maxHeight: 620, borderRadius: radius.xl, overflow: 'hidden' }}>
      {width ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={32}
          accessibilityLabel={`Photos, ${list.length}`}>
          {list.map((p, i) => (
            <Photo key={i} photo={p} id={id} alt={`${title}, photo ${i + 1}`} style={{ width, height: '100%' }} />
          ))}
        </ScrollView>
      ) : null}
      {list.length > 1 ? (
        <View style={[styles.counter, { backgroundColor: c.scrim }]} pointerEvents="none">
          <Text variant="caption" style={{ color: '#FFFFFF' }}>{index + 1} / {list.length}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  inset: { paddingHorizontal: 12, paddingTop: 8 },
  counter: { position: 'absolute', right: 12, bottom: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
});
