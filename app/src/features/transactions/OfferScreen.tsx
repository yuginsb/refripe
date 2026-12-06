// "Faire une offre" modal (buyer), also used by the seller to counter (param threadId).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Listing, OfferThread } from '@/api/types';
import { fcfa, parseFcfa } from '@/lib/money';
import { radius, space } from '@/theme/tokens';
import { Button, Chip, ErrorState, Field, Loading, Photo, Screen, Text, useToast } from '@/ui';

import { buyerOfferCount, lastRound, MAX_OFFERS, quickAmounts } from './logic';

export function OfferScreen() {
  const { listingId, threadId } = useLocalSearchParams<{ listingId: string; threadId?: string }>();
  const router = useRouter();
  const toast = useToast();
  const counter = !!threadId;
  const [listing, setListing] = useState<Listing | null>(null);
  const [thread, setThread] = useState<OfferThread | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const l = await repo.listing(listingId);
        setListing(l);
        if (counter) {
          const all = await repo.offerThreads('seller');
          setThread(all.find((t) => t.id === threadId) ?? null);
        } else setThread(await repo.offerThread(listingId));
      } catch (e) { setError(e); }
    })();
  }, [listingId, threadId, counter]);

  if (error) return <Screen edges={[]}><ErrorState error={error} /></Screen>;
  if (!listing) return <Screen edges={[]}><Loading /></Screen>;

  const amount = parseFcfa(text);
  const n = buyerOfferCount(thread) + 1;
  const last = lastRound(thread);
  const floor = counter ? last?.amount ?? 0 : thread ? Math.max(...thread.rounds.filter((r) => r.by === 'buyer').map((r) => r.amount)) : 0;
  const valid = amount !== null && amount > floor && amount < listing.price;

  const submit = async () => {
    if (amount === null) return setFormError('Indique un montant.');
    if (amount >= listing.price) return setFormError(`Moins que ${fcfa(listing.price)}.`);
    if (amount <= floor) return setFormError(`Plus que ${fcfa(floor)}.`);
    setSending(true);
    setFormError(null);
    try {
      if (counter && thread) {
        await repo.respondToOffer(thread.id, 'counter', amount);
        toast('Contre-offre envoyée');
        router.back();
      } else {
        await repo.makeOffer(listing.id, amount);
        toast('Offre envoyée');
        const conv = await repo.conversationWith(listing.sellerId, listing.id);
        router.dismissTo({ pathname: '/conversation/[id]', params: { id: conv.id } });
      }
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Réessaie.');
    } finally { setSending(false); }
  };

  return (
    <Screen edges={['bottom']} bottom={
      <Button title={counter ? 'Envoyer la contre-offre' : "Envoyer l'offre"} onPress={submit} loading={sending} disabled={!valid} testID="offer.send" />
    }>
      <Stack.Screen options={{ title: counter ? 'Contre-offre' : 'Faire une offre' }} />
      <View style={styles.summary}>
        <Photo photo={listing.photos[0]} id={listing.id} style={styles.thumb} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" numberOfLines={2}>{listing.title}</Text>
          <Text variant="price">{fcfa(listing.price)}</Text>
        </View>
      </View>
      {last && !counter ? (
        <Text variant="callout" tone="dim" style={{ marginBottom: space.md }}>
          {last.by === 'seller' ? `Contre-offre de la vendeuse : ${fcfa(last.amount)}` : `Ta dernière offre : ${fcfa(last.amount)}`}
        </Text>
      ) : null}
      {counter && last ? <Text variant="callout" tone="dim" style={{ marginBottom: space.md }}>Son offre : {fcfa(last.amount)}</Text> : null}
      <Field
        testID="offer.amount"
        label={counter ? 'Ton prix' : 'Ton offre'}
        value={text}
        onChangeText={(t) => { setText(t.replace(/\D/g, '')); setFormError(null); }}
        keyboardType="number-pad"
        placeholder="0"
        suffix="FCFA"
        error={formError}
        autoFocus
        style={{ fontSize: 22 }}
      />
      {!counter ? (
        <View style={styles.chips}>
          {quickAmounts(listing.price).filter((q) => q.amount > floor).map((q) => (
            <Chip key={q.label} label={`${q.label} : ${fcfa(q.amount, false)}`} selected={amount === q.amount} onPress={() => { setText(String(q.amount)); setFormError(null); }} />
          ))}
        </View>
      ) : null}
      {!counter ? <Text variant="footnote" tone="dim" style={{ marginTop: space.lg }}>Offre {Math.min(n, MAX_OFFERS)} sur {MAX_OFFERS}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: space.lg },
  thumb: { width: 64, height: 64, borderRadius: radius.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: space.md },
});
