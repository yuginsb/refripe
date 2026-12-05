// Small building blocks of the transaction screens (tracker, banners, code card/entry, order row, stars…).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';

import type { Order } from '@/api/types';
import { ORDER_STATUS_LABEL, ORDER_STEPS, orderStep } from '@/lib/catalog';
import { fcfa } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { Icon, Photo, Text, type IconName } from '@/ui';

import { orderTotal } from './logic';

/** Re-renders every `ms` (countdowns). */
export function useNow(ms = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function Card({ children, style }: { children: ReactNode; style?: object }) {
  const { c } = useTheme();
  return <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }, style]}>{children}</View>;
}

/** Coloured one-line banner: money (green, protected payment), danger, or neutral. */
export function Banner({ icon, text, tone = 'money', testID }: { icon: IconName; text: string; tone?: 'money' | 'danger' | 'blue'; testID?: string }) {
  const { c } = useTheme();
  const bg = { money: c.moneyTint, danger: c.dangerTint, blue: c.blueTint }[tone];
  const fg = { money: c.money, danger: c.danger, blue: c.brandBlue }[tone];
  return (
    <View testID={testID} style={[styles.banner, { backgroundColor: bg }]}>
      <Icon name={icon} size={18} color={fg} />
      <Text variant="callout" style={{ color: fg, flex: 1, fontFamily: fonts.medium }}>{text}</Text>
    </View>
  );
}

/** Payé · Expédié · Remis · Terminé */
export function StepTracker({ status }: { status: Order['status'] }) {
  const { c } = useTheme();
  const step = orderStep(status);
  return (
    <View style={styles.tracker} accessibilityLabel={`Étape : ${ORDER_STEPS[Math.max(0, step)]}`}>
      {ORDER_STEPS.map((label, i) => {
        const done = i <= step;
        return (
          <View key={label} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
            <View style={styles.trackRow}>
              <View style={[styles.trackLine, { backgroundColor: i === 0 ? 'transparent' : i <= step ? c.money : c.lineStrong }]} />
              <View style={[styles.dot, { backgroundColor: done ? c.money : c.paper, borderColor: done ? c.money : c.lineStrong }]}>
                {done ? <Icon name="checkmark" size={12} color={c.onAccent} /> : null}
              </View>
              <View style={[styles.trackLine, { backgroundColor: i === ORDER_STEPS.length - 1 ? 'transparent' : i < step ? c.money : c.lineStrong }]} />
            </View>
            <Text variant="footnote" tone={done ? 'default' : 'dim'} style={done ? { fontFamily: fonts.semibold } : undefined}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Big 4-digit hand-off code shown to the buyer. */
export function CodeCard({ code }: { code: string }) {
  const { c } = useTheme();
  return (
    <View testID="order.code" style={[styles.codeCard, { backgroundColor: c.blueTint, borderColor: c.brandBlue }]}>
      <Text variant="subheadline" tone="blue" style={{ fontFamily: fonts.semibold }}>Code de retrait · à donner sur place</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {code.split('').map((d, i) => (
          <View key={i} style={[styles.digit, { backgroundColor: c.card }]}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 34, lineHeight: 40, color: c.text }}>{d}</Text>
          </View>
        ))}
      </View>
      <Text variant="footnote" tone="dim" center>Ne le donne qu’une fois l’article en main.</Text>
    </View>
  );
}

/** 4 boxes over one hidden numeric input (seller types the buyer's code). */
export function CodeEntry({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: boolean }) {
  const { c } = useTheme();
  const ref = useRef<TextInputInstance>(null);
  return (
    <Pressable onPress={() => ref.current?.focus()} accessibilityLabel="Code de retrait à 4 chiffres" style={{ alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.digit, { backgroundColor: c.paperDim, borderWidth: 1.5, borderColor: error ? c.danger : i === value.length ? c.brandBlue : 'transparent' }]}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, color: c.text }}>{value[i] ?? ''}</Text>
          </View>
        ))}
      </View>
      <TextInput
        ref={ref}
        testID="order.codeInput"
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 4))}
        keyboardType="number-pad"
        maxLength={4}
        autoComplete="one-time-code"
        style={styles.hiddenInput}
      />
    </Pressable>
  );
}

export function StarRating({ value, onChange, size = 36 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={onChange ? () => onChange(n) : undefined} accessibilityRole="button" accessibilityLabel={`${n} étoile${n > 1 ? 's' : ''}`} testID={`review.star${n}`} hitSlop={4} style={{ padding: 2 }}>
          <Icon name={n <= value ? 'star' : 'star-outline'} size={size} color={n <= value ? c.star : c.textDim} />
        </Pressable>
      ))}
    </View>
  );
}

/** "Article ........ 4 500 FCFA" */
export function Line({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: 'money' | 'dim' }) {
  return (
    <View style={styles.line}>
      <Text variant={strong ? 'headline' : 'callout'} tone={tone === 'dim' ? 'dim' : 'default'}>{label}</Text>
      <Text variant={strong ? 'price' : 'callout'} tone={tone === 'money' ? 'money' : 'default'}>{value}</Text>
    </View>
  );
}

/** Radio row (single choice). */
export function RadioRow({ title, subtitle, value, selected, onPress, icon, testID, last }: {
  title: string; subtitle?: string; value?: string; selected: boolean; onPress: () => void; icon?: IconName; testID?: string; last?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }}
      style={({ pressed }) => [styles.radio, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }, pressed && { opacity: 0.7 }]}>
      <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? c.brandBlue : c.textDim} />
      {icon ? <Icon name={icon} size={20} /> : null}
      <View style={{ flex: 1 }}>
        <Text variant="body" style={selected ? { fontFamily: fonts.semibold } : undefined}>{title}</Text>
        {subtitle ? <Text variant="footnote" tone="dim">{subtitle}</Text> : null}
      </View>
      {value ? <Text variant="callout" tone={value === 'Gratuit' ? 'money' : 'default'}>{value}</Text> : null}
    </Pressable>
  );
}

/** A purchase / sale in a list: photo, title, status, amount (seller sees the net). */
export function OrderRow({ order, role, onPress, last }: { order: Order; role: 'buyer' | 'seller'; onPress: () => void; last?: boolean }) {
  const { c } = useTheme();
  const attention = role === 'buyer'
    ? ['SHIPPED', 'DELIVERED', 'BUYER_VALIDATION', 'PAYMENT_PENDING'].includes(order.status)
    : ['AWAITING_SHIPMENT', 'SHIPPED'].includes(order.status);
  return (
    <Pressable testID={`order.row.${order.id}`} onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => [styles.orderRow, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }, pressed && { opacity: 0.7 }]}>
      <Photo photo={order.listingPhoto} id={order.listingId} style={styles.thumb} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline" numberOfLines={1}>{order.listingTitle}</Text>
        <Text variant="footnote" tone={order.status === 'DISPUTED' ? 'danger' : attention ? 'accent' : 'dim'}>{ORDER_STATUS_LABEL[order.status]}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text variant="price">{fcfa(role === 'seller' ? order.sellerNet : orderTotal(order))}</Text>
        {role === 'seller' ? <Text variant="caption" tone="dim">net</Text> : null}
      </View>
      <Icon name="chevron-forward" size={18} color={c.textDim} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.lg },
  tracker: { flexDirection: 'row', paddingVertical: 4 },
  trackRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  trackLine: { flex: 1, height: 2 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  codeCard: { borderRadius: radius.xl, borderWidth: 1.5, padding: 18, gap: 14, alignItems: 'center' },
  digit: { width: 56, height: 68, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  hiddenInput: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  radio: { minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  orderRow: { minHeight: 72, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 52, height: 52, borderRadius: radius.md },
});
