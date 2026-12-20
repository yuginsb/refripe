import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

import { useWebLayout } from './TopNav';

/**
 * Page container: theme background, safe areas, optional scroll + pull-to-refresh, optional bottom bar
 * (fixed action bar that never hides under the tab bar ; sur grand écran, placée juste sous le contenu
 * au lieu d'être collée en bas de la fenêtre). Content is capped at 640 px wide on web.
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
  // Grand écran : le bouton principal suit le contenu (pas tout en bas d'une fenêtre de 1 000 px).
  const inlineBottom = !!bottom && scroll && web.wide;
  const inner = [padded && { paddingHorizontal: full ? web.gutter : space.gutter }, styles.max, full && { maxWidth: '100%' as const }, style];
  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: c.paper }]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[{ paddingBottom: space.xxl, flexGrow: 1 }, ...inner]}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}>
          {children}
          {inlineBottom ? <View style={{ marginTop: space.xl }}>{bottom}</View> : null}
        </ScrollView>
      ) : (
        <View style={[styles.root, ...inner]}>{children}</View>
      )}
      {bottom && !inlineBottom ? (
        <View testID="screen.bottom" style={[styles.bottom, { backgroundColor: c.paper, borderTopColor: c.line }]}>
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
