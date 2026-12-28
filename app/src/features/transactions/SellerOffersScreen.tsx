// Seller: the offers received on one listing, with Accepter / Refuser / Contre-offre right there.
// Reached from the « Nouvelle offre » notification, the « À faire » list and the seller's own listing.
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useRouteParams } from '@/lib/routeRef';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Listing, OfferThread, Profile, UUID } from '@/api/types';
import { relative } from '@/lib/dates';
import { fcfa } from '@/lib/money';
import { roleNoun } from '@/lib/people';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Avatar, Button, EmptyState, ErrorState, Icon, Loading, Photo, Screen, Text, useToast } from '@/ui';

import { awaitingSeller, buyerOfferCount, lastRound, MAX_OFFERS } from './logic';
import { shortRef } from '@/lib/ref';

const STATUS: Record<OfferThread['status'], string> = { pending: 'En cours', accepted: 'Acceptée', refused: 'Refusée', expired: 'Expirée' };

export function SellerOffersScreen() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { listingId } = useRouteParams<{ listingId: string }>();
  const [listing, setListing] = useState<Listing | null>(null);
  const [threads, setThreads] = useState<OfferThread[]>([]);
  const [buyers, setBuyers] = useState<Record<UUID, Profile>>({});
  const [hours, setHours] = useState(2);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [l, all, cfg] = await Promise.all([repo.listing(listingId), repo.offerThreads('seller'), repo.config().catch(() => null)]);
      const mine = all.filter((t) => t.listingId === listingId)
        .sort((a, b) => Number(awaitingSeller(b)) - Number(awaitingSeller(a)) || b.updatedAt.localeCompare(a.updatedAt));
      setListing(l);
      setThreads(mine);
      if (cfg) setHours(cfg.reservationHours);
      const ids = [...new Set(mine.map((t) => t.buyerId))];
      if (ids.length) setBuyers(await repo.profiles(ids).catch(() => ({})));
    } catch (e) { setError(e); }
  }, [listingId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const respond = async (t: OfferThread, action: 'accept' | 'refuse') => {
    setBusy(`${t.id}.${action}`);
    try {
      await repo.respondToOffer(t.id, action);
      const who = buyers[t.buyerId]?.firstName || buyers[t.buyerId]?.username || '';
      toast(action === 'accept' ? `Offre acceptée${who ? ` : article réservé ${hours} h pour ${who}` : ''}` : 'Offre refusée');
      await load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(null); }
  };
  const write = async (t: OfferThread) => {
    const conv = await repo.conversationWith(t.buyerId, t.listingId);
    router.push({ pathname: '/conversation/[id]', params: { id: shortRef(conv.id) } });
  };

  if (error && !listing) return <Screen><ErrorState error={error} onRetry={load} /></Screen>;
  if (!listing) return <Screen><Loading /></Screen>;
  const waiting = threads.filter(awaitingSeller).length;

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Offres reçues' }} />
      <View style={{ gap: space.lg, paddingVertical: space.lg }}>
        <View style={[styles.item, { backgroundColor: c.card, borderColor: c.line }]}>
          <Photo photo={listing.photos[0]} id={listing.id} alt={listing.title} style={styles.thumb} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline" numberOfLines={2}>{listing.title}</Text>
            <Text variant="callout" tone="dim">Prix affiché : {fcfa(listing.price)}</Text>
            {listing.minOffer ? <Text variant="footnote" tone="dim">Offre minimum acceptée : {fcfa(listing.minOffer)}</Text> : null}
          </View>
        </View>

        <Text variant="title3">{waiting ? `${waiting} offre${waiting > 1 ? 's' : ''} à traiter` : 'Offres'}</Text>

        {threads.length === 0 ? (
          <EmptyState icon="pricetag-outline" title="Aucune offre" message="Les offres sur cet article s’afficheront ici." />
        ) : threads.map((t) => {
          const b = buyers[t.buyerId];
          const last = lastRound(t)!;
          const off = Math.round((1 - last.amount / listing.price) * 100);
          const act = awaitingSeller(t);
          return (
            <View key={t.id} testID={`offers.${t.id}`} style={[styles.card, { backgroundColor: c.card, borderColor: act ? c.accent : c.line }]}>
              <View style={styles.row}>
                <Avatar profile={b ?? null} size={44} />
                <View style={{ flex: 1 }}>
                  <Text variant="headline">{b?.firstName || b?.username || roleNoun('buyer', b?.sex)}</Text>
                  <Text variant="footnote" tone="dim">{b ? `@${b.username}, ` : ''}{relative(t.updatedAt)}</Text>
                </View>
                <View style={[styles.status, { backgroundColor: act ? c.accentTint : c.paperDim }]}>
                  <Text variant="caption" style={{ color: act ? c.accentText : c.textDim, fontFamily: fonts.medium }}>{act ? 'À traiter' : STATUS[t.status]}</Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 26, lineHeight: 32, color: c.text }}>{fcfa(last.amount)}</Text>
                {off > 0 ? <Text variant="callout" tone="dim">{`soit -${off} %`}</Text> : null}
              </View>
              {t.rounds.length > 1 ? (
                <Text variant="footnote" tone="dim">
                  {t.rounds.map((r, k) => {
                    const what = r.action === 'accept' ? 'acceptée' : r.action === 'refuse' ? 'refusée' : r.by === 'buyer' ? 'offre' : 'votre contre-offre';
                    const txt = r.action === 'accept' || r.action === 'refuse' ? what : `${what} ${fcfa(r.amount, false)}`;
                    return k === 0 ? txt.charAt(0).toUpperCase() + txt.slice(1) : txt;
                  }).join(', puis ')}
                </Text>
              ) : null}

              {act ? (
                <View style={{ gap: 8 }}>
                  <Text variant="footnote" tone="dim">Si vous acceptez, l’article est réservé {hours} h pour cette personne.</Text>
                  <View style={styles.actions}>
                    <Button testID={`offers.${t.id}.accept`} title="Accepter" style={{ flex: 1 }} loading={busy === `${t.id}.accept`} onPress={() => respond(t, 'accept')} />
                    <Button testID={`offers.${t.id}.refuse`} title="Refuser" kind="secondary" style={{ flex: 1 }} loading={busy === `${t.id}.refuse`} onPress={() => respond(t, 'refuse')} />
                  </View>
                  {buyerOfferCount(t) < MAX_OFFERS ? (
                    <Button testID={`offers.${t.id}.counter`} title="Proposer un autre prix" kind="ghost" small icon="swap-horizontal-outline"
                      onPress={() => router.push({ pathname: '/offre/[listingId]', params: { listingId: shortRef(t.listingId), threadId: t.id } })} />
                  ) : null}
                </View>
              ) : null}
              <Button title="Écrire" kind="ghost" small icon="chatbubble-outline" onPress={() => void write(t)} />
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  thumb: { width: 64, height: 80, borderRadius: radius.md },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: space.lg, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  status: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  actions: { flexDirection: 'row', gap: 10 },
});
