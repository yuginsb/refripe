// Paiement: delivery (hand to hand or home, with the address) + mobile money → order PAYMENT_PENDING
// → guided payment (poll every 3 s) → receipt. Plain sections, no boxes.
import * as WebBrowser from 'expo-web-browser';
import { Stack, useRouter } from 'expo-router';
import { useRouteParams } from '@/lib/routeRef';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View, Platform } from 'react-native';

import { repo } from '@/api';
import type { DeliveryMethod, Listing, Order, PaymentMethod, PaymentSession } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { DELIVERY, homeDeliveryTerms, itemTypeLabel, paymentLabel, paymentsFor } from '@/lib/catalog';
import { buyerFee, fcfa } from '@/lib/money';
import { confirm } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Button, EmptyState, ErrorState, Field, Group, Icon, Loading, PhoneField, Photo, Screen, Text } from '@/ui';

import { Banner, Card, Line, RadioRow } from './components';
import { acceptedAmount, normalizePhone, orderTotal, reservedLabel, sortedDelivery } from './logic';
import { orderRef, shortRef } from '@/lib/ref';

type Phase = { kind: 'form' } | { kind: 'pending'; order: Order; session: PaymentSession } | { kind: 'done'; order: Order };

export function PaymentScreen() {
  const { listingId } = useRouteParams<{ listingId: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const { config, profile } = useSession();
  const [listing, setListing] = useState<Listing | null>(null);
  const [price, setPrice] = useState<number>(0);
  const [needsPhone, setNeedsPhone] = useState(false);
  const [existing, setExisting] = useState<Order | null>(null);
  const [delivery, setDelivery] = useState<DeliveryMethod | null>(null);
  const payments = paymentsFor(profile?.country, config?.paymentNetworkChoice ?? false);
  const [picked, setPayment] = useState<PaymentMethod | null>(null);
  // A method that is offered (the settings may arrive after the first render).
  const payment: PaymentMethod = picked && payments.some((p) => p.value === picked) ? picked : (payments[0]?.value ?? 'mobile_money');
  // Home delivery address: the saved one is shown with « Modifier »; otherwise a field.
  const [address, setAddress] = useState('');
  const [savedAddress, setSavedAddress] = useState('');
  const [editAddress, setEditAddress] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'form' });
  // Frais de protection for this price (0 when a referral perk applies); the server recomputes at order time.
  const [quote, setQuote] = useState<{ buyerFee: number; waived: boolean } | null>(null);
  const fees = config!.deliveryFees;

  useEffect(() => {
    (async () => {
      try {
        const [l, thread, hasPhone, mine, details] = await Promise.all([
          repo.listing(listingId), repo.offerThread(listingId), repo.hasPaymentPhone(), repo.orders('buyer'),
          repo.details().catch(() => null),
        ]);
        const saved = details?.deliveryAddress?.trim() ?? '';
        setSavedAddress(saved); setAddress(saved);
        setListing(l);
        const agreed = acceptedAmount(thread);
        setPrice(Math.min(agreed ?? l.price, l.price));
        setNeedsPhone(!hasPhone);
        setDelivery(sortedDelivery(l.deliveryMethods, fees)[0] ?? null);
        const pending = mine.find((o) => o.listingId === listingId && o.status === 'PAYMENT_PENDING') ?? null;
        setExisting(pending);
        if (pending) { setDelivery(pending.delivery); setPayment(pending.payment); if (pending.deliveryAddress) setAddress(pending.deliveryAddress); }
      } catch (e) { setError(e); }
    })();
  }, [listingId, fees]);

  // Poll the order every 3 s until the payment is confirmed.
  const pendingId = phase.kind === 'pending' ? phase.order.id : null;
  useEffect(() => {
    if (!pendingId) return;
    const t = setInterval(async () => {
      try {
        const o = await repo.order(pendingId);
        if (o.status === 'CANCELLED') { clearInterval(t); setPhase({ kind: 'form' }); setSubmitError('Paiement annulé. Réessayez.'); }
        else if (o.status !== 'PAYMENT_PENDING') { clearInterval(t); setPhase({ kind: 'done', order: o }); }
      } catch { /* keep polling */ }
    }, 3000);
    return () => clearInterval(t);
  }, [pendingId]);

  const sellerId = listing?.sellerId;
  useEffect(() => {
    if (!sellerId || !price) return;
    let live = true;
    repo.quoteBuyerFee(sellerId, price)
      .then((q) => { if (live) setQuote(q); })
      .catch(() => { if (live) setQuote(null); });
    return () => { live = false; };
  }, [sellerId, price]);

  const openProvider = useCallback(async (s: PaymentSession) => {
    // Site : on part sur la page du prestataire dans le même onglet (pas de fenêtre bloquée sur téléphone) ;
    // il nous renvoie sur la commande (…/commande/<ref>?payment=success|error).
    if (s.checkoutUrl && Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign(s.checkoutUrl);
    // Appli : fenêtre de paiement sécurisée, fermée toute seule quand la page de retour rouvre l'appli
    // (refripe://…) ; l'écran attend ensuite la confirmation (vérification toutes les 3 s).
    else if (s.checkoutUrl) await WebBrowser.openAuthSessionAsync(s.checkoutUrl, 'refripe://').catch(() => Linking.openURL(s.checkoutUrl!));
    else if (s.ussdCode) await Linking.openURL(`tel:${encodeURIComponent(s.ussdCode)}`).catch(() => {});
  }, []);

  if (error) return <Screen edges={[]}><ErrorState error={error} /></Screen>;
  if (!listing || !delivery) return <Screen edges={[]}><Loading /></Screen>;

  // Home delivery: terms set by the seller (offered, fixed fee, or paid to the courier on arrival).
  const homeTerms = listing ? homeDeliveryTerms(listing, fees.yango ?? 0) : null;
  const feeOf = (m: DeliveryMethod) => (m === 'yango' && homeTerms ? homeTerms.amount : fees[m] ?? 0);
  const feeText = (m: DeliveryMethod) => {
    if (m === 'yango' && homeTerms?.onArrival) return 'Au coursier';
    const f = feeOf(m);
    return f === 0 ? (m === 'yango' ? 'Offerte' : 'Gratuit') : fcfa(f);
  };
  const fee = feeOf(delivery);
  const protection = existing ? { buyerFee: existing.buyerFee, waived: !!existing.buyerFeeWaived } : quote;
  const protectionFee = protection?.buyerFee ?? (config ? buyerFee(price, config.buyerFeeRate, config.buyerFeeMin) : 0);
  const total = price + fee + protectionFee;
  const provider = paymentLabel(payment);

  const home = delivery === 'yango';
  const showAddressField = home && (editAddress || !savedAddress);

  const submit = async () => {
    setSubmitError(null);
    if (home && address.trim().length < 5) { setAddressError('Indiquez votre adresse : commune, quartier, repère'); setEditAddress(true); return; }
    setAddressError(null);
    if (needsPhone) {
      const p = /^0\d{9}$/.test(phone) ? normalizePhone(phone, 'Abidjan') : null;
      if (!p) { setPhoneError('Numéro ivoirien à 10 chiffres commençant par 0 (ex. 07 07 07 07 07)'); return; }
      setPhoneError(null);
    }
    if (!(await confirm('Confirmer le paiement ?',
      `Vous allez payer ${fcfa(total)} avec ${provider} pour « ${listing!.title} ». ReFripe garde le paiement et ne paie le vendeur qu’après votre confirmation de réception.`,
      'Payer'))) return;
    setBusy(true);
    try {
      if (needsPhone) { await repo.setPaymentPhone(normalizePhone(phone, 'Abidjan')!); setNeedsPhone(false); }
      let order = existing;
      if (order && (order.delivery !== delivery || order.payment !== payment || (home && (order.deliveryAddress ?? '') !== address.trim()))) {
        await repo.advanceOrder(order.id, 'CANCELLED');
        order = null;
      }
      if (!order) order = await repo.createOrder(listing.id, delivery, payment, home ? address.trim() : undefined);
      if (home && address.trim() !== savedAddress) {
        await repo.saveDeliveryAddress(address.trim()).catch(() => {});
        setSavedAddress(address.trim()); setEditAddress(false);
      }
      setExisting(order);
      let session;
      try {
        session = await repo.startPayment(order.id);
      } catch (e) {
        // Payment could not start: cancel the order at once so the article is free again
        // (otherwise it stays reserved until the unpaid-order clean-up).
        await repo.advanceOrder(order.id, 'CANCELLED').catch(() => {});
        setExisting(null);
        throw e;
      }
      setPhase({ kind: 'pending', order, session });
      if (session.checkoutUrl) void openProvider(session);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Réessayez dans un instant.');
    } finally { setBusy(false); }
  };

  if (phase.kind === 'pending') {
    const { session, order } = phase;
    return (
      <Screen edges={['bottom']} bottom={session.checkoutUrl || session.ussdCode ? (
        <Button title={session.checkoutUrl ? 'Ouvrir la page de paiement' : `Composer ${session.ussdCode}`} onPress={() => openProvider(session)} testID="pay.open" />
      ) : undefined}>
        <Stack.Screen options={{ title: 'Paiement', headerBackVisible: false, headerLeft: () => null }} />
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: space.xxl }} testID="pay.pending">
          {session.sandbox ? (
            <View style={[styles.sandbox, { backgroundColor: c.blueTint }]}><Text variant="caption" tone="blue">Paiement test</Text></View>
          ) : null}
          <Text variant="title" center>Validez votre paiement</Text>
          <Text variant="priceLarge">{fcfa(session.amount)}</Text>
          {session.maskedPhone ? <Text variant="callout" tone="dim">Sur le {session.maskedPhone}</Text> : null}
        </View>
        <Card>
          <Step done label={reservedLabel(listing.itemType, itemTypeLabel(listing.itemType))} />
          <Step active label="En attente du paiement…" />
          <Step label="Reçu" />
        </Card>
        {session.ussdCode && !session.checkoutUrl ? <Text variant="callout" tone="dim" center style={{ marginTop: space.lg }}>Ou composez {session.ussdCode} sur votre téléphone.</Text> : null}
        <Text variant="footnote" tone="dim" center style={{ marginTop: space.lg }}>Commande {orderRef(order.id)}</Text>
      </Screen>
    );
  }

  if (phase.kind === 'done') {
    const o = phase.order;
    return (
      <Screen edges={['bottom']} bottom={
        <Button title="Suivre ma commande" testID="pay.track" onPress={() => router.replace({ pathname: '/commande/[id]', params: { id: shortRef(o.id) } })} />
      }>
        <Stack.Screen options={{ title: 'Reçu', headerBackVisible: false, headerLeft: () => null }} />
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: space.xxl }} testID="pay.receipt">
          <View style={styles.check}><Icon name="checkmark-circle-outline" size={56} color={c.money} /></View>
          <Text variant="title" center>Paiement reçu</Text>
          <Text variant="priceLarge">{fcfa(orderTotal(o))}</Text>
        </View>
        <Card>
          <Line label="Article" value={o.listingTitle.length > 26 ? `${o.listingTitle.slice(0, 25)}…` : o.listingTitle} />
          <Line label="Payé avec" value={paymentLabel(o.payment)} />
          <Line label="Référence" value={orderRef(o.id)} />
        </Card>
        <View style={{ marginTop: space.lg }}><Banner icon="shield-checkmark-outline" text="Paiement protégé jusqu'à la réception" /></View>
      </Screen>
    );
  }

  const heldForOther = !!listing.reservedFor && listing.reservedFor !== profile?.id && !!listing.reservedUntil && new Date(listing.reservedUntil) > new Date();
  if (!existing && (listing.status !== 'active' || heldForOther)) {
    return <Screen edges={[]}><EmptyState icon="lock-closed-outline" title="Plus disponible" message={heldForOther ? 'Réservé pour une autre personne.' : 'Cet article est réservé ou vendu.'} /></Screen>;
  }
  const methods = sortedDelivery(listing.deliveryMethods, fees);
  return (
    <Screen edges={['bottom']} bottom={
      <View style={{ gap: 8 }}>
        {submitError ? <Text variant="footnote" tone="danger" center>{submitError}</Text> : null}
        <Button title={`Payer ${fcfa(total)}`} onPress={submit} loading={busy} testID="pay.submit" />
      </View>
    }>
      <View style={[styles.article, { borderBottomColor: c.line }]}>
        <Photo photo={listing.photos[0]} id={listing.id} style={styles.thumb} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" numberOfLines={2}>{listing.title}</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'baseline' }}>
            <Text variant="price">{fcfa(price)}</Text>
            {price < listing.price ? <Text variant="footnote" tone="dim" style={{ textDecorationLine: 'line-through' }}>{fcfa(listing.price)}</Text> : null}
          </View>
          {price < listing.price ? <Text variant="footnote" tone="money">Offre acceptée</Text> : null}
        </View>
      </View>

      <View style={{ gap: space.xl, marginTop: space.lg }}>
        <Group title="Livraison">
          {methods.map((m, i) => {
            const d = DELIVERY.find((x) => x.value === m);
            const sub = m === 'yango' && homeTerms?.onArrival ? 'Prix selon l’adresse, payé au coursier à l’arrivée' : d?.detail;
            return <RadioRow key={m} testID={`pay.delivery.${m}`} title={d?.label ?? m} subtitle={sub} value={feeText(m)} selected={delivery === m} onPress={() => setDelivery(m)} last={i === methods.length - 1} />;
          })}
        </Group>

        {home ? (
          showAddressField ? (
            <Field
              testID="pay.address"
              label="Adresse de livraison"
              value={address}
              onChangeText={(t) => { setAddress(t); setAddressError(null); }}
              placeholder="Commune, quartier, rue, repère (ex. Cocody Angré, près de la pharmacie)"
              multiline
              maxLength={300}
              autoComplete="street-address"
              hint="Gardée pour vos prochains achats, modifiable à tout moment."
              error={addressError}
            />
          ) : (
            <View style={styles.addressRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="subheadline" tone="dim">Livrer à</Text>
                <Text variant="body" testID="pay.addressSaved">{address}</Text>
              </View>
              <Pressable testID="pay.addressEdit" accessibilityRole="button" hitSlop={8} onPress={() => setEditAddress(true)}>
                <Text variant="callout" tone="accent" style={{ fontFamily: fonts.medium }}>Modifier</Text>
              </Pressable>
            </View>
          )
        ) : null}

        {/* The buyer's network, only when Jèko collects (sent to it, kept on the order); SasPay asks on its page. */}
        {payments.length > 1 ? (
          <Group title="Payer avec">
            {payments.map((p, i) => (
              <RadioRow key={p.value} testID={`pay.method.${p.value}`} title={p.label} selected={payment === p.value} onPress={() => setPayment(p.value)} last={i === payments.length - 1} />
            ))}
          </Group>
        ) : null}

        {needsPhone ? (
          <PhoneField
            testID="pay.phone"
            label={`Votre numéro ${provider}`}
            value={phone}
            onChange={(d) => { setPhone(d); setPhoneError(null); }}
            error={phoneError}
          />
        ) : null}

        <Card>
          <Line label="Article" value={fcfa(price)} />
          <Line label="Livraison" value={home && homeTerms?.onArrival ? 'À régler au coursier' : fee === 0 ? (home ? 'Offerte' : 'Gratuite') : fcfa(fee)} />
          {protectionFee > 0 || protection?.waived ? (
            <Line label="Frais de protection" value={protection?.waived ? 'Offerts (parrainage)' : fcfa(protectionFee)} />
          ) : null}
          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
          <Line label="Total" value={fcfa(total)} strong />
        </Card>

        <Banner icon="shield-checkmark-outline" text="Paiement protégé jusqu'à la réception" />
      </View>
    </Screen>
  );
}

function Step({ label, done, active }: { label: string; done?: boolean; active?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 }}>
      <View style={{ width: 24, alignItems: 'center' }}>
        {done ? <Icon name="checkmark-circle" size={22} color={c.money} /> : active ? <ActivityIndicator color={c.accentText} /> : <Icon name="ellipse-outline" size={20} color={c.textDim} />}
      </View>
      <Text variant="body" tone={done || active ? 'default' : 'dim'} style={active ? { fontFamily: fonts.semibold } : undefined}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  article: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: space.lg, borderBottomWidth: StyleSheet.hairlineWidth },
  thumb: { width: 64, height: 64, borderRadius: radius.md },
  sandbox: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  check: { alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 2 },
});
