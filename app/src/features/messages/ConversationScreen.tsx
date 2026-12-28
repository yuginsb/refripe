import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useRouteParams } from '@/lib/routeRef';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { repo } from '@/api';
import type { ChatMessage, Conversation, Listing, OfferRound, OfferThread, Order, OrderStatus, Profile } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { confirm, notify } from '@/lib/confirm';
import { hourMinute } from '@/lib/dates';
import { fcfa } from '@/lib/money';
import { hasPhoneNumber } from '@/lib/phone';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Avatar, Button, ErrorState, Icon, Loading, Photo, Text, useToast } from '@/ui';
import { ofRole } from '@/lib/people';

import { acceptedAmount, buyerOfferCount, canMakeOffer, dayLabel, MAX_OFFERS } from '../transactions/logic';
import { listingSlug, orderRef, shortRef } from '@/lib/ref';
import { OPENER, orderEvents, shouldPrefillOpener } from './logic';

type Item =
  | { type: 'day'; key: string; label: string }
  | { type: 'msg'; key: string; at: string; m: ChatMessage }
  | { type: 'offer'; key: string; at: string; r: OfferRound; index: number }
  | { type: 'event'; key: string; at: string; order: Order; label: string; status: OrderStatus | 'CREATED' };

/** « Lu » ticks: blue like the messaging apps people know. */
const READ_BLUE = '#34B7F1';

export function ConversationScreen() {
  const { id } = useRouteParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { c } = useTheme();
  const { userId: me, config } = useSession();

  const [conv, setConv] = useState<Conversation | null>(null);
  const [other, setOther] = useState<Profile | null>(null);
  const [listing, setListing] = useState<Listing | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [thread, setThread] = useState<OfferThread | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [outgoing, setOutgoing] = useState<string | null>(null);
  const [peerReadAt, setPeerReadAt] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  // Le message d'ouverture n'est prérempli qu'une fois : effacé par la personne, il ne revient pas.
  const openerDone = useRef(false);
  const [focused, setFocused] = useState(false);
  const insets = useSafeAreaInsets();

  const iAmSeller = !!listing && listing.sellerId === me;

  const loadThread = useCallback(async (l: Listing | null, otherId: string): Promise<OfferThread | null> => {
    let t: OfferThread | null = null;
    if (l && l.sellerId === me) {
      const all = await repo.offerThreads('seller');
      t = all.find((x) => x.listingId === l.id && x.buyerId === otherId) ?? null;
    } else if (l && l.sellerId === otherId) {
      t = await repo.offerThread(l.id);
    }
    setThread(t);
    return t;
  }, [me]);

  const load = useCallback(async () => {
    try {
      const all = await repo.conversations();
      const cv = all.find((x) => x.id === id);
      if (!cv) throw new Error('Conversation introuvable.');
      setConv(cv);
      const [p, msgs, l] = await Promise.all([
        repo.profile(cv.otherUserId).catch(() => null),
        repo.messages(cv.id),
        cv.listingId ? repo.listing(cv.listingId).catch(() => null) : Promise.resolve(null),
      ]);
      setOther(p); setMessages(msgs); setListing(l);
      const [t, ords] = await Promise.all([
        loadThread(l, cv.otherUserId),
        l ? repo.conversationOrders(l.id, cv.otherUserId).catch(() => [] as Order[]) : Promise.resolve([] as Order[]),
      ]);
      setOrders(ords);
      const open = shouldPrefillOpener({ me, otherUserId: cv.otherUserId, listing: l, messageCount: msgs.length, thread: t, orders: ords });
      if (open && !openerDone.current) {
        openerDone.current = true;
        setText((cur) => cur || OPENER);
      } else if (!open) {
        // Offre faite ou commande passée entre-temps : le texte prérempli non modifié disparaît.
        setText((cur) => (cur === OPENER ? '' : cur));
      }
      setError(null);
      repo.markRead(cv.id).catch(() => {});
      repo.peerReadAt(cv.id).then(setPeerReadAt).catch(() => {});
    } catch (e) { setError(e); } finally { setLoaded(true); }
  }, [id, me, loadThread]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  // New messages (realtime on Supabase, simulated replies in demo).
  useEffect(() => {
    if (!id) return;
    return repo.subscribe(id, (m) => {
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      repo.markRead(id).catch(() => {});
    });
  }, [id]);

  // Read receipts: refreshed while the conversation is open.
  useEffect(() => {
    if (!id) return undefined;
    const t = setInterval(() => { repo.peerReadAt(id).then(setPeerReadAt).catch(() => {}); }, 8000);
    return () => clearInterval(t);
  }, [id]);

  // Offers have no realtime channel: refresh while an answer is expected.
  useEffect(() => {
    if (!conv || !thread || thread.status !== 'pending') return;
    const t = setInterval(() => {
      loadThread(listing, conv.otherUserId).catch(() => {});
      if (listing) repo.listing(listing.id).then(setListing).catch(() => {});
    }, 5000);
    return () => clearInterval(t);
  }, [conv, thread, listing, loadThread]);

  const items = useMemo<Item[]>(() => {
    const raw: Exclude<Item, { type: 'day' }>[] = [
      ...messages.map((m) => ({ type: 'msg' as const, key: `m${m.id}`, at: m.sentAt, m })),
      ...(thread?.rounds ?? []).map((r, i) => ({ type: 'offer' as const, key: `o${i}`, at: r.at, r, index: i })),
      ...orders.flatMap((o) => orderEvents(o).map((e, i) => ({ type: 'event' as const, key: `e${o.id}${i}`, order: o, ...e }))),
    ].sort((a, b) => a.at.localeCompare(b.at));
    const out: Item[] = [];
    let last = '';
    for (const it of raw) {
      const d = dayLabel(it.at);
      if (d !== last) { out.push({ type: 'day', key: `d${it.key}`, label: d }); last = d; }
      out.push(it);
    }
    return out;
  }, [messages, thread, orders]);

  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50); }, [items.length]);

  const send = async (body: string) => {
    if (!body.trim() || !conv || sending) return;
    setSending(true);
    // Shown at once with one tick (« envoi »), replaced by the stored message (two ticks).
    setOutgoing(body.trim());
    setText('');
    try {
      const m = await repo.send(conv.id, body);
      setMessages((prev) => [...prev, m]);
    } catch (e) {
      setText(body);
      notify('Message non envoyé', e instanceof Error ? e.message : undefined);
    } finally { setOutgoing(null); setSending(false); }
  };

  const respond = async (action: 'accept' | 'refuse') => {
    if (!thread) return;
    setBusy(action);
    try {
      setThread(await repo.respondToOffer(thread.id, action));
      if (listing) setListing(await repo.listing(listing.id).catch(() => listing));
      toast(action === 'accept' ? 'Offre acceptée' : 'Offre refusée');
    } catch (e) { notify('Oups', e instanceof Error ? e.message : undefined); } finally { setBusy(null); }
  };

  const goOffer = (counter = false) => {
    if (!listing) return;
    router.push({ pathname: '/offre/[listingId]', params: counter && thread ? { listingId: listing.id, threadId: thread.id } : { listingId: listing.id } });
  };
  const goPay = () => listing && router.push({ pathname: '/paiement/[listingId]', params: { listingId: shortRef(listing.id) } });

  const removeConversation = async () => {
    if (!conv) return;
    if (!(await confirm('Supprimer la discussion ?',
      'Elle disparaît de vos messages. L’autre membre la garde, et elle reviendra s’il vous écrit à nouveau.', 'Supprimer', true))) return;
    try {
      await repo.clearConversation(conv.id);
      toast('Discussion supprimée');
      if (router.canGoBack()) router.back(); else router.replace('/(tabs)/messages');
    } catch { toast('Suppression impossible'); }
  };

  if (!loaded) return <View style={{ flex: 1, backgroundColor: c.paper }}><Stack.Screen options={{ title: '' }} /><Loading /></View>;
  if (error || !conv) return <View style={{ flex: 1, backgroundColor: c.paper }}><Stack.Screen options={{ title: '' }} /><ErrorState error={error} onRetry={load} /></View>;

  const agreed = acceptedAmount(thread);
  const reservedForMe = !!listing?.reservedFor && listing.reservedFor === me && !!listing.reservedUntil && new Date(listing.reservedUntil) > new Date();
  const reservedForOther = !!listing?.reservedFor && listing.reservedFor !== me && !!listing.reservedUntil && new Date(listing.reservedUntil) > new Date();
  const canBuy = !!listing && !iAmSeller && listing.status === 'active' && !reservedForOther;
  const offerOpen = !!listing && !iAmSeller && listing.negotiable && listing.status === 'active' && canMakeOffer(thread);
  const other1 = other?.firstName || other?.username || '';
  const lastIdx = (thread?.rounds.length ?? 0) - 1;

  const renderOffer = (r: OfferRound, index: number) => {
    const mine = (r.by === 'seller') === iAmSeller;
    const isLast = index === lastIdx && thread?.status !== undefined;
    const pending = thread?.status === 'pending' && isLast;
    let title: string;
    if (r.action === 'offer') title = mine ? 'Votre offre' : `Offre de ${other1}`;
    else if (r.action === 'counter') title = mine ? 'Votre contre-offre' : 'Contre-offre';
    else if (r.action === 'accept') title = 'Offre acceptée';
    else title = 'Offre refusée';
    const tint = r.action === 'accept' ? c.moneyTint : r.action === 'refuse' ? c.dangerTint : c.accentTint;
    const fg = r.action === 'accept' ? c.money : r.action === 'refuse' ? c.danger : c.accentText;
    const sellerActs = pending && iAmSeller && r.by === 'buyer';
    const buyerActs = pending && !iAmSeller && r.action === 'counter';
    const showBuy = isLast && thread?.status === 'accepted' && !iAmSeller && canBuy && r.action === 'accept';
    const alignRight = r.action === 'accept' || r.action === 'refuse' ? null : mine;
    return (
      <View style={[styles.offer, { borderColor: fg, backgroundColor: c.card, alignSelf: alignRight === null ? 'center' : alignRight ? 'flex-end' : 'flex-start' }]} testID={`offer.bubble.${index}`}>
        <View style={[styles.offerHead, { backgroundColor: tint }]}>
          <Icon name={r.action === 'accept' ? 'checkmark-circle' : r.action === 'refuse' ? 'close-circle' : 'pricetag'} size={16} color={fg} />
          <Text variant="subheadline" style={{ color: fg, fontFamily: fonts.semibold }}>{title} : {fcfa(r.amount)}</Text>
        </View>
        {sellerActs ? (
          <View style={styles.offerBody}>
            <View style={styles.actions}>
              <Button small title="Accepter" kind="primary" loading={busy === 'accept'} onPress={() => respond('accept')} testID="offer.accept" style={{ flex: 1 }} />
              <Button small title="Refuser" kind="secondary" loading={busy === 'refuse'} onPress={() => respond('refuse')} testID="offer.refuse" style={{ flex: 1 }} />
            </View>
            {buyerOfferCount(thread) < MAX_OFFERS ? <Button small title="Proposer un prix" kind="ghost" onPress={() => goOffer(true)} testID="offer.counter" /> : null}
          </View>
        ) : null}
        {buyerActs ? (
          <View style={styles.offerBody}>
            <Text variant="footnote" tone="dim">Réservée {config?.reservationHours ?? 2} h si vous acceptez</Text>
            <View style={styles.actions}>
              <Button small title="Accepter" kind="primary" loading={busy === 'accept'} onPress={() => respond('accept')} testID="offer.acceptCounter" style={{ flex: 1 }} />
              {canMakeOffer(thread) ? <Button small title="Proposer" kind="secondary" onPress={() => goOffer()} style={{ flex: 1 }} /> : null}
            </View>
          </View>
        ) : null}
        {pending && !sellerActs && !buyerActs ? (
          <View style={styles.offerBody}><Text variant="footnote" tone="dim">{iAmSeller ? `En attente de ${other1}` : `En attente ${other1 ? `de ${other1}` : ofRole('seller', other?.sex)}`}</Text></View>
        ) : null}
        {showBuy ? (
          <View style={styles.offerBody}>
            <Button small title={`Acheter à ${fcfa(r.amount)}`} onPress={goPay} testID="offer.buy" />
          </View>
        ) : null}
      </View>
    );
  };

  const renderEvent = (it: Extract<Item, { type: 'event' }>) => {
    const bad = it.status === 'CANCELLED' || it.status === 'DISPUTED' || it.status === 'REFUNDED';
    const done = it.status === 'COMPLETED';
    const icon = bad ? 'alert-circle-outline' : done ? 'checkmark-circle' : it.status === 'CREATED' ? 'bag-handle-outline' : 'checkmark';
    const fg = bad ? c.danger : done ? c.money : c.textDim;
    return (
      <Pressable testID={`conversation.orderEvent.${it.status}`} accessibilityRole="link"
        accessibilityLabel={`${it.label}, ${hourMinute(it.at)}. Voir la commande ${orderRef(it.order.id)}`}
        onPress={() => router.push({ pathname: '/commande/[id]', params: { id: shortRef(it.order.id) } })}
        style={({ pressed }) => [styles.event, { borderColor: c.line, backgroundColor: c.card, opacity: pressed ? 0.7 : 1 }]}>
        <Icon name={icon} size={15} color={fg} />
        <Text variant="footnote" style={{ flexShrink: 1, color: bad ? c.danger : c.text }}>{it.label}</Text>
        <Text variant="caption" tone="dim">{hourMinute(it.at)}</Text>
        <Icon name="chevron-forward" size={13} color={c.textDim} />
      </Pressable>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <Stack.Screen options={{
        title: other?.username ?? '',
        headerTitle: () => (
          <Pressable testID="conversation.profile" accessibilityRole="button" accessibilityLabel={`Voir le profil de ${other?.username ?? ''}`}
            onPress={() => router.push({ pathname: '/membre/[id]', params: { id: shortRef(conv.otherUserId) } })}
            style={{ paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar profile={other ?? null} size={32} />
            <View>
              <Text variant="headline">{other?.username ?? ''}</Text>
              <Text variant="caption" tone="dim">Voir le profil</Text>
            </View>
          </Pressable>
        ),
        headerRight: () => (
          <Pressable testID="conversation.delete" accessibilityRole="button" accessibilityLabel="Supprimer la discussion" hitSlop={10}
            onPress={() => void removeConversation()} style={{ padding: 6 }}>
            <Icon name="trash-outline" size={20} color={c.textDim} />
          </Pressable>
        ),
      }} />
      {listing ? (
        <View style={[styles.listingCard, { borderBottomColor: c.line }]}>
          <View style={styles.max}>
            <Pressable style={styles.listingRow} accessibilityRole="button" onPress={() => router.push({ pathname: '/annonce/[id]', params: { id: listingSlug(listing) } })}>
              <Photo photo={listing.photos[0]} id={listing.id} style={styles.listingThumb} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="headline" numberOfLines={1}>{listing.title}</Text>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'baseline' }}>
                  <Text variant="price" tone={agreed && !iAmSeller ? 'money' : 'default'}>{fcfa(agreed && !iAmSeller ? agreed : listing.price)}</Text>
                  {agreed && !iAmSeller ? <Text variant="footnote" tone="dim" style={{ textDecorationLine: 'line-through' }}>{fcfa(listing.price)}</Text> : null}
                </View>
                {reservedForMe && !iAmSeller ? <Text variant="footnote" tone="money">Réservée pour vous</Text> : null}
                {listing.status === 'sold' ? <Text variant="footnote" tone="dim">Vendue</Text> : listing.status === 'reserved' || reservedForOther ? <Text variant="footnote" tone="dim">Réservée</Text> : null}
              </View>
              {canBuy ? <Button small title="Acheter" onPress={goPay} testID="conversation.buy" /> : null}
            </Pressable>
          </View>
        </View>
      ) : null}

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[styles.max, { padding: space.gutter, gap: 6 }]} keyboardShouldPersistTaps="handled">
        {items.length === 0 ? (
          // Premier message : à propos de cet article (l'acheteur trouve un message prérempli dans le champ).
          <View style={{ marginTop: 32, gap: 12, alignItems: 'center' }}>
            <Text variant="callout" tone="dim" center>
              {listing ? `Votre message à ${other1 || 'ce membre'} à propos de « ${listing.title} »` : `Dites bonjour à ${other1 || 'ce membre'}.`}
            </Text>
          </View>
        ) : null}
        {items.map((it) => {
          if (it.type === 'day') return <Text key={it.key} variant="caption" tone="dim" center style={{ marginVertical: 8 }}>{it.label}</Text>;
          if (it.type === 'offer') return <View key={it.key} style={{ marginVertical: 4 }}>{renderOffer(it.r, it.index)}</View>;
          if (it.type === 'event') return <View key={it.key} style={{ marginVertical: 2, alignItems: 'center' }}>{renderEvent(it)}</View>;
          const mine = it.m.senderId === me;
          const phone = !mine && hasPhoneNumber(it.m.text);
          return (
            <View key={it.key} style={{ gap: 4, alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', alignItems: mine ? 'flex-end' : 'flex-start' }}>
            <View style={[styles.bubble, { alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: mine ? c.blueTint : c.paperDim, borderBottomRightRadius: mine ? 4 : radius.xl, borderBottomLeftRadius: mine ? radius.xl : 4 }]}>
              {it.m.photo ? <Photo photo={it.m.photo} id={it.m.id} style={styles.msgPhoto} alt="Photo envoyée" /> : null}
              {it.m.text ? <Text variant="body">{it.m.text}</Text> : null}
              <View style={styles.meta}>
                <Text variant="caption" tone="dim">{hourMinute(it.m.sentAt)}</Text>
                {mine ? (() => {
                  const read = !!peerReadAt && new Date(it.m.sentAt).getTime() <= new Date(peerReadAt).getTime();
                  return <View accessibilityLabel={read ? 'Lu' : 'Distribué'}><Icon name="checkmark-done" size={15} color={read ? READ_BLUE : c.textDim} /></View>;
                })() : null}
              </View>
            </View>
            {phone ? (
              <View testID="conversation.phoneNotice" style={[styles.phoneNotice, { backgroundColor: c.dangerTint }]}>
                <Icon name="alert-circle-outline" size={16} color={c.danger} />
                <Text variant="footnote" style={{ flex: 1 }}>
                  Ce message contient un numéro de téléphone. Ne payez jamais en dehors de ReFripe : votre argent ne serait plus protégé.
                </Text>
              </View>
            ) : null}
            </View>
          );
        })}
        {outgoing ? (
          <View style={[styles.bubble, { maxWidth: '80%', alignSelf: 'flex-end', backgroundColor: c.blueTint, borderBottomRightRadius: 4, borderBottomLeftRadius: radius.xl, opacity: 0.8 }]}>
            <Text variant="body">{outgoing}</Text>
            <View style={styles.meta}>
              <Text variant="caption" tone="dim">Envoi…</Text>
              <View accessibilityLabel="Envoi en cours"><Icon name="checkmark" size={15} color={c.textDim} /></View>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View testID="screen.bottom" style={[styles.bottom, { borderTopColor: c.line, backgroundColor: c.paper, paddingBottom: 10 + insets.bottom }]}>
        <View style={styles.max}>
          {offerOpen ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick} keyboardShouldPersistTaps="handled">
              <Pressable testID="conversation.makeOffer" accessibilityRole="button" onPress={() => goOffer()} style={[styles.quickChip, { backgroundColor: c.accentTint }]}>
                <Icon name="pricetag-outline" size={15} color={c.accentText} />
                <Text variant="callout" tone="accent" style={{ fontFamily: fonts.semibold }}>Faire une offre</Text>
              </Pressable>
            </ScrollView>
          ) : null}
          {hasPhoneNumber(text) ? (
            <View testID="conversation.phoneWarning" style={[styles.phoneNotice, { backgroundColor: c.dangerTint, marginBottom: 8 }]}>
              <Icon name="alert-circle-outline" size={16} color={c.danger} />
              <Text variant="footnote" style={{ flex: 1 }}>
                Vous partagez un numéro de téléphone. Pour rester protégé, payez et organisez la remise dans ReFripe.
              </Text>
            </View>
          ) : null}
          <View style={styles.composer}>
            <TextInput
              testID="conversation.input"
              value={text}
              onChangeText={setText}
              placeholder="Message"
              placeholderTextColor={c.textDim}
              multiline
              onSubmitEditing={() => send(text)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              // Web: Entrée envoie, Maj + Entrée va à la ligne.
              onKeyPress={(e) => {
                const ne = e.nativeEvent as { key: string; shiftKey?: boolean };
                if (Platform.OS === 'web' && ne.key === 'Enter' && !ne.shiftKey) {
                  (e as unknown as { preventDefault: () => void }).preventDefault();
                  void send(text);
                }
              }}
              // Contour vert de la marque au focus (plus d'anneau bleu du navigateur).
              style={[styles.input, { backgroundColor: c.paperDim, color: c.text, fontFamily: fonts.regular, borderColor: focused ? c.accent : 'transparent' }]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Envoyer" disabled={!text.trim() || sending} onPress={() => send(text)} testID="conversation.send"
              style={[styles.sendBtn, { backgroundColor: text.trim() ? c.accent : c.paperDim }]}>
              <Icon name="arrow-up" size={20} color={text.trim() ? c.onAccent : c.textDim} />
            </Pressable>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  max: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  listingCard: { paddingHorizontal: space.gutter, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  listingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  listingThumb: { width: 52, height: 52, borderRadius: radius.md },
  bubble: { maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.xl, gap: 4 },
  msgPhoto: { width: 200, height: 220, borderRadius: radius.lg },
  offer: { width: '82%', maxWidth: 340, borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden' },
  offerHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  offerBody: { padding: 10, gap: 8 },
  actions: { flexDirection: 'row', gap: 8 },
  bottom: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.gutter, paddingTop: 8, paddingBottom: 10 },
  quick: { gap: 8, paddingBottom: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end' },
  phoneNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.control, maxWidth: 420 },
  quickChip: { minHeight: 36, paddingHorizontal: 12, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', gap: 6 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, borderWidth: 1.5, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 15, outlineStyle: 'none' } as object,
  event: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '90%', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.control, borderWidth: StyleSheet.hairlineWidth },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
