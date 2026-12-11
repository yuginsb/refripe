// Web (large screens): category pills on the left, « Filtres » and « Trier par » on the right.
import { Pressable, StyleSheet, View } from 'react-native';

import type { Gender, ListingSort } from '@/api/types';
import { GENDERS, SORTS } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { Icon, Select, Text } from '@/ui';

export function WebCategoryBar({
  gender, onGender, filterCount, onFilters, sort, onSort, children,
}: {
  gender: Gender | null; onGender: (g: Gender | null) => void;
  filterCount: number; onFilters: () => void;
  sort: ListingSort; onSort: (s: ListingSort) => void;
  /** Quick chips (Ma taille, budget, près de moi), shown between the two groups. */
  children?: React.ReactNode;
}) {
  const { c } = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: c.line }]}>
      <View style={styles.pills} accessibilityRole="tablist">
        {GENDERS.map((g) => {
          const on = g.value === gender;
          return (
            <Pressable
              key={g.label}
              testID={`home.gender.${g.value ?? 'tout'}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => onGender(g.value)}
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.pill,
                { borderBottomColor: on ? c.accent : hovered ? c.lineStrong : 'transparent' },
              ]}>
              <Text variant="body" style={{ color: on ? c.accentText : c.text, fontFamily: on ? fonts.semibold : fonts.regular }}>{g.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.right}>
        {children}
        <Pressable
          testID="home.filters"
          onPress={onFilters}
          accessibilityRole="button"
          accessibilityLabel={filterCount ? `Filtres, ${filterCount} actifs` : 'Filtres'}
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.btn, { borderColor: filterCount ? c.accent : c.lineStrong, backgroundColor: hovered ? c.paperDim : c.card }]}>
          <Icon name="options-outline" size={20} color={c.text} />
          <Text variant="callout" style={{ fontFamily: fonts.medium }}>Filtres</Text>
          {filterCount ? (
            <View style={[styles.count, { backgroundColor: c.accent }]}>
              <Text variant="caption" style={{ color: c.onAccent }}>{filterCount}</Text>
            </View>
          ) : null}
        </Pressable>
        <Select testID="home.sort" pill label="Trier par" value={sort} onChange={onSort}
          options={SORTS.map((x) => ({ value: x.value, label: x.label }))} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingTop: 14, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  pills: { flexDirection: 'row', alignItems: 'stretch', gap: 28, flexWrap: 'wrap', alignSelf: 'stretch' },
  pill: { minHeight: 46, justifyContent: 'center', borderBottomWidth: 3, marginBottom: -14, paddingBottom: 11 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  btn: { minHeight: 42, paddingHorizontal: 16, borderRadius: radius.control, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
});
