// Filter sections (type, sizes, budget, commune, state, offers, sort). Every tap updates the shared
// filters at once, so the catalogue behind refreshes live. Used by the Filtres screen (phones)
// and the filters pop-up (web, large screens).
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { repo } from '@/api';
import type { FilterFacets, ListingFilters } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { BUDGETS, CONDITIONS, districtsOf, ITEM_TYPES, SORTS } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Chip, Text } from '@/ui';

import { filterStore, pruneSizes, sizeChipLabel, sizeSections, toggle, useFilters } from './filters';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text variant="headline">{title}</Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

/** Live facet counts for the current filters. */
export function useFacets(f: ListingFilters) {
  const [facets, setFacets] = useState<FilterFacets | null>(null);
  useEffect(() => {
    let alive = true;
    repo.facets(f).then((r) => { if (alive) setFacets(r); }).catch(() => {});
    return () => { alive = false; };
  }, [f]);
  return facets;
}

export function FiltersBody({ facets, showSort = true }: { facets: FilterFacets | null; showSort?: boolean }) {
  const { c } = useTheme();
  const { profile } = useSession();
  const f = useFilters();
  // Communes of my city (Abidjan when signed out); none listed → no commune filter.
  const communes = districtsOf(profile?.city || 'Abidjan');
  const n = (v: number | undefined) => (facets ? v ?? 0 : undefined);
  const sections = sizeSections(f.itemTypes, f.gender);
  // Selected sizes that no section shows (e.g. « Ma taille » then Sac): still removable.
  const hidden = f.sizes.filter((v) => !sections.some((s) => s.values.includes(v)));
  return (
      <View style={{ gap: space.xl, paddingTop: space.md }}>
        <Section title="Type d'article">
          {ITEM_TYPES.map((t) => (
            <Chip key={t.value} testID={`filters.type.${t.value}`} label={t.label} count={n(facets?.itemTypes[t.value])}
              selected={f.itemTypes.includes(t.value)} disabled={!!facets && !facets.itemTypes[t.value]}
              onPress={() => filterStore.set((x) => pruneSizes({ ...x, itemTypes: toggle(x.itemTypes, t.value) }))} />
          ))}
        </Section>

        {sections.length === 0 && f.itemTypes.length === 0 ? (
          <View style={{ gap: 6 }}>
            <Text variant="headline">Taille</Text>
            <Text variant="callout" tone="dim">Choisissez un type d’article pour voir les tailles qui lui correspondent.</Text>
          </View>
        ) : null}
        {sections.map((s) => (
          <Section key={s.title} title={s.title}>
            {s.values.map((v) => (
              <Chip key={`${s.title}-${v}`} testID={`filters.size.${s.title}.${v}`} label={v} count={n(facets?.sizes[v])}
                selected={f.sizes.includes(v)} disabled={!!facets && !facets.sizes[v]}
                onPress={() => filterStore.patch({ sizes: toggle(f.sizes, v) })} />
            ))}
          </Section>
        ))}

        {hidden.length ? (
          <Section title="Taille">
            {hidden.map((v) => (
              <Chip key={v} label={sizeChipLabel(v, f.itemTypes)} selected onPress={() => filterStore.patch({ sizes: toggle(f.sizes, v) })} />
            ))}
          </Section>
        ) : null}

        <Section title="Budget">
          <Chip label="Tout" selected={f.priceMax == null && f.priceMin == null} onPress={() => filterStore.patch({ priceMax: null, priceMin: null })} />
          {BUDGETS.map((b) => {
            const on = f.priceMin === b.min && f.priceMax === b.max;
            return (
              <Chip key={b.key} testID={`filters.budget.${b.key}`} label={b.label} selected={on}
                onPress={() => filterStore.patch(on ? { priceMax: null, priceMin: null } : { priceMax: b.max, priceMin: b.min })} />
            );
          })}
        </Section>

        {communes.length ? (
        <Section title="Commune">
          {communes.map((d) => (
            <Chip key={d} label={d} count={n(facets?.districts[d])} selected={f.districts.includes(d)}
              disabled={!!facets && !facets.districts[d]} onPress={() => filterStore.patch({ districts: toggle(f.districts, d) })} />
          ))}
        </Section>
        ) : null}

        <Section title="État">
          {CONDITIONS.map((co) => (
            <Chip key={co.value} label={co.label} count={n(facets?.conditions[co.value])} selected={f.conditions.includes(co.value)}
              disabled={!!facets && !facets.conditions[co.value]} onPress={() => filterStore.patch({ conditions: toggle(f.conditions, co.value) })} />
          ))}
        </Section>

        <View style={[styles.switchRow, { borderColor: c.line }]}>
          <Text variant="body" style={{ flex: 1 }}>Ouvert aux offres</Text>
          <Switch
            testID="filters.negotiable"
            accessibilityLabel="Ouvert aux offres"
            value={f.negotiableOnly}
            onValueChange={(v) => filterStore.patch({ negotiableOnly: v })}
            trackColor={{ false: c.lineStrong, true: c.brandBlue }}
            thumbColor={c.card}
            {...({ activeThumbColor: c.card } as object)}
          />
        </View>

        {showSort ? (
        <Section title="Trier par">
          {SORTS.map((s) => (
            <Chip key={s.value} label={s.label} selected={f.sort === s.value} onPress={() => filterStore.patch({ sort: s.value })} />
          ))}
        </Section>
        ) : null}
      </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
});
