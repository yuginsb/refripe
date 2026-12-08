import { StyleSheet, Switch, View } from 'react-native';

import type { AppConfig, ListingDraft } from '@/api/types';
import { DELIVERY, sizeLabel } from '@/lib/catalog';
import { fcfa, parseFcfa, sellerNet } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, fonts } from '@/theme/tokens';
import { Chip, Field, Photo, Text } from '@/ui';

import { ChipWrap, percent, Section } from './parts';
import { draftSizeType, MIN_PRICE } from './rules';

export function PriceStep({
  draft, config, district, onChange, onMinOffer,
}: {
  draft: ListingDraft; config: AppConfig; district: string;
  onChange: (patch: Partial<ListingDraft>) => void; onMinOffer: (v: number | null) => void;
}) {
  const { c } = useTheme();
  const price = draft.price ?? 0;
  const { commission, net } = sellerNet(price, config.commissionRate);
  const minOfferError = draft.negotiable && draft.minOffer != null && price > 0 && draft.minOffer >= price
    ? 'Doit être inférieure au prix' : null;
  const priceError = draft.price != null && draft.price < MIN_PRICE ? 'Minimum 100 FCFA' : null;
  const sizeType = draftSizeType(draft.itemType, draft.gender) ?? 'unique';
  const size = sizeLabel(sizeType, sizeType === 'unique' ? '' : draft.sizeValue ?? '');

  return (
    <View style={{ gap: 22 }}>
      <Text variant="title">Prix et aperçu</Text>

      <View style={{ gap: 8 }}>
        <Field testID="sell.price" label="Prix" keyboardType="number-pad" inputMode="numeric" placeholder="0" suffix="FCFA"
          value={draft.price != null ? fcfa(draft.price, false) : ''} error={priceError}
          onChangeText={(t) => onChange({ price: parseFcfa(t) })} style={{ fontSize: 20, fontFamily: fonts.bold }} />
        {price >= MIN_PRICE ? (
          <View style={[styles.net, { backgroundColor: c.moneyTint }]}>
            <Text variant="body" testID="sell.net">
              Tu reçois <Text variant="price" tone="money">{fcfa(net)}</Text>
            </Text>
            <Text variant="footnote" tone="dim">Commission ReFripe {percent(config.commissionRate)} : {fcfa(commission)}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ gap: 12 }}>
        <View style={styles.switchRow}>
          <Text variant="headline" style={{ flex: 1 }}>Ouvert aux offres</Text>
          <Switch testID="sell.negotiable" value={draft.negotiable} onValueChange={(v) => onChange({ negotiable: v })}
            trackColor={{ true: c.brandBlue, false: c.lineStrong }} thumbColor={c.onAccent}
            {...({ activeThumbColor: c.onAccent } as object) /* react-native-web */}
            accessibilityLabel="Ouvert aux offres" />
        </View>
        {draft.negotiable ? (
          <Field testID="sell.minOffer" label="Offre minimum (privée)" keyboardType="number-pad" inputMode="numeric" suffix="FCFA"
            value={draft.minOffer != null ? fcfa(draft.minOffer, false) : ''} error={minOfferError}
            onChangeText={(t) => onMinOffer(parseFcfa(t))} />
        ) : null}
      </View>

      <Section label="Livraison">
        <ChipWrap>
          {DELIVERY.map((d) => {
            const on = draft.deliveryMethods.includes(d.value);
            const fee = config.deliveryFees[d.value];
            return (
              <Chip key={d.value} testID={`sell.delivery.${d.value}`} selected={on}
                label={`${d.label} : ${fee ? fcfa(fee) : 'gratuit'}`}
                onPress={() => onChange({
                  deliveryMethods: on ? draft.deliveryMethods.filter((x) => x !== d.value) : [...draft.deliveryMethods, d.value],
                })} />
            );
          })}
        </ChipWrap>
        <Text variant="footnote" tone="dim">Frais payés par l'acheteur ou l'acheteuse</Text>
      </Section>

      <Section label="Aperçu">
        <View style={[styles.preview, { backgroundColor: c.card, borderColor: c.line }]}>
          <Photo photo={draft.photos[0] ? { url: draft.photos[0].uri } : null} id="draft" style={styles.previewPhoto} />
          <View style={{ padding: 10, gap: 2 }}>
            <Text variant="price">{fcfa(price)}</Text>
            <Text variant="footnote" tone="dim" numberOfLines={1}>{size}{district ? `, ${district}` : ''}</Text>
            <Text variant="callout" numberOfLines={2}>{draft.title || 'Titre'}</Text>
          </View>
        </View>
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  net: { borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  preview: { width: 180, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  previewPhoto: { width: '100%', aspectRatio: 3 / 4 },
});
