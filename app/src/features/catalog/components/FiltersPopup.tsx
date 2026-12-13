// Filters in a see-through pop-up over the catalogue, never a new page. Large web screens: a panel
// under the « Filtres » button. Phones (app and mobile web): a sheet from the bottom. Every tap
// updates the results behind it at once.
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Button, Icon, Text, useWebLayout, useWideWeb } from '@/ui';

import { FiltersBody, useFacets } from '../FiltersBody';
import { activeFilterCount, filterStore, useFilters } from '../filters';

export function FiltersPopup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { c, dark } = useTheme();
  const { gutter } = useWebLayout();
  const f = useFilters();
  const facets = useFacets(f);
  const total = facets?.total;
  const active = activeFilterCount(f);
  const wide = useWideWeb();
  const insets = useSafeAreaInsets();
  // The blur only exists on the web: native gets a solid sheet.
  const glass = Platform.OS === 'web';
  return (
    <Modal visible={open} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <Pressable accessibilityLabel="Fermer les filtres" onPress={onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: dark ? 'rgba(0,0,0,0.45)' : 'rgba(20,20,15,0.18)' }]} />
      <View testID="filters.popup" style={[wide ? [styles.panel, { right: gutter }] : styles.sheet, {
        borderColor: c.lineStrong,
        // Theme colours with a little transparency for the blur (no fixed navy).
        backgroundColor: !glass ? c.card : `${c.card}${dark ? 'EB' : 'E6'}`,
        backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)',
      } as object]}>
        <View style={[styles.head, { borderBottomColor: c.line }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: c.text }}>Filtres</Text>
            <Text variant="footnote" tone="dim">
              {total == null ? 'Mise à jour…' : `${total} article${total > 1 ? 's' : ''}, résultats mis à jour en direct`}
            </Text>
          </View>
          {active ? (
            <Pressable testID="filters.clear" accessibilityRole="button" onPress={() => filterStore.clear()} style={styles.btn}>
              <Text variant="callout" style={{ color: c.accentText, fontFamily: fonts.medium }}>Effacer ({active})</Text>
            </Pressable>
          ) : null}
          <Pressable testID="filters.close" accessibilityRole="button" accessibilityLabel="Fermer" onPress={onClose}
            style={[styles.close, { backgroundColor: c.paperDim }]}>
            <Icon name="close" size={20} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: space.xl, paddingTop: space.sm }}>
          <FiltersBody facets={facets} showSort={!wide} />
        </ScrollView>
        {wide ? null : (
          <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: insets.bottom + space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
            <Button testID="filters.apply" disabled={total === 0}
              title={total == null ? 'Voir les articles' : total === 0 ? 'Aucun article' : `Voir ${total} article${total > 1 ? 's' : ''}`} onPress={onClose} />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', top: 160, width: 720, maxWidth: '92%', maxHeight: '75%', borderRadius: radius.xl, borderWidth: 1, overflow: 'hidden',
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 40, shadowOffset: { width: 0, height: 20 } },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '88%', maxWidth: 640, width: '100%', marginHorizontal: 'auto',
    borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, borderBottomWidth: 0, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.xl, paddingVertical: space.lg, borderBottomWidth: StyleSheet.hairlineWidth },
  btn: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
