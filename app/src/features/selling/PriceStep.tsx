import { useEffect, useState } from 'react';

import { repo } from '@/api';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import type { AppConfig, ListingDraft, PriceHints } from '@/api/types';
import { DELIVERY, HOME_DELIVERY, sizeLabel } from '@/lib/catalog';
import { fcfa, parseFcfa, sellerNet } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, fonts } from '@/theme/tokens';
import { Chip, Field, Icon, Photo, Text } from '@/ui';

import { ChipWrap, percent, RequiredNote, Section } from './parts';
import { draftSizeType, MIN_PRICE, pricePills } from './rules';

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
  const home = draft.deliveryMethods.includes('yango');
  const homeMode = draft.homeDelivery ?? 'fixe';
  const defaultHomeFee = config.deliveryFees.yango ?? 2500;
  // Fixed fees start at the usual courier price, which the seller can change.
  useEffect(() => {
    if (home && homeMode === 'fixe' && draft.homeDeliveryFee == null) onChange({ homeDeliveryFee: defaultHomeFee });
  }, [home, homeMode, draft.homeDeliveryFee, defaultHomeFee, onChange]);

  // Prix suggérés selon le type : quartiles des annonces du même type, sinon prix par défaut.
  const [hints, setHints] = useState<{ type: string; hints: PriceHints | null } | null>(null);
  useEffect(() => {
    if (!draft.itemType) return;
    let alive = true;
    const type = draft.itemType;
    repo.priceHints(type).then((h) => { if (alive) setHints({ type, hints: h }); }).catch(() => {});
    return () => { alive = false; };
  }, [draft.itemType]);
  const pills = pricePills(draft.itemType, hints?.type === draft.itemType ? hints.hints : null);

  return (
    <View style={{ gap: 22 }}>
      <View style={{ gap: 4 }}>
        <Text variant="title">Prix et aperçu</Text>
        <RequiredNote />
      </View>

      <View style={{ gap: 8 }}>
        <Field testID="sell.price" label="Prix" required keyboardType="number-pad" inputMode="numeric" placeholder="0" suffix="FCFA"
          variant="line" width={220}
          value={draft.price != null ? fcfa(draft.price, false) : ''} error={priceError}
          onChangeText={(t) => onChange({ price: parseFcfa(t) })} style={{ fontSize: 22, fontFamily: fonts.bold }} />
        {pills.length ? (
          <View style={{ gap: 6 }}>
            <Text variant="footnote" tone="dim">Prix suggérés pour ce type d’article</Text>
            <ChipWrap>
              {pills.map((v) => (
                <Chip key={v} testID={`sell.pricePill.${v}`} label={fcfa(v)} selected={draft.price === v}
                  onPress={() => onChange({ price: v })} />
              ))}
            </ChipWrap>
          </View>
        ) : null}
        {price >= MIN_PRICE ? (
          <View style={[styles.net, { backgroundColor: c.moneyTint }]}>
            <Text variant="body" testID="sell.net">
              Vous recevez <Text variant="price" tone="money">{fcfa(net)}</Text>
            </Text>
            <Text variant="footnote" tone="dim">{config.commissionRate > 0 ? `Commission ReFripe ${percent(config.commissionRate)} : ${fcfa(commission)}` : 'Aucune commission : vous gardez tout le prix'}</Text>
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
            variant="line" width={220}
            value={draft.minOffer != null ? fcfa(draft.minOffer, false) : ''} error={minOfferError}
            onChangeText={(t) => onMinOffer(parseFcfa(t))} />
        ) : null}
      </View>

      <Section label="Livraison" required>
        <ChipWrap>
          {DELIVERY.map((d) => {
            const on = draft.deliveryMethods.includes(d.value);
            return (
              <Chip key={d.value} testID={`sell.delivery.${d.value}`} selected={on} label={d.label}
                onPress={() => onChange({
                  deliveryMethods: on ? draft.deliveryMethods.filter((x) => x !== d.value) : [...draft.deliveryMethods, d.value],
                })} />
            );
          })}
        </ChipWrap>
        {home ? (
          <View style={{ gap: 2 }}>
            <Text variant="subheadline" tone="dim" style={{ marginTop: 6 }}>Frais de livraison à domicile</Text>
            {HOME_DELIVERY.map((h) => {
              const on = homeMode === h.value;
              return (
                <Pressable key={h.value} testID={`sell.home.${h.value}`} accessibilityRole="radio" accessibilityState={{ checked: on }}
                  onPress={() => onChange({ homeDelivery: h.value })} style={styles.radio}>
                  <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? c.brandBlue : c.textDim} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text variant="body">{h.label}</Text>
                    <Text variant="footnote" tone="dim">{h.detail}</Text>
                  </View>
                </Pressable>
              );
            })}
            {homeMode === 'fixe' ? (
              <View style={{ paddingLeft: 34 }}>
                <Field testID="sell.homeFee" label="Montant" keyboardType="number-pad" inputMode="numeric" suffix="FCFA"
                  variant="line" width={180} placeholder={fcfa(defaultHomeFee, false)}
                  value={draft.homeDeliveryFee != null ? fcfa(draft.homeDeliveryFee, false) : ''}
                  onChangeText={(t) => onChange({ homeDeliveryFee: parseFcfa(t) })}
                  hint="Payé par l’acheteur avec l’article" />
              </View>
            ) : null}
          </View>
        ) : null}
      </Section>

      <Section label="Aperçu">
        <View style={[styles.preview, { backgroundColor: c.card, borderColor: c.line }]}>
          <Photo photo={draft.photos[0] ? { url: draft.photos[0].uri } : null} id="draft" style={styles.previewPhoto} />
          <View style={{ padding: 10, gap: 2 }}>
            <Text variant="price">{fcfa(price)}</Text>
            <Text variant="footnote" tone="dim" numberOfLines={1}>{[size, district].filter(Boolean).join(', ')}</Text>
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
  radio: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 6 },
  preview: { width: 180, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  previewPhoto: { width: '100%', aspectRatio: 3 / 4 },
});
