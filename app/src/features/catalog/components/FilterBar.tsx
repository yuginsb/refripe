import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import type { Gender } from '@/api/types';
import { GENDERS } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Icon, Text } from '@/ui';

export function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { c } = useTheme();
  return (
    <View style={[styles.search, { backgroundColor: c.paperDim }]}>
      <Icon name="search" size={18} color={c.textDim} />
      <TextInput
        testID="home.search"
        value={value}
        onChangeText={onChange}
        placeholder="Rechercher"
        placeholderTextColor={c.textDim}
        returnKeyType="search"
        autoCorrect={false}
        accessibilityLabel="Rechercher"
        style={[styles.searchInput, { color: c.text, fontFamily: fonts.regular }]}
      />
      {value ? (
        <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche" hitSlop={10} style={styles.clear}>
          <Icon name="close-circle" size={18} color={c.textDim} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Tout · Femme · Homme · Enfants · Bébés, underline style. */
export function GenderTabs({ value, onChange }: { value: Gender | null; onChange: (g: Gender | null) => void }) {
  const { c } = useTheme();
  return (
    <View style={[styles.tabs, { borderBottomColor: c.line }]} accessibilityRole="tablist">
      {GENDERS.map((g) => {
        const on = g.value === value;
        return (
          <Pressable
            key={g.label}
            testID={`home.gender.${g.value ?? 'tout'}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(g.value)}
            style={[styles.tab, { borderBottomColor: on ? c.text : 'transparent' }]}>
            <Text variant="callout" style={{ color: on ? c.text : c.textDim, fontFamily: on ? fonts.semibold : fonts.regular }}>{g.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Fixed "Filtres" button with count badge, then horizontally scrolling quick chips. */
export function QuickFilters({ count, onOpen, children }: { count: number; onOpen: () => void; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={styles.quickRow}>
      <Pressable
        testID="home.filters"
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={count ? `Filtres, ${count} actifs` : 'Filtres'}
        style={({ pressed }) => [styles.filterBtn, { borderColor: count ? c.brandBlue : c.lineStrong, backgroundColor: count ? c.blueTint : c.card, opacity: pressed ? 0.8 : 1 }]}>
        <Icon name="options-outline" size={18} color={count ? c.brandBlue : c.text} />
        <Text variant="callout" style={{ color: count ? c.brandBlue : c.text, fontFamily: fonts.semibold }}>Filtres</Text>
        {count ? (
          <View style={[styles.count, { backgroundColor: c.brandBlue }]}>
            <Text variant="caption" style={{ color: c.onBlue }}>{count}</Text>
          </View>
        ) : null}
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={{ flex: 1 }}>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { minHeight: 44, borderRadius: radius.lg, paddingLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 10, outlineStyle: 'none' } as object,
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, gap: 18 },
  tab: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, marginBottom: -StyleSheet.hairlineWidth },
  quickRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterBtn: { minHeight: 36, paddingHorizontal: 12, borderRadius: radius.control, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  count: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  chips: { gap: 8, paddingRight: space.gutter },
});
