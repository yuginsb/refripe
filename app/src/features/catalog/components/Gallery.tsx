import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';

import type { Photo as PhotoT } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Icon, Photo, Text } from '@/ui';

/** Width of one photo in the large-screen strip (4:5 at STRIP_H high) plus its gap. */
export const STRIP_H = 600;
export const STRIP_STEP = STRIP_H * 0.8 + 10;

/**
 * Paging photo gallery (4:5), one photo at a time, with a "1 / N" counter; swipe to move.
 * `strip` (web, large screens): same viewer at STRIP_H high, with arrows and thumbnails underneath.
 */
export function Gallery({ photos, id, title, strip = false }: { photos: PhotoT[]; id: string; title: string; strip?: boolean }) {
  const { c } = useTheme();
  if (strip) {
    return (
      <View style={{ width: STRIP_H * 0.8, gap: 10 }}>
        <Pager photos={photos} id={id} title={title} c={c} arrows thumbs fixedHeight={STRIP_H} />
      </View>
    );
  }
  // Phones: the photos keep a margin on the sides and rounded corners (not edge to edge).
  return (
    <View style={styles.inset}>
      <Pager photos={photos} id={id} title={title} c={c} />
    </View>
  );
}

function Pager({ photos, id, title, c, arrows = false, thumbs = false, fixedHeight }: {
  photos: PhotoT[]; id: string; title: string; c: ReturnType<typeof useTheme>['c'];
  arrows?: boolean; thumbs?: boolean; fixedHeight?: number;
}) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const ref = useRef<ScrollViewInstance>(null);
  const list = photos.length ? photos : [null];
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(Math.max(0, Math.min(list.length - 1, i)));
  };
  const go = (i: number) => {
    const k = Math.max(0, Math.min(list.length - 1, i));
    setIndex(k);
    ref.current?.scrollTo({ x: k * width, animated: true });
  };
  const frame = fixedHeight ? { width: '100%' as const, height: fixedHeight } : { width: '100%' as const, aspectRatio: 4 / 5, maxHeight: 620 };
  return (
    <>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[frame, { borderRadius: radius.xl, overflow: 'hidden' }]}>
        {width ? (
          <ScrollView
            ref={ref}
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
        {arrows && list.length > 1 ? (
          <>
            {index > 0 ? (
              <Pressable testID="gallery.prev" accessibilityRole="button" accessibilityLabel="Photo précédente" onPress={() => go(index - 1)} style={[styles.arrow, { left: 12, backgroundColor: c.card }]}>
                <Icon name="chevron-back" size={20} color={c.text} />
              </Pressable>
            ) : null}
            {index < list.length - 1 ? (
              <Pressable testID="gallery.next" accessibilityRole="button" accessibilityLabel="Photo suivante" onPress={() => go(index + 1)} style={[styles.arrow, { right: 12, backgroundColor: c.card }]}>
                <Icon name="chevron-forward" size={20} color={c.text} />
              </Pressable>
            ) : null}
          </>
        ) : null}
        {list.length > 1 ? (
          <View style={[styles.counter, { backgroundColor: c.scrim }]} pointerEvents="none">
            <Text variant="caption" style={{ color: '#FFFFFF' }}>{index + 1} / {list.length}</Text>
          </View>
        ) : null}
      </View>
      {thumbs && list.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {list.map((p, i) => (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Voir la photo ${i + 1}`} onPress={() => go(i)}
              style={[styles.thumb, { borderColor: i === index ? c.text : 'transparent', opacity: i === index ? 1 : 0.7 }]}>
              <Photo photo={p} id={id} alt="" style={{ width: '100%', height: '100%', borderRadius: radius.sm }} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  inset: { paddingHorizontal: 12, paddingTop: 8 },
  arrow: { position: 'absolute', top: '50%', marginTop: -20, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  thumb: { width: 64, height: 80, borderRadius: radius.sm + 2, borderWidth: 2, padding: 1 },
  counter: { position: 'absolute', right: 12, bottom: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
});
