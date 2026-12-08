// Small picture of the site in a theme: header with the logo, one listing card, a button and a
// selected chip. Drawn with the theme's own colours, whatever the current theme is.
import { StyleSheet, Text as RNText, View } from 'react-native';

import type { Theme } from '@/theme/themes';
import type { Colors } from '@/theme/tokens';
import { fonts, radius } from '@/theme/tokens';

function Mini({ c, label }: { c: Colors; label: string }) {
  return (
    <View style={[styles.mini, { backgroundColor: c.paper, borderColor: c.line }]}>
      <View style={[styles.bar, { borderBottomColor: c.line }]}>
        <RNText style={[styles.logo]}>
          <RNText style={{ color: c.logoRe }}>Re</RNText><RNText style={{ color: c.brandOrange }}>Fripe</RNText>
        </RNText>
        <View style={[styles.sell, { backgroundColor: c.accent }]}><RNText style={[styles.sellTx, { color: c.onAccent }]}>+ Vendre</RNText></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <View style={[styles.chip, { borderColor: c.brandBlue, backgroundColor: c.blueTint }]}><RNText style={[styles.chipTx, { color: c.brandBlue }]}>Robe</RNText></View>
        <View style={[styles.chip, { borderColor: c.lineStrong }]}><RNText style={[styles.chipTx, { color: c.text }]}>Jean</RNText></View>
      </View>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
        <View style={[styles.photo, { backgroundColor: c.paperDim }]}>
          <View style={[styles.badge, { backgroundColor: c.accent }]}><RNText style={[styles.badgeTx, { color: c.onAccent }]}>-20 %</RNText></View>
        </View>
        <RNText style={[styles.title, { color: c.text }]} numberOfLines={1}>Robe wax, motif Ankara</RNText>
        <RNText style={[styles.price, { color: c.text }]}>4 500 FCFA</RNText>
        <RNText style={[styles.meta, { color: c.textDim }]}>M, Cocody</RNText>
      </View>
      <View style={[styles.buy, { backgroundColor: c.accent }]}><RNText style={[styles.buyTx, { color: c.onAccent }]}>Acheter</RNText></View>
      <RNText style={[styles.mode, { color: c.textDim }]}>{label}</RNText>
    </View>
  );
}

/** Light and dark side by side. */
export function ThemePreview({ theme }: { theme: Theme }) {
  return (
    <View style={styles.row}>
      <Mini c={theme.light} label="Jour" />
      <Mini c={theme.dark} label="Nuit" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  mini: { flex: 1, borderRadius: radius.lg, borderWidth: 1, padding: 10, gap: 8, minWidth: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  logo: { fontFamily: fonts.brand, fontSize: 15 },
  sell: { borderRadius: 7, paddingHorizontal: 7, paddingVertical: 3 },
  sellTx: { fontFamily: fonts.medium, fontSize: 10 },
  chip: { borderWidth: 1, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  chipTx: { fontFamily: fonts.medium, fontSize: 10 },
  card: { borderWidth: 1, borderRadius: radius.md, padding: 6, gap: 2 },
  photo: { height: 64, borderRadius: 7, padding: 4 },
  badge: { alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 5, paddingVertical: 1 },
  badgeTx: { fontFamily: fonts.medium, fontSize: 9 },
  title: { fontFamily: fonts.regular, fontSize: 10.5, marginTop: 4 },
  price: { fontFamily: fonts.bold, fontSize: 11 },
  meta: { fontFamily: fonts.regular, fontSize: 9.5 },
  buy: { borderRadius: 8, alignItems: 'center', paddingVertical: 6 },
  buyTx: { fontFamily: fonts.medium, fontSize: 11 },
  mode: { fontFamily: fonts.regular, fontSize: 9.5, textAlign: 'center' },
});
