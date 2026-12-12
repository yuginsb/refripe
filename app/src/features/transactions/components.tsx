// Small building blocks of the transaction screens (tracker, banners, order row, stars…).
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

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
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Coloured one-line banner: money (green, protected payment), danger, or neutral. */
export function Banner({ icon, text, tone = 'money', testID }: { icon: IconName; text: string; tone?: 'money' | 'danger' | 'blue'; testID?: string }) {
  const { c } = useTheme();
  const fg = { money: c.money, danger: c.danger, blue: c.brandBlue }[tone];
  return (
    <View testID={testID} style={styles.banner}>
      <Icon name={icon} size={18} color={fg} />
      <Text variant="callout" style={{ color: fg, flex: 1, fontFamily: fonts.medium }}>{text}</Text>
    </View>
  );
}

/** Payé, Remis, Terminé */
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
  // Not a box any more: a block under a thin line.
  card: { paddingHorizontal: 2, gap: 10 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  tracker: { flexDirection: 'row', paddingVertical: 4 },
  trackRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  trackLine: { flex: 1, height: 2 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  radio: { minHeight: 56, paddingHorizontal: 2, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  orderRow: { minHeight: 72, paddingHorizontal: 2, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 52, height: 52, borderRadius: radius.md },
});
