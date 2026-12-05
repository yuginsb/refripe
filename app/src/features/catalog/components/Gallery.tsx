import { useState } from 'react';
import { ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import type { Photo as PhotoT } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Photo, Text } from '@/ui';

/** Horizontal paging photo gallery (4:5) with a "1 / N" counter. */
export function Gallery({ photos, id, title }: { photos: PhotoT[]; id: string; title: string }) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const list = photos.length ? photos : [null];
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(Math.max(0, Math.min(list.length - 1, i)));
  };
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: 4 / 5, maxHeight: 620 }}>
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
          <Text variant="caption" style={{ color: c.onAccent }}>{index + 1} / {list.length}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  counter: { position: 'absolute', right: 12, bottom: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
});
