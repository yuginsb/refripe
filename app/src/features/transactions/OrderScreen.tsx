// Commande: protected-payment banner, 4-step tracker, delivery, hand-off code (buyer) / code entry (seller),
// confirmation or dispute, review, history.
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Order, Profile } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { DELIVERY, deliveryLabel, DISPUTE_REASONS, ORDER_STATUS_LABEL, paymentLabel } from '@/lib/catalog';
import { confirm, notify } from '@/lib/confirm';
import { countdown } from '@/lib/dates';
import { fcfa } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, ErrorState, Icon, Loading, Photo, Screen, Text, useToast } from '@/ui';
import { agree, cap, theRole } from '@/lib/people';

import { Banner, Card, CodeCard, CodeEntry, Line, StepTracker, useNow } from './components';
import { dateTime, ESCROW_STATUSES, orderTotal, percent } from './logic';

const LIVE: Order['status'][] = ['PAYMENT_PENDING', 'PAID', 'AWAITING_SHIPMENT', 'SHIPPED'];
const DELIVERY_ICON = { main_propre: 'people-outline', relais: 'storefront-outline', yango: 'bicycle-outline' } as const;

export function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { c } = useTheme();
  const { userId: me } = useSession();
  const now = useNow();
  const [order, setOrder] = useState<Order | null>(null);
  const [other, setOther] = useState<Profile | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const o = await repo.order(id);
      setOrder(o);
      setError(null);
      const otherId = o.buyerId === me ? o.sellerId : o.buyerId;
      repo.profile(otherId).then(setOther).catch(() => {});
      if (o.status === 'COMPLETED' && o.buyerId === me) {
        repo.reviews(o.sellerId).then((r) => setReviewed(r.some((x) => x.orderId === o.id))).catch(() => {});
      }
    } catch (e) { setError(e); }
  }, [id, me]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  // Status moves on its own (payment, shipping): refresh while it's in flight.
  const live = !!order && LIVE.includes(order.status);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => { void load(); }, 4000);
    return () => clearInterval(t);
  }, [live, load]);

  if (error && !order) return <Screen edges={[]}><ErrorState error={error} onRetry={load} /></Screen>;
  if (!order) return <Screen edges={[]}><Loading /></Screen>;

  const buyer = order.buyerId === me;
  const sellerName = buyer ? other?.firstName || other?.username || theRole('seller', other?.sex) : '';
  const d = DELIVERY.find((x) => x.value === order.delivery);
  const run = async (key: string, fn: () => Promise<Order>, done?: string) => {
    setBusy(key);
    try { setOrder(await fn()); if (done) toast(done); } catch (e) { notify('Oups', e instanceof Error ? e.message : undefined); } finally { setBusy(null); }
  };

  const confirmReception = async () => {
    if (!(await confirm('Tu as bien reçu l’article ?', `${sellerName} sera ${agree('payé', other?.sex)} tout de suite.`, 'Confirmer'))) return;
    await run('confirm', () => repo.advanceOrder(order.id, 'COMPLETED'), 'Merci !');
    // Straight to the review while the purchase is fresh.
    router.push({ pathname: '/avis/[orderId]', params: { orderId: order.id } });
  };
  const ship = async () => {
    if (!(await confirm('Commande expédiée ?', `${cap(theRole('buyer', other?.sex))} recevra son code de retrait.`, 'Oui'))) return;
    await run('ship', () => repo.advanceOrder(order.id, 'SHIPPED'), 'Commande expédiée');
  };
  const handoff = async () => {
    setBusy('code');
    setCodeError(null);
    try { setOrder(await repo.confirmHandoff(order.id, code)); toast('Remise confirmée'); setCode(''); } catch (e) { setCodeError(e instanceof Error ? e.message : 'Code incorrect'); } finally { setBusy(null); }
  };
  const cancel = async () => {
    if (!(await confirm('Annuler la commande ?', "L'article sera remis en vente.", 'Annuler la commande', true))) return;
    await run('cancel', () => repo.advanceOrder(order.id, 'CANCELLED'));
  };
  const write = async () => {
    try {
      const conv = await repo.conversationWith(buyer ? order.sellerId : order.buyerId, order.listingId);
      router.push({ pathname: '/conversation/[id]', params: { id: conv.id } });
    } catch (e) { notify('Oups', e instanceof Error ? e.message : undefined); }
  };

  let banner = null;
  if (order.status === 'DISPUTED') banner = <Banner tone="danger" icon="alert-circle-outline" text="Litige en cours : versement suspendu" />;
  else if (buyer && ESCROW_STATUSES.includes(order.status)) {
    banner = <Banner testID="order.banner" icon="shield-checkmark-outline" text={order.escrowReleaseAt
      ? `Paiement protégé, versé à ${sellerName} dans ${countdown(order.escrowReleaseAt, now).replace(/ /g, '\u00a0')}`
      : `Paiement protégé jusqu'à la réception`} />;
  } else if (!buyer && order.status !== 'CANCELLED' && order.status !== 'PAYMENT_PENDING' && order.status !== 'REFUNDED') {
    banner = <Banner testID="order.banner" icon="cash-outline" text={`${order.status === 'COMPLETED' ? 'Tu as reçu' : 'Tu reçois'} ${fcfa(order.sellerNet)} (commission ${percent(order.commissionRate)})`} />;
  }

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: space.lg, paddingTop: space.md }}>
        {banner}

        <View style={styles.head}>
          <Photo photo={order.listingPhoto} id={order.listingId} style={styles.thumb} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline" numberOfLines={2}>{order.listingTitle}</Text>
            <Text variant="callout" tone="dim">{buyer ? `Vendu par ${other?.username ?? '…'}` : `Acheté par ${order.buyerName}`}</Text>
            <Text variant="footnote" tone={order.status === 'DISPUTED' ? 'danger' : 'accent'}>{ORDER_STATUS_LABEL[order.status]}</Text>
          </View>
        </View>

        {order.status !== 'CANCELLED' && order.status !== 'PAYMENT_PENDING' && order.status !== 'REFUNDED' ? <StepTracker status={order.status} /> : null}

        {/* Main action */}
        {buyer && order.status === 'PAYMENT_PENDING' ? (
          <View style={{ gap: 8 }}>
            <Button title="Reprendre le paiement" onPress={() => router.push({ pathname: '/paiement/[listingId]', params: { listingId: order.listingId } })} testID="order.resume" />
            <Button title="Annuler la commande" kind="ghost" loading={busy === 'cancel'} onPress={cancel} />
          </View>
        ) : null}
        {buyer && order.status === 'SHIPPED' && order.handoffCode ? <CodeCard code={order.handoffCode} /> : null}
        {buyer && (order.status === 'AWAITING_SHIPMENT' || order.status === 'PAID') ? (
          <Card><Text variant="callout" tone="dim">{`${sellerName} prépare ta commande. Tu recevras ton code de retrait à l'expédition.`}</Text></Card>
        ) : null}
        {!buyer && order.status === 'AWAITING_SHIPMENT' ? <Button title="Marquer expédiée" icon="cube-outline" loading={busy === 'ship'} onPress={ship} testID="order.ship" /> : null}
        {!buyer && order.status === 'SHIPPED' ? (
          <Card style={{ gap: 14, alignItems: 'stretch' }}>
            <Text variant="headline" center>{`Code de retrait de ${order.buyerName || theRole('buyer', other?.sex)}`}</Text>
            <CodeEntry value={code} onChange={(v) => { setCode(v); setCodeError(null); }} error={!!codeError} />
            {codeError ? <Text variant="footnote" tone="danger" center>{codeError}</Text> : null}
            <Button title="Valider la remise" disabled={code.length !== 4} loading={busy === 'code'} onPress={handoff} testID="order.handoff" />
          </Card>
        ) : null}
        {buyer && (order.status === 'DELIVERED' || order.status === 'BUYER_VALIDATION') ? (
          <View style={{ gap: 8 }}>
            <Button title="Confirmation" loading={busy === 'confirm'} onPress={confirmReception} testID="order.confirm" />
            <Button title="Un problème ?" kind="ghost" onPress={() => router.push({ pathname: '/litige/[orderId]', params: { orderId: order.id } })} testID="order.problem" />
          </View>
        ) : null}
        {!buyer && (order.status === 'DELIVERED' || order.status === 'BUYER_VALIDATION') && order.escrowReleaseAt ? (
          <Card><Text variant="callout" tone="dim">{`Remis. Versement dans ${countdown(order.escrowReleaseAt, now)}, ou dès que ${order.buyerName} confirme.`}</Text></Card>
        ) : null}
        {order.status === 'DISPUTED' && order.dispute ? (
          <Card>
            <Text variant="headline">{DISPUTE_REASONS.find((r) => r.value === order.dispute!.reason)?.label ?? 'Litige'}</Text>
            {order.dispute.details ? <Text variant="body">{order.dispute.details}</Text> : null}
            {order.dispute.photos.length ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {order.dispute.photos.map((p, i) => <Photo key={i} photo={p} id={`${order.id}${i}`} style={styles.disputePhoto} />)}
              </View>
            ) : null}
            <Text variant="footnote" tone="dim">{`Ouvert le ${dateTime(order.dispute.openedAt)}, l'équipe ReFripe vous recontacte.`}</Text>
          </Card>
        ) : null}
        {buyer && order.status === 'COMPLETED' && !reviewed ? (
          <Button title={`Noter ${other?.username ?? theRole('seller', other?.sex)}`} icon="star-outline" kind="secondary" onPress={() => router.push({ pathname: '/avis/[orderId]', params: { orderId: order.id } })} testID="order.review" />
        ) : null}

        <Card>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Icon name={DELIVERY_ICON[order.delivery]} size={22} />
            <View style={{ flex: 1 }}>
              <Text variant="headline">{d?.label ?? deliveryLabel(order.delivery)}</Text>
              {order.deliveryAddress ? <Text variant="callout" testID="order.address">{order.deliveryAddress}</Text> : d?.detail ? <Text variant="footnote" tone="dim">{d.detail}</Text> : null}
            </View>
          </View>
        </Card>

        <Card>
          {buyer ? (
            <>
              <Line label="Article" value={fcfa(order.itemPrice)} />
              <Line label="Livraison" value={order.deliveryPayOnArrival ? 'À régler au coursier' : order.deliveryFee === 0 ? (order.delivery === 'yango' ? 'Offerte' : 'Gratuite') : fcfa(order.deliveryFee)} />
              <Line label={`Total (${paymentLabel(order.payment)})`} value={fcfa(orderTotal(order))} strong />
            </>
          ) : (
            <>
              <Line label="Prix de vente" value={fcfa(order.itemPrice)} />
              <Line label={`Commission ${percent(order.commissionRate)}`} value={`− ${fcfa(order.commissionAmount)}`} />
              <Line label="Tu reçois" value={fcfa(order.sellerNet)} strong tone="money" />
            </>
          )}
          {order.paymentReference ? <Line label="Référence" value={order.paymentReference} tone="dim" /> : null}
        </Card>

        <Button title={buyer ? `Écrire à ${other?.username ?? theRole('seller', other?.sex)}` : `Écrire à ${order.buyerName}`} icon="chatbubble-outline" kind="ghost" onPress={write} />

        <View style={{ gap: 8 }}>
          <Text variant="headline">Historique</Text>
          {[...order.history].reverse().map((h, i) => (
            <View key={i} style={styles.history}>
              <View style={[styles.histDot, { backgroundColor: i === 0 ? c.money : c.lineStrong }]} />
              <Text variant="callout" style={{ flex: 1 }}>{ORDER_STATUS_LABEL[h.status]}</Text>
              <Text variant="footnote" tone="dim">{dateTime(h.at)}</Text>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 64, height: 64, borderRadius: radius.md },
  disputePhoto: { width: 72, height: 72, borderRadius: radius.md },
  history: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  histDot: { width: 8, height: 8, borderRadius: 4 },
});
