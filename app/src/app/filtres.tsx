// OWNER: ACHAT — Filtres (modal). Edits the shared filter state live; every chip shows its facet count.
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { repo } from '@/api';
import type { FilterFacets } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { filterStore, pruneSizes, sizeChipLabel, sizeSections, toggle, useFilters } from '@/features/catalog/filters';
import { useRemovalHelp } from '@/features/catalog/useRemovalHelp';
import { BUDGETS, CONDITIONS, DISTRICTS, ITEM_TYPES, SORTS } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { space, fonts } from '@/theme/tokens';
import { Button, Chip, Icon, Screen, Text } from '@/ui';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text variant="headline">{title}</Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

export default function Filtres() {
  const router = useRouter();
  const { c } = useTheme();
  const { profile } = useSession();
  const f = useFilters();
  const [facets, setFacets] = useState<FilterFacets | null>(null);

  useEffect(() => {
    let alive = true;
    repo.facets(f).then((r) => { if (alive) setFacets(r); }).catch(() => {});
    return () => { alive = false; };
  }, [f]);

  const total = facets?.total ?? null;
  const help = useRemovalHelp(f, total);
  const best = help.find((h) => h.count > 0);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const city = profile?.city === 'Dakar' ? 'Dakar' : 'Abidjan';
  const n = (v: number | undefined) => (facets ? v ?? 0 : undefined);
  const sections = sizeSections(f.itemTypes, f.gender);
  // Selected sizes that no section shows (e.g. « Ma taille » then Sac): still removable.
  const hidden = f.sizes.filter((v) => !sections.some((s) => s.values.includes(v)));

  return (
    <Screen
      edges={['bottom']}
      bottom={
        <View style={{ gap: 8 }}>
          {total === 0 ? (
            <>
              <Button testID="filters.apply" title="Aucun article" disabled />
              {best ? (
                <Pressable testID="filters.suggest" accessibilityRole="button" onPress={() => filterStore.set(best.without(f))} style={styles.suggest}>
                  <Text variant="callout" tone="blue" center>
                    Retire « {best.label} » : {best.count} article{best.count > 1 ? 's' : ''}
                  </Text>
                </Pressable>
              ) : help.length ? (
                <Pressable testID="filters.suggest" accessibilityRole="button" onPress={() => filterStore.clear()} style={styles.suggest}>
                  <Text variant="callout" tone="blue" center>Effacer les filtres</Text>
                </Pressable>
              ) : null}
            </>
          ) : (
            <Button testID="filters.apply" title={total == null ? 'Voir les articles' : `Voir ${total} article${total > 1 ? 's' : ''}`} onPress={close} />
          )}
        </View>
      }>
      <Stack.Screen
        options={{
          title: 'Filtres',
          headerLeft: () => (
            <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Fermer" style={styles.headerBtn} testID="filters.close">
              <Icon name="close" size={24} />
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={() => filterStore.clear()} accessibilityRole="button" style={styles.headerBtn} testID="filters.clear">
              <Text variant="callout" tone="accent" style={{ fontFamily: fonts.semibold }}>Effacer</Text>
            </Pressable>
          ),
        }}
      />
      <View style={{ gap: space.xl, paddingTop: space.md }}>
        <Section title="Type d'article">
          {ITEM_TYPES.map((t) => (
            <Chip key={t.value} testID={`filters.type.${t.value}`} label={t.label} count={n(facets?.itemTypes[t.value])}
              selected={f.itemTypes.includes(t.value)} disabled={!!facets && !facets.itemTypes[t.value]}
              onPress={() => filterStore.set((x) => pruneSizes({ ...x, itemTypes: toggle(x.itemTypes, t.value) }))} />
          ))}
        </Section>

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
          <Chip label="Tout" selected={f.priceMax == null} onPress={() => filterStore.patch({ priceMax: null })} />
          {BUDGETS.map((b) => (
            <Chip key={b.value} testID={`filters.budget.${b.value}`} label={`${b.label} F`} selected={f.priceMax === b.value}
              onPress={() => filterStore.patch({ priceMax: f.priceMax === b.value ? null : b.value })} />
          ))}
        </Section>

        <Section title="Commune">
          {DISTRICTS[city].map((d) => (
            <Chip key={d} label={d} count={n(facets?.districts[d])} selected={f.districts.includes(d)}
              disabled={!!facets && !facets.districts[d]} onPress={() => filterStore.patch({ districts: toggle(f.districts, d) })} />
          ))}
        </Section>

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

        <Section title="Trier par">
          {SORTS.map((s) => (
            <Chip key={s.value} label={s.label} selected={f.sort === s.value} onPress={() => filterStore.patch({ sort: s.value })} />
          ))}
        </Section>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  headerBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  suggest: { minHeight: 36, justifyContent: 'center' },
});
