// Paiement: delivery + Wave / Orange Money → order PAYMENT_PENDING → guided payment (poll every 3 s) → receipt.
import * as WebBrowser from 'expo-web-browser';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { DeliveryMethod, Listing, Order, PaymentMethod, PaymentSession } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { DELIVERY, itemTypeLabel, paymentLabel, PAYMENTS } from '@/lib/catalog';
import { fcfa } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Button, EmptyState, ErrorState, Field, Group, Icon, Loading, Photo, Screen, Text } from '@/ui';

import { Banner, Card, Line, RadioRow } from './components';
import { acceptedAmount, normalizePhone, orderTotal, reservedLabel, sortedDelivery } from './logic';

type Phase = { kind: 'form' } | { kind: 'pending'; order: Order; session: PaymentSession } | { kind: 'done'; order: Order };

export function PaymentScreen() {
  const { listingId } = useLocalSearchParams<{ listingId: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const { config, profile } = useSession();
  const [listing, setListing] = useState<Listing | null>(null);
  const [price, setPrice] = useState<number>(0);
  const [needsPhone, setNeedsPhone] = useState(false);
  const [existing, setExisting] = useState<Order | null>(null);
  const [delivery, setDelivery] = useState<DeliveryMethod | null>(null);
  const [payment, setPayment] = useState<PaymentMethod>('wave');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'form' });
  const fees = config!.deliveryFees;

  useEffect(() => {
    (async () => {
      try {
        const [l, thread, hasPhone, mine] = await Promise.all([
          repo.listing(listingId), repo.offerThread(listingId), repo.hasPaymentPhone(), repo.orders('buyer'),
        ]);
        setListing(l);
        const agreed = acceptedAmount(thread);
        setPrice(Math.min(agreed ?? l.price, l.price));
        setNeedsPhone(!hasPhone);
        setDelivery(sortedDelivery(l.deliveryMethods, fees)[0] ?? null);
        const pending = mine.find((o) => o.listingId === listingId && o.status === 'PAYMENT_PENDING') ?? null;
        setExisting(pending);
        if (pending) { setDelivery(pending.delivery); setPayment(pending.payment); }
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
        if (o.status === 'CANCELLED') { clearInterval(t); setPhase({ kind: 'form' }); setSubmitError('Paiement annulé. Réessaie.'); }
        else if (o.status !== 'PAYMENT_PENDING') { clearInterval(t); setPhase({ kind: 'done', order: o }); }
      } catch { /* keep polling */ }
    }, 3000);
    return () => clearInterval(t);
  }, [pendingId]);

  const openProvider = useCallback(async (s: PaymentSession) => {
    if (s.checkoutUrl) await WebBrowser.openBrowserAsync(s.checkoutUrl).catch(() => Linking.openURL(s.checkoutUrl!));
    else if (s.ussdCode) await Linking.openURL(`tel:${encodeURIComponent(s.ussdCode)}`).catch(() => {});
  }, []);

  if (error) return <Screen edges={[]}><ErrorState error={error} /></Screen>;
  if (!listing || !delivery) return <Screen edges={[]}><Loading /></Screen>;

  const fee = fees[delivery] ?? 0;
  const total = price + fee;
  const provider = paymentLabel(payment);

  const submit = async () => {
    setSubmitError(null);
    if (needsPhone) {
      const p = normalizePhone(phone, profile?.city ?? 'Abidjan');
      if (!p) { setPhoneError('Numéro invalide'); return; }
      setPhoneError(null);
    }
    setBusy(true);
    try {
      if (needsPhone) { await repo.setPaymentPhone(normalizePhone(phone, profile?.city ?? 'Abidjan')!); setNeedsPhone(false); }
      let order = existing;
      if (order && (order.delivery !== delivery || order.payment !== payment)) {
        await repo.advanceOrder(order.id, 'CANCELLED');
        order = null;
      }
      if (!order) order = await repo.createOrder(listing.id, delivery, payment);
      setExisting(order);
      const session = await repo.startPayment(order.id);
      setPhase({ kind: 'pending', order, session });
      if (session.checkoutUrl) void openProvider(session);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Réessaie dans un instant.');
    } finally { setBusy(false); }
  };

  if (phase.kind === 'pending') {
    const { session, order } = phase;
    const name = paymentLabel(session.method);
    return (
      <Screen edges={['bottom']} bottom={session.checkoutUrl || session.ussdCode ? (
        <Button title={session.checkoutUrl ? `Ouvrir ${name}` : `Composer ${session.ussdCode}`} onPress={() => openProvider(session)} testID="pay.open" />
      ) : undefined}>
        <Stack.Screen options={{ title: 'Paiement', headerBackVisible: false, headerLeft: () => null }} />
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: space.xxl }} testID="pay.pending">
          {session.sandbox ? (
            <View style={[styles.sandbox, { backgroundColor: c.blueTint }]}><Text variant="caption" tone="blue">Paiement test</Text></View>
          ) : null}
          <Text variant="title" center>Valide dans {name}</Text>
          <Text variant="priceLarge">{fcfa(session.amount)}</Text>
          {session.maskedPhone ? <Text variant="callout" tone="dim">Sur le {session.maskedPhone}</Text> : null}
        </View>
        <Card>
          <Step done label={reservedLabel(listing.itemType, itemTypeLabel(listing.itemType))} />
          <Step active label={`En attente de ${name}…`} />
          <Step label="Reçu" />
        </Card>
        {session.ussdCode && !session.checkoutUrl ? <Text variant="callout" tone="dim" center style={{ marginTop: space.lg }}>Ou compose {session.ussdCode} sur ton téléphone.</Text> : null}
        <Text variant="footnote" tone="dim" center style={{ marginTop: space.lg }}>Commande n° {order.id.slice(0, 8).toUpperCase()}</Text>
      </Screen>
    );
  }

  if (phase.kind === 'done') {
    const o = phase.order;
    return (
      <Screen edges={['bottom']} bottom={
        <Button title="Suivre ma commande" testID="pay.track" onPress={() => router.replace({ pathname: '/commande/[id]', params: { id: o.id } })} />
      }>
        <Stack.Screen options={{ title: 'Reçu', headerBackVisible: false, headerLeft: () => null }} />
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: space.xxl }} testID="pay.receipt">
          <View style={[styles.check, { backgroundColor: c.moneyTint }]}><Icon name="checkmark" size={36} color={c.money} /></View>
          <Text variant="title" center>Paiement reçu</Text>
          <Text variant="priceLarge">{fcfa(orderTotal(o))}</Text>
        </View>
        <Card>
          <Line label="Article" value={o.listingTitle.length > 26 ? `${o.listingTitle.slice(0, 25)}…` : o.listingTitle} />
          <Line label="Payé avec" value={paymentLabel(o.payment)} />
          {o.paymentReference ? <Line label="Référence" value={o.paymentReference} /> : null}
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
        <Button title={`Payer ${fcfa(total)} avec ${provider}`} onPress={submit} loading={busy} testID="pay.submit" />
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
        <Group title="Remise">
          {methods.map((m, i) => {
            const d = DELIVERY.find((x) => x.value === m)!;
            const f = fees[m] ?? 0;
            return <RadioRow key={m} testID={`pay.delivery.${m}`} title={d.label} subtitle={d.detail} value={f === 0 ? 'Gratuit' : fcfa(f)} selected={delivery === m} onPress={() => setDelivery(m)} last={i === methods.length - 1} />;
          })}
        </Group>

        <Group title="Payer avec">
          {PAYMENTS.map((p, i) => (
            <RadioRow key={p.value} testID={`pay.method.${p.value}`} title={p.label} icon={p.value === 'wave' ? 'water-outline' : 'phone-portrait-outline'} selected={payment === p.value} onPress={() => setPayment(p.value)} last={i === PAYMENTS.length - 1} />
          ))}
        </Group>

        {needsPhone ? (
          <Field
            testID="pay.phone"
            label={`Numéro ${provider}`}
            value={phone}
            onChangeText={(t) => { setPhone(t); setPhoneError(null); }}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder={profile?.city === 'Dakar' ? '+221 77 123 45 67' : '+225 07 07 07 07 07'}
            error={phoneError}
          />
        ) : null}

        <Card>
          <Line label="Article" value={fcfa(price)} />
          <Line label="Remise" value={fee === 0 ? 'Gratuit' : fcfa(fee)} />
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
  check: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
});
