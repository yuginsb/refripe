import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { AppNotification, NotificationKind } from '@/api/types';
import { relative } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { confirm } from '@/lib/confirm';
import { EmptyState, ErrorState, Icon, Loading, Screen, Text, useToast, type IconName } from '@/ui';
import { shortRef } from '@/lib/ref';

const ICON: Record<NotificationKind, IconName> = {
  counter_offer: 'swap-horizontal-outline', price_drop: 'trending-down-outline', new_in_size: 'shirt-outline',
  message: 'chatbubble-outline', streak: 'flame-outline', order_update: 'cube-outline', referral: 'gift-outline', offer_received: 'pricetag-outline',
  offer_accepted: 'checkmark-circle-outline', offer_refused: 'close-circle-outline', new_sale: 'cash-outline',
  moderation: 'shield-checkmark-outline', seller_tip: 'eye-outline', listing_stale: 'time-outline',
};

export function NotificationsScreen() {
  const { c } = useTheme();
  const router = useRouter();
  const [list, setList] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const n = await repo.notifications();
      setList(n);
      setError(null);
      // Shown once as unread, then marked read.
      if (n.some((x) => !x.read)) repo.markNotificationsRead().catch(() => {});
    } catch (e) { setError(e); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const remove = async (n: AppNotification) => {
    setList((xs) => xs?.filter((x) => x.id !== n.id) ?? xs);
    try { await repo.deleteNotification(n.id); } catch { toast('Suppression impossible'); void load(); }
  };
  const clearAll = async () => {
    if (!(await confirm('Effacer toutes les notifications ?', 'Elles disparaîtront de cette liste.', 'Tout effacer', true))) return;
    setList([]);
    try { await repo.clearNotifications(); } catch { toast('Suppression impossible'); void load(); }
  };

  const open = (n: AppNotification) => {
    // Annonce en vente depuis 2 semaines : « Mes annonces », pour changer le prix.
    if (n.kind === 'listing_stale') router.push('/mes-annonces');
    else if (n.kind === 'offer_received' && n.listingId) router.push({ pathname: '/offres/[listingId]', params: { listingId: shortRef(n.listingId) } });
    else if (n.conversationId) router.push({ pathname: '/conversation/[id]', params: { id: shortRef(n.conversationId) } });
    else if (n.orderId) router.push({ pathname: '/commande/[id]', params: { id: shortRef(n.orderId) } });
    else if (n.listingId) router.push({ pathname: '/annonce/[id]', params: { id: shortRef(n.listingId) } });
  };

  if (error && !list) return <Screen edges={[]}><ErrorState error={error} onRetry={load} /></Screen>;
  if (!list) return <Screen edges={[]}><Loading /></Screen>;
  return (
    <Screen edges={[]} padded={false}>
      {list.length > 0 ? (
        <View style={[styles.bar, { borderBottomColor: c.line }]}>
          <Pressable accessibilityRole="button" onPress={() => void clearAll()} hitSlop={8} testID="notifications.clear">
            <Text variant="callout" style={{ color: c.accentText, fontFamily: fonts.medium }}>Tout effacer</Text>
          </Pressable>
        </View>
      ) : null}
      {list.length === 0 ? <EmptyState icon="notifications-off-outline" title="Rien de neuf" /> : list.map((n) => {
        const go = !!(n.conversationId || n.orderId || n.listingId);
        return (
          <Pressable key={n.id} testID={`notification.${n.id}`} disabled={!go} onPress={() => open(n)} accessibilityRole={go ? 'button' : undefined}
            style={({ pressed }) => [styles.row, { borderBottomColor: c.line, backgroundColor: n.read ? c.paper : c.blueTint }, pressed && { opacity: 0.7 }]}>
            <View style={styles.icon}><Icon name={ICON[n.kind] ?? 'notifications-outline'} size={22} color={c.textDim} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Text variant="headline" style={{ flexShrink: 1, fontFamily: n.read ? fonts.medium : fonts.semibold }} numberOfLines={1}>{n.title}</Text>
                <Text variant="footnote" tone="dim">{relative(n.createdAt)}</Text>
              </View>
              <Text variant="callout" tone="dim">{n.body}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Supprimer la notification" hitSlop={10}
              onPress={() => void remove(n)} testID={`notification.delete.${n.id}`}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.del, (pressed || hovered) && { backgroundColor: c.paperDim }]}>
              <Icon name="trash-outline" size={18} color={c.textDim} />
            </Pressable>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 26, alignItems: 'center' },
  bar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  del: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
