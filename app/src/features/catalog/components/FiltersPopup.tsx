// Web, large screens: filters in a see-through pop-up over the catalogue. No « Appliquer »:
// every tap updates the results behind it at once.
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Icon, Text, useWebLayout } from '@/ui';

import { FiltersBody, useFacets } from '../FiltersBody';
import { activeFilterCount, filterStore, useFilters } from '../filters';

export function FiltersPopup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { c, dark } = useTheme();
  const { gutter } = useWebLayout();
  const f = useFilters();
  const facets = useFacets(f);
  const total = facets?.total;
  const active = activeFilterCount(f);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Fermer les filtres" onPress={onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: dark ? 'rgba(4,9,22,0.35)' : 'rgba(10,20,40,0.18)' }]} />
      <View testID="filters.popup" style={[styles.panel, {
        right: gutter, borderColor: c.lineStrong,
        backgroundColor: dark ? 'rgba(17,28,54,0.82)' : 'rgba(255,255,255,0.86)',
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
          <FiltersBody facets={facets} showSort={false} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', top: 160, width: 720, maxWidth: '92%', maxHeight: '75%', borderRadius: radius.xl, borderWidth: 1, overflow: 'hidden',
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 40, shadowOffset: { width: 0, height: 20 } },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.xl, paddingVertical: space.lg, borderBottomWidth: StyleSheet.hairlineWidth },
  btn: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
