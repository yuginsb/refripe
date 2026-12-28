// OWNER: ACHAT — Filtres (modal). Edits the shared filter state live; every chip shows its facet count.
import { Stack, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { FiltersBody, useFacets } from '@/features/catalog/FiltersBody';
import { filterStore, useFilters } from '@/features/catalog/filters';
import { useRemovalHelp } from '@/features/catalog/useRemovalHelp';
import { fonts } from '@/theme/tokens';
import { Button, Icon, Screen, Text } from '@/ui';

export default function Filtres() {
  const router = useRouter();
  const f = useFilters();
  const facets = useFacets(f);

  const total = facets?.total ?? null;
  const help = useRemovalHelp(f, total);
  const best = help.find((h) => h.count > 0);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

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
                    Retirez « {best.label} » : {best.count} article{best.count > 1 ? 's' : ''}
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
      <FiltersBody facets={facets} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  suggest: { minHeight: 36, justifyContent: 'center' },
});
