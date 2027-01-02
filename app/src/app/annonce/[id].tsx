// OWNER: ACHAT — Fiche annonce (header hidden). Readable signed out; actions then lead to /connexion.
import * as Clipboard from 'expo-clipboard';
import { usePathname, useRouter } from 'expo-router';
import { useRouteParams, withRouteRef } from '@/lib/routeRef';
import Head from 'expo-router/head';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { repo } from '@/api';
import type { Listing, Profile } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { awaitingSeller } from '@/features/transactions/logic';
import { CardGrid } from '@/features/catalog/components/CardGrid';
import { EMPTY_FILTERS } from '@/features/catalog/query';
import { Gallery, STRIP_STEP } from '@/features/catalog/components/Gallery';
import { Badge, HeartButton, reservedForOther } from '@/features/catalog/components/ListingCard';
import { ListingMenu } from '@/features/catalog/components/ListingMenu';
import { ratingText } from '@/features/catalog/components/Stars';
import { useFavorites } from '@/features/catalog/favorites';
import { conditionLabel, defectLabel, deliveryLabel, DELIVERY, itemTypeLabel } from '@/lib/catalog';
import { WEB_URL } from '@/lib/config';
import { confirm, notify } from '@/lib/confirm';
import { hourMinute, relative } from '@/lib/dates';
import { useLoad } from '@/lib/useLoad';
import { fcfa } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, fonts } from '@/theme/tokens';
import { listingShareText, shareOnWhatsApp } from '@/features/selling/share';
import { Avatar, Button, ErrorState, Icon, Loading, Screen, Text, useToast, WebFooter, useWebLayout, useWideWeb, WhatsAppButton, type IconName } from '@/ui';
import { listingSlug, shortRef } from '@/lib/ref';
import { DropPill, PriceDrop } from '@/features/catalog/components/PriceDrop';

function RoundButton({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID?: string }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.roundTarget}>
      <View style={[styles.round, { backgroundColor: c.overlay }]}><Icon name={icon} size={20} /></View>
    </Pressable>
  );
}

export default withRouteRef('listing', 'id', Annonce);

function Annonce() {
  const { id } = useRouteParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { userId, status } = useSession();
  const signedIn = status === 'ready';
  const fav = useFavorites();
  const [menu, setMenu] = useState(false);
  const [more, setMore] = useState(false);
  const wide = useWideWeb();
  const { gutter } = useWebLayout();
  const pathname = usePathname();
  const askSignIn = useAskSignIn();

  const { data, error, loading, reload } = useLoad(async () => {
    const listing = await repo.listing(id);
    const [seller, fromSeller, similar] = await Promise.all([
      repo.profile(listing.sellerId).catch(() => null),
      repo.listingsBySeller(listing.sellerId).catch((): Listing[] => []),
      repo.feed({ ...EMPTY_FILTERS, itemTypes: [listing.itemType], gender: listing.gender }, { limit: 9, offset: 0 }).catch((): Listing[] => []),
    ]);
    const open = (x: Listing) => x.id !== listing.id && (x.status === 'active' || x.status === 'reserved');
    const sellerItems = fromSeller.filter(open).slice(0, 6);
    const taken = new Set(sellerItems.map((x) => x.id));
    return { listing, seller, sellerItems, similar: similar.filter((x) => open(x) && !taken.has(x.id)).slice(0, 6) };
  }, [id]);

  useEffect(() => { if (id) void repo.recordView(id).catch(() => {}); }, [id]);
  // Site: the address shows the listing's current title (/annonce/7d11q3pc38-robe-wax), like Vinted.
  const slug = data ? listingSlug(data.listing) : null;
  useEffect(() => {
    // Seulement tant que l'annonce est affichée : pathname suit la page ouverte ensuite (/conversation/…),
    // et setParams y remplacerait son identifiant par le titre de l'annonce (« Conversation introuvable »).
    if (Platform.OS === 'web' && slug && pathname.startsWith('/annonce/') && !pathname.endsWith(`/${slug}`)) router.setParams({ id: slug });
  }, [slug, pathname, router]);
  // Seller looking at their own listing: offers waiting for an answer.
  const [toAnswer, setToAnswer] = useState(0);
  const ownerId = data?.listing.sellerId;
  useEffect(() => {
    if (!id || !userId || ownerId !== userId) { setToAnswer(0); return; }
    repo.offerThreads('seller').then((ts) => setToAnswer(ts.filter((t) => t.listingId === id && awaitingSeller(t)).length)).catch(() => {});
  }, [id, userId, ownerId]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const needAccount = (fn: () => void) => () => (signedIn ? fn() : askSignIn('login', pathname));

  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) {
    return (
      <Screen>
        <View style={{ paddingTop: insets.top }}><RoundButton icon="chevron-back" label="Retour" onPress={back} /></View>
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }
  const { listing: l, seller, sellerItems, similar } = data;
  const mine = !!userId && l.sellerId === userId;
  const reserved = reservedForOther(l, userId);

  const share = async () => {
    const url = `${WEB_URL}/annonce/${listingSlug(l)}`;
    try {
      if (Platform.OS === 'web') {
        const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> }) : null;
        if (nav?.share) { await nav.share({ title: l.title, text: `${l.title} — ${fcfa(l.price)}`, url }); return; }
        await Clipboard.setStringAsync(url);
        toast('Lien copié');
        return;
      }
      await Share.share({ message: `${l.title} — ${fcfa(l.price)}\n${url}`, url, title: l.title });
    } catch { /* cancelled */ }
  };

  const block = async () => {
    if (!seller) return;
    if (!(await confirm(`Bloquer ${seller.username} ?`, 'Vous ne verrez plus ses annonces ni ses messages.', 'Bloquer', true))) return;
    try {
      await repo.block(seller.id);
      toast(`${seller.username} est bloqué`);
      back();
    } catch (e) { notify('Blocage impossible', e instanceof Error ? e.message : undefined); }
  };

  return (
    <Screen
      wide={wide}
      scroll={false}
      padded={false}
      edges={['bottom']}
      bottom={wide ? undefined : <BottomBar listing={l} mine={mine} reserved={reserved} onAuth={needAccount} />}>
      <Head>
        <title>{`${l.title}, ${fcfa(l.price)} | ReFripe`}</title>
        <meta name="description" content={`${l.title} à ${fcfa(l.price)}, ${[l.sizeLabel, conditionLabel(l.condition)].filter(Boolean).join(', ')}. ${l.district}, ${l.city}. Paiement protégé sur ReFripe.`} />
        <meta property="og:title" content={`${l.title}, ${fcfa(l.price)}`} />
        {l.photos[0] && 'url' in l.photos[0] ? <meta property="og:image" content={l.photos[0].url} /> : null}
      </Head>
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl, flexGrow: 1 }} style={{ flex: 1 }}>
        {/* Back arrow above the photo, not on it (same arrow as the other pages). */}
        <View style={[styles.backRow, { paddingTop: wide ? 8 : insets.top + 4, paddingHorizontal: wide ? gutter : space.gutter }]}>
          <Pressable testID="product.back" accessibilityRole="button" accessibilityLabel="Retour" hitSlop={8} onPress={back} style={styles.backBtn}>
            <Icon name="arrow-back" size={24} color={c.text} />
          </Pressable>
        </View>
        <View style={[styles.max, wide && styles.maxWide, wide && { paddingHorizontal: gutter, paddingTop: 0 }]}>
          <View style={wide ? [styles.colGallery, { maxWidth: STRIP_STEP - 10 }] : undefined}>
            <Gallery photos={l.photos} id={l.id} title={l.title} strip={wide} />
            <View style={[styles.overlayBar, { top: wide ? 16 : 24 }]}>
              <View />
              <View style={{ flexDirection: 'row' }}>
                <RoundButton testID="product.share" icon={Platform.OS === 'ios' ? 'share-outline' : 'share-social-outline'} label="Partager" onPress={share} />
                {!mine ? (
                  <HeartButton testID="product.favorite" on={fav.has(l.id)} onPress={needAccount(() => void fav.toggle(l.id))} />
                ) : null}
              </View>
            </View>
          </View>

          <View style={[styles.body, wide && styles.colInfo]}>
            {mine && toAnswer ? (
              <Pressable testID="product.offers" accessibilityRole="button" onPress={() => router.push({ pathname: '/offres/[listingId]', params: { listingId: shortRef(l.id) } })}
                style={[styles.offersBanner, { backgroundColor: c.accentTint, borderColor: c.accent }]}>
                <Icon name="pricetag" size={20} color={c.accentText} />
                <Text variant="headline" style={{ flex: 1, color: c.accentText }}>{toAnswer} offre{toAnswer > 1 ? 's' : ''} à traiter</Text>
                <Text variant="callout" style={{ color: c.accentText }}>Voir</Text>
                <Icon name="chevron-forward" size={18} color={c.accentText} />
              </Pressable>
            ) : null}
            <View style={{ gap: 6 }}>
              <View style={styles.titleRow}>
                <Text testID="product.title" style={[styles.title, { color: c.text }]}>{l.title}</Text>
                {!mine ? (
                  <Pressable testID="product.more" onPress={() => (signedIn ? setMenu(true) : askSignIn('login', pathname))} accessibilityRole="button" accessibilityLabel="Plus d'options" style={styles.more}>
                    <Icon name="ellipsis-horizontal" size={22} color={c.textDim} />
                  </Pressable>
                ) : null}
              </View>
              <Text variant="callout" tone="dim">{[summaryOf(l), addedText(l.createdAt)].filter(Boolean).join(', ')}</Text>
              {/* Price: plain, not shouted (Vinted-like). */}
              <View style={styles.priceRow}>
                <Text testID="product.price" style={[styles.price, { color: c.text }]}>{fcfa(l.price)}</Text>
                <PriceDrop listing={l} variant="callout" currency />
                <DropPill listing={l} />
              </View>
              {l.defectLevel !== 'none' ? (
                <View testID="product.defect" style={styles.defect}>
                  <Badge label={defectLabel(l.defectLevel)} tone={l.defectLevel === 'visible' ? 'danger' : 'accent'} />
                  {l.defectComment ? <Text variant="callout" style={{ flex: 1 }}>{l.defectComment}</Text> : null}
                </View>
              ) : null}
            </View>

            {/* Mon annonce en vente : partage WhatsApp bien visible. */}
            {mine && l.status === 'active' && !l.moderation ? (
              <WhatsAppButton testID="product.whatsapp"
                onPress={() => { shareOnWhatsApp(listingShareText(l)).catch(() => toast('Partage impossible')); }} />
            ) : null}

            <View testID="product.details" style={[styles.details, { borderTopColor: c.line, borderBottomColor: c.line }]}>
              {detailsOf(l).map(([k, v]) => (
                <View key={k} style={styles.detailRow}>
                  <Text variant="callout" tone="dim" style={{ width: 110 }}>{k}</Text>
                  <Text variant="callout" style={{ flex: 1 }}>{v}</Text>
                </View>
              ))}
            </View>

            <View style={styles.protect}>
              <Icon name="lock-closed-outline" size={18} color={c.money} />
              <Text variant="callout" style={{ flex: 1 }}>
                <Text variant="callout" tone="money" style={{ fontFamily: fonts.medium }}>Paiement protégé</Text> jusqu&apos;à la réception
              </Text>
            </View>

            {wide ? <BottomBar listing={l} mine={mine} reserved={reserved} onAuth={needAccount} stacked /> : null}

            {seller ? <SellerCard seller={seller} onPress={() => router.push({ pathname: '/membre/[id]', params: { id: shortRef(seller.id) } })} /> : null}

            {l.description ? (
              <View style={{ gap: 6 }}>
                <Text variant="headline">Description</Text>
                <Text variant="body" numberOfLines={more ? undefined : 3}>{l.description}</Text>
                {!more && l.description.length > 110 ? (
                  <Pressable onPress={() => setMore(true)} accessibilityRole="button" style={{ minHeight: 32, justifyContent: 'center' }}>
                    <Text variant="callout" tone="blue">plus</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
        <View style={[styles.related, wide && styles.relatedWide, wide && { paddingHorizontal: gutter }]}>
          {sellerItems.length ? (
            <View style={{ gap: space.md }}>
              <Text variant="title3">{seller ? `Le dressing de ${seller.username}` : 'Du même dressing'}</Text>
              <CardGrid listings={sellerItems} />
            </View>
          ) : null}
          {similar.length ? (
            <View style={{ gap: space.md }}>
              <Text variant="title3">Dans le même style</Text>
              <CardGrid listings={similar} />
            </View>
          ) : null}
        </View>
        <WebFooter inset={0} />
      </ScrollView>
      <ListingMenu
        visible={menu}
        onClose={() => setMenu(false)}
        sellerName={seller?.username ?? 'ce membre'}
        onReport={async (reason) => {
          try {
            await repo.report({ listingId: l.id, userId: l.sellerId }, reason, '');
            toast('Merci, on regarde ça');
          } catch (e) { notify('Signalement impossible', e instanceof Error ? e.message : undefined); }
        }}
        onBlock={() => void block()}
      />
    </Screen>
  );
}

/** "Taille M, Neuf avec étiquette, Zara" (books: "de Camara Laye, Bon état"). */
function summaryOf(l: Listing): string {
  const book = l.itemType === 'livre';
  return [book && l.brand ? `de ${l.brand}` : l.sizeLabel, conditionLabel(l.condition), book ? '' : l.brand].filter(Boolean).join(', ');
}

/** "ajouté il y a 34 min", "ajouté hier", "ajouté le 12 juil." */
function addedText(iso: string): string {
  const r = relative(iso);
  return `ajouté ${/^\d/.test(r) ? 'le ' : ''}${r}`;
}

const GENDER_WORD: Record<string, string> = { femme: 'Femme', homme: 'Homme', mixte: 'Tout le monde', enfant: 'Enfants', bebe: 'Bébés' };

/** Details table, Vinted-like: only what is known. */
function detailsOf(l: Listing): [string, string][] {
  const book = l.itemType === 'livre';
  const rows: [string, string | null | undefined][] = [
    [book ? 'Auteur' : 'Marque', l.brand],
    ['Type', itemTypeLabel(l.itemType)],
    ['Taille', l.sizeLabel ? l.sizeLabel.replace(/^Taille /, '') : null],
    ['État', conditionLabel(l.condition)],
    ['Couleur', book ? null : l.color],
    ['Pour', l.gender ? GENDER_WORD[l.gender] : null],
    ['Lieu', [l.district, l.city].filter(Boolean).join(', ')],
    ['Livraison', cap(deliveryText(l))],
    ['Ajouté', cap(relative(l.createdAt))],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** "main propre ou livraison à domicile" in the listing's order. */
function deliveryText(l: Listing): string {
  const homeNote = l.homeDelivery === 'offerte' ? ' offerte' : l.homeDelivery === 'adresse' ? ' (selon l’adresse)' : '';
  const short: Record<string, string> = { main_propre: 'main propre', yango: `livraison à domicile${homeNote}` };
  const list = DELIVERY.filter((d) => l.deliveryMethods.includes(d.value)).map((d) => short[d.value] ?? deliveryLabel(d.value));
  if (!list.length) return 'à convenir';
  return list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} ou ${list[list.length - 1]}`;
}

function SellerCard({ seller, onPress }: { seller: Profile; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID="product.seller" onPress={onPress} accessibilityRole="link"
      style={({ pressed }) => [styles.seller, { borderColor: c.line, opacity: pressed ? 0.8 : 1 }]}>
      <Avatar profile={seller} size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text variant="headline" numberOfLines={1}>{seller.username}</Text>
          {seller.verified ? <Icon name="checkmark-circle" size={16} color={c.brandBlue} /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="star" size={13} color={c.star} />
          <Text variant="footnote" tone="dim">
            {seller.reviewCount ? `${ratingText(seller.rating)}, ${seller.reviewCount} avis` : 'Pas encore d’avis'}
          </Text>
        </View>
      </View>
      <Icon name="chevron-forward" size={18} color={c.textDim} />
    </Pressable>
  );
}

function BottomBar({ listing: l, mine, reserved, onAuth, stacked = false }: {
  listing: Listing; mine: boolean; reserved: boolean; onAuth: (fn: () => void) => () => void; stacked?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (mine) return <Button testID="product.stats" title="Voir mes statistiques" kind="blue" icon="stats-chart-outline" onPress={() => router.push('/stats')} />;
  // Message: the conversation about THIS listing (one thread per article and buyer, like leboncoin).
  const message = onAuth(() => {
    setBusy(true);
    repo.conversationWith(l.sellerId, l.id)
      .then((conv) => router.push({ pathname: '/conversation/[id]', params: { id: shortRef(conv.id) } }))
      .catch((e) => notify('Conversation impossible', e instanceof Error ? e.message : undefined))
      .finally(() => setBusy(false));
  });
  const msgButton = <Button testID="product.message" title="Message" icon="chatbubble-outline" kind="secondary" loading={busy} onPress={message} style={stacked ? undefined : { flex: 1 }} />;
  const sold = l.status === 'sold' || l.status === 'reserved';
  if (sold || reserved) {
    const label = sold ? 'Vendu' : l.reservedUntil ? `Réservé jusqu'à ${hourMinute(l.reservedUntil)}` : 'Réservé';
    return (
      <View style={{ gap: 10 }}>
        <Button testID="product.buy" title={label} disabled />
        {!sold ? msgButton : null}
      </View>
    );
  }
  const buy = <Button testID="product.buy" title="Acheter" style={stacked ? undefined : { flex: 1 }}
    onPress={onAuth(() => router.push({ pathname: '/paiement/[listingId]', params: { listingId: shortRef(l.id) } }))} />;
  const offer = l.negotiable ? (
    <Button testID="product.offer" title="Faire une offre" kind="secondary" style={stacked ? undefined : { flex: 1 }}
      onPress={onAuth(() => router.push({ pathname: '/offre/[listingId]', params: { listingId: shortRef(l.id) } }))} />
  ) : null;
  // Large screens: stacked full width. Phones: Acheter on top, offer and message side by side.
  if (stacked) return <View style={{ gap: 10 }}>{buy}{offer}{msgButton}</View>;
  return (
    <View style={{ gap: 8 }}>
      {buy}
      <View style={{ flexDirection: 'row', gap: 8 }}>{offer}{msgButton}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  max: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  maxWide: { maxWidth: '100%', flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 72, paddingTop: space.lg },
  colGallery: { flex: 1.6 },
  colInfo: { flex: 1, minWidth: 340, maxWidth: 620, padding: 0, paddingTop: space.sm },
  offersBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.lg, borderWidth: 1, marginBottom: space.md },
  related: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: space.gutter, gap: space.xxl, marginTop: space.lg },
  relatedWide: { maxWidth: '100%' },
  backRow: { flexDirection: 'row', width: '100%' },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  overlayBar: { position: 'absolute', left: 18, right: 18, flexDirection: 'row', justifyContent: 'space-between' },
  roundTarget: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  body: { padding: space.gutter, gap: space.lg },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, fontFamily: fonts.regular, fontSize: 20, lineHeight: 27 },
  price: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, fontVariant: ['tabular-nums'] },
  details: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10, gap: 8 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  more: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  defect: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  protect: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
});
