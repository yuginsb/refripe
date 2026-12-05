import { View } from 'react-native';

import type { ListingFilters } from '@/api/types';
import { Button, Chip, Icon, Text } from '@/ui';
import { useTheme } from '@/theme/ThemeProvider';

import { activeFilters, filterStore } from '../filters';
import { useRemovalHelp } from '../useRemovalHelp';

/** Never a dead end: one chip per active filter with what you'd get without it, plus "Tout effacer". */
export function ZeroResults({ filters, onClearAll }: { filters: ListingFilters; onClearAll: () => void }) {
  const { c } = useTheme();
  const options = useRemovalHelp(filters, 0);
  const hasFilters = activeFilters(filters).length > 0;
  return (
    <View testID="home.empty" style={{ paddingVertical: 40, paddingHorizontal: 12, alignItems: 'center', gap: 12 }}>
      <Icon name="search-outline" size={34} color={c.textDim} />
      <Text variant="headline" center>Aucun article</Text>
      {hasFilters ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {options.map((o) => (
              <Chip
                key={o.key}
                testID={`home.remove.${o.key}`}
                icon="close"
                label={`Retirer ${o.label}`}
                count={o.count}
                onPress={() => filterStore.set(o.without(filters))}
              />
            ))}
          </View>
          <Button title="Tout effacer" kind="ghost" small onPress={onClearAll} testID="home.clearAll" />
        </>
      ) : (
        <Text variant="callout" tone="dim" center>Reviens bientôt, de nouveaux articles arrivent chaque jour.</Text>
      )}
    </View>
  );
}
