// Web home: « Acheter par catégorie », six picture cards that set the catalogue filters.
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';

import type { Gender, ItemType } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Icon, Text, useWebLayout } from '@/ui';

import { SectionHead } from './Rail';

export type CategoryPick = { gender?: Gender; itemTypes?: ItemType[] };
type Cat = { label: string; pick: CategoryPick; img: ImageSourcePropType };

const CATS: Cat[] = [
  { label: 'Femme', pick: { gender: 'femme' }, img: require('../../../assets/demo/listing-1.jpg') },
  { label: 'Homme', pick: { gender: 'homme' }, img: require('../../../assets/demo/listing-2.jpg') },
  { label: 'Enfants', pick: { gender: 'enfant' }, img: require('../../../assets/demo/listing-7.jpg') },
  { label: 'Bébés', pick: { gender: 'bebe' }, img: require('../../../assets/demo/listing-9.jpg') },
  { label: 'Chaussures', pick: { itemTypes: ['chaussures'] }, img: require('../../../assets/demo/listing-3.jpg') },
  { label: 'Sacs et accessoires', pick: { itemTypes: ['sac', 'accessoire'] }, img: require('../../../assets/demo/listing-6.jpg') },
];

export function CategoryCards({ onPick, onAll }: { onPick: (p: CategoryPick) => void; onAll: () => void }) {
  const { c } = useTheme();
  const { width } = useWebLayout();
  const per = width >= 1100 ? 6 : 3;
  return (
    <View style={{ marginTop: 34, gap: 16 }} testID="home.categories">
      <SectionHead title="Acheter par catégorie" action="Tous les filtres" onAction={onAll} testID="home.categories.all" />
      <View style={styles.row}>
        {CATS.map((k) => (
          <View key={k.label} style={{ width: `${100 / per}%`, padding: 10 }}>
            <Pressable testID={`home.cat.${k.label}`} accessibilityRole="button" accessibilityLabel={`Voir ${k.label}`} onPress={() => onPick(k.pick)}
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.card, { backgroundColor: c.card, borderColor: hovered ? c.lineStrong : c.line, transform: [{ translateY: hovered ? -2 : 0 }] }]}>
              <Image source={k.img} style={styles.img} resizeMode="cover" accessibilityIgnoresInvertColors />
              <View style={styles.foot}>
                <Text variant="body" numberOfLines={1} style={{ color: c.text, fontFamily: fonts.medium }}>{k.label}</Text>
                <View style={styles.go}>
                  <Text variant="footnote" tone="dim">Découvrir</Text>
                  <Icon name="arrow-forward" size={16} color={c.text} />
                </View>
              </View>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -10, marginVertical: -10 },
  card: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  img: { width: '100%', aspectRatio: 4 / 3 },
  foot: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 4 },
  go: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
