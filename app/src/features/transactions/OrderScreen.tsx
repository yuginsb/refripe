// Commande: protected-payment banner, step tracker, delivery, « J'ai reçu l'article » (buyer) /
// « Article remis » (seller), dispute, review, history. No hand-off code.
import { useFocusEffect, useRouter } from 'expo-router';
import { useRouteParams } from '@/lib/routeRef';
import { useCallback, useEffect, useRef, useState } from 'react';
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

import { Banner, Card, Line, StepTracker, useNow } from './components';
import { dateTime, ESCROW_STATUSES, orderTotal, percent } from './logic';
import { orderRef, shortRef } from '@/lib/ref';
import { canPrintReceipt, printReceipt } from './receipt';

const LIVE: Order['status'][] = ['PAYMENT_PENDING', 'PAID', 'AWAITING_SHIPMENT', 'SHIPPED'];
const DELIVERY_ICON = { main_propre: 'people-outline', relais: 'storefront-outline', yango: 'bicycle-outline' } as const;

export function OrderScreen() {
  const { id, payment: returned } = useRouteParams<{ id: string; payment?: string }>();
  const router = useRouter();
  const toast = useToast();
  const { c } = useTheme();
  const { userId: me } = useSession();
  const now = useNow();
  const [order, setOrder] = useState<Order | null>(null);
  const [other, setOther] = useState<Profile | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState<unknown>(null);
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

  // Retour du paiement en ligne (Jèko : …/commande/<ref>?payment=success|error) : on demande une fois au
  // serveur où en est la session (un échec n'envoie pas de notification, un succès peut arriver en retard).
  const checked = useRef(false);
  const pendingReturn = !!returned && !!order && order.buyerId === me && order.status === 'PAYMENT_PENDING';
  useEffect(() => {
    if (!pendingReturn || checked.current || !order) return;
    checked.current = true;
    repo.startPayment(order.id).catch(() => {}).finally(() => { void load(); });
  }, [pendingReturn, order, load]);

  // Retour réussi du paiement : un message une fois que le serveur a confirmé (tout de suite, ou après
  // la vérification ci-dessus).
  const paidNow = !!returned && returned !== 'error' && !!order && order.buyerId === me && order.status !== 'PAYMENT_PENDING'
    && order.status !== 'CANCELLED';
  const toasted = useRef(false);
  useEffect(() => {
    if (!paidNow || toasted.current) return;
    toasted.current = true;
    toast('Paiement confirmé');
  }, [paidNow, toast]);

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
    if (!(await confirm('Vous avez l’article en main ?', `Vérifiez qu’il correspond à l’annonce. ${cap(sellerName)} sera ${agree('payé', other?.sex)} tout de suite.`, 'Oui, reçu'))) return;
    await run('confirm', () => repo.confirmReceived(order.id), 'Merci !');
    // Straight to the review while the purchase is fresh.
    router.push({ pathname: '/avis/[orderId]', params: { orderId: shortRef(order.id) } });
  };
  const courier = order.delivery === 'yango';
  const handOver = async () => {
    const who = order.buyerName || cap(theRole('buyer', other?.sex));
    if (!(await confirm(courier ? 'Article confié au coursier ?' : 'Article remis ?',
      `${who} va recevoir une notification et aura 72 h pour confirmer la réception ou signaler un problème. Sans réponse, vous recevez votre argent.`,
      'Confirmer'))) return;
    await run('handover', () => repo.markHandedOver(order.id), 'Remise enregistrée');
  };
  const cancel = async () => {
    if (!(await confirm('Annuler la commande ?', "L'article sera remis en vente.", 'Annuler la commande', true))) return;
    await run('cancel', () => repo.advanceOrder(order.id, 'CANCELLED'));
  };
  const unavailable = async () => {
    if (!(await confirm('Article plus disponible ?',
      `La commande sera annulée et ${order.buyerName || "l'acheteur"} remboursé en entier. L'annonce sera retirée.`,
      'Annuler et rembourser', true))) return;
    await run('unavailable', () => repo.cancelUnavailable(order.id), 'Commande annulée, remboursement en cours');
  };
  const write = async () => {
    try {
      const conv = await repo.conversationWith(buyer ? order.sellerId : order.buyerId, order.listingId);
      router.push({ pathname: '/conversation/[id]', params: { id: shortRef(conv.id) } });
    } catch (e) { notify('Oups', e instanceof Error ? e.message : undefined); }
  };

  let banner = null;
  if (order.status === 'DISPUTED') banner = <Banner tone="danger" icon="alert-circle-outline" text="Litige en cours : versement suspendu" />;
  else if (buyer && ESCROW_STATUSES.includes(order.status)) {
    banner = <Banner testID="order.banner" icon="shield-checkmark-outline" text={order.escrowReleaseAt
      ? `Paiement protégé, versé à ${sellerName} dans ${countdown(order.escrowReleaseAt, now).replace(/ /g, '\u00a0')}`
      : `Paiement protégé jusqu'à la réception`} />;
  } else if (!buyer && order.status !== 'CANCELLED' && order.status !== 'PAYMENT_PENDING' && order.status !== 'REFUNDED') {
    banner = <Banner testID="order.banner" icon="cash-outline" text={`${order.status === 'COMPLETED' ? 'Vous avez reçu' : 'Vous recevez'} ${fcfa(order.sellerNet)}${order.commissionRate > 0 ? ` (commission ${percent(order.commissionRate)})` : ', sans commission'}`} />;
  }

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: space.lg, paddingTop: space.md }}>
        {paidNow ? (
          <Card>
            <View testID="order.paid" style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <Icon name="checkmark-circle" size={26} color={c.money} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="headline">Paiement confirmé</Text>
                <Text variant="callout" tone="dim">{`Vos ${fcfa(orderTotal(order))} sont protégés jusqu’à la réception. Votre reçu vous a été envoyé par e-mail.`}</Text>
              </View>
            </View>
          </Card>
        ) : null}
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
            {returned ? (
              <Card><Text variant="callout" tone="dim">{returned === 'error'
                ? 'Le paiement n’a pas abouti : aucun montant n’a été prélevé. Vous pouvez réessayer.'
                : 'Paiement reçu, vérification en cours… Cette page se met à jour toute seule.'}</Text></Card>
            ) : null}
            <Button title="Reprendre le paiement" onPress={() => router.push({ pathname: '/paiement/[listingId]', params: { listingId: shortRef(order.listingId) } })} testID="order.resume" />
            <Button title="Annuler la commande" kind="ghost" loading={busy === 'cancel'} onPress={cancel} />
          </View>
        ) : null}
        {buyer && ['PAID', 'AWAITING_SHIPMENT', 'SHIPPED'].includes(order.status) ? (
          <View style={{ gap: 8 }}>
            <Card><Text variant="callout" tone="dim">{courier
              ? `${sellerName} prépare la livraison. Quand le coursier vous apporte l’article, vérifiez-le puis appuyez sur « J’ai reçu l’article ».`
              : `Fixez le rendez-vous avec ${sellerName} par la messagerie. Sur place, vérifiez l’article puis appuyez sur « J’ai reçu l’article ».`}</Text></Card>
            <Button title="J’ai reçu l’article" icon="checkmark-circle-outline" loading={busy === 'confirm'} onPress={confirmReception} testID="order.confirm" />
          </View>
        ) : null}
        {!buyer && (order.status === 'AWAITING_SHIPMENT' || order.status === 'SHIPPED') ? (
          <View style={{ gap: 8 }}>
            <Card><Text variant="callout" tone="dim">{courier
              ? `Confiez l’article au coursier, puis appuyez sur « Article confié au coursier ». ${order.buyerName || cap(theRole('buyer', other?.sex))} confirmera la réception.`
              : `Remettez l’article en main propre. ${order.buyerName || cap(theRole('buyer', other?.sex))} peut confirmer sur place ; sinon, déclarez la remise ici.`}</Text></Card>
            <Button title={courier ? 'Article confié au coursier' : 'Article remis'} icon="cube-outline" kind="secondary" loading={busy === 'handover'} onPress={handOver} testID="order.handover" />
            {order.status === 'AWAITING_SHIPMENT' ? (
              <Button title="Article plus disponible" kind="ghost" loading={busy === 'unavailable'} onPress={unavailable} testID="order.unavailable" />
            ) : null}
          </View>
        ) : null}
        {buyer && (order.status === 'DELIVERED' || order.status === 'BUYER_VALIDATION') ? (
          <View style={{ gap: 8 }}>
            <Card><Text variant="callout" tone="dim">{`${cap(sellerName)} indique vous avoir remis l’article. Tout est OK ?${order.escrowReleaseAt ? ` Sans réponse, ${other?.sex === 'f' ? 'elle' : 'il'} sera ${agree('payé', other?.sex)} dans ${countdown(order.escrowReleaseAt, now)}.` : ''}`}</Text></Card>
            <Button title="J’ai reçu l’article" icon="checkmark-circle-outline" loading={busy === 'confirm'} onPress={confirmReception} testID="order.confirm" />
            <Button title="Un problème ?" kind="ghost" onPress={() => router.push({ pathname: '/litige/[orderId]', params: { orderId: shortRef(order.id) } })} testID="order.problem" />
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
          <Button title={`Noter ${other?.username ?? theRole('seller', other?.sex)}`} icon="star-outline" kind="secondary" onPress={() => router.push({ pathname: '/avis/[orderId]', params: { orderId: shortRef(order.id) } })} testID="order.review" />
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
              {order.buyerFee > 0 || order.buyerFeeWaived ? (
                <Line label="Frais de protection" value={order.buyerFeeWaived ? 'Offerts (parrainage)' : fcfa(order.buyerFee)} />
              ) : null}
              <Line label={`Total (${paymentLabel(order.payment)})`} value={fcfa(orderTotal(order))} strong />
            </>
          ) : (
            <>
              <Line label="Prix de vente" value={fcfa(order.itemPrice)} />
              {order.commissionWaived ? (
                <Line label="Commission" value="Offerte (parrainage)" />
              ) : (
                <Line label={`Commission ${percent(order.commissionRate)}`} value={`− ${fcfa(order.commissionAmount)}`} />
              )}
              <Line label="Vous recevez" value={fcfa(order.sellerNet)} strong tone="money" />
            </>
          )}
          <Line label="Référence" value={orderRef(order.id)} />
          {canPrintReceipt(order) ? (
            <Button title={buyer ? 'Reçu de paiement' : 'Relevé de vente'} icon="document-text-outline" kind="ghost"
              onPress={() => printReceipt(order, buyer)} testID="order.receipt" />
          ) : null}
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
