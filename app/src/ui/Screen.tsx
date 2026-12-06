import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

import { useWebLayout } from './TopNav';

/**
 * Page container: theme background, safe areas, optional scroll + pull-to-refresh, optional bottom bar
 * (fixed action bar that never hides under the tab bar). Content is capped at 640 px wide on web.
 */
export function Screen({
  children, scroll = true, edges = ['top'], bottom, onRefresh, refreshing = false, padded = true, style, wide = false,
}: {
  children: ReactNode; scroll?: boolean; edges?: Edge[]; bottom?: ReactNode;
  onRefresh?: () => void; refreshing?: boolean; padded?: boolean; style?: ViewStyle;
  /** Catalogue pages: the whole window width on large screens (forms stay at 640). */
  wide?: boolean;
}) {
  const { c } = useTheme();
  const web = useWebLayout();
  const full = wide && web.wide;
  const inner = [padded && { paddingHorizontal: full ? web.gutter : space.gutter }, styles.max, full && { maxWidth: '100%' as const }, style];
  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: c.paper }]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[{ paddingBottom: space.xxl }, ...inner]}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}>
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.root, ...inner]}>{children}</View>
      )}
      {bottom ? (
        <View style={[styles.bottom, { backgroundColor: c.paper, borderTopColor: c.line }]}>
          <View style={styles.max}>{bottom}</View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  max: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  bottom: { paddingHorizontal: space.gutter, paddingTop: space.md, paddingBottom: space.md, borderTopWidth: StyleSheet.hairlineWidth },
});
