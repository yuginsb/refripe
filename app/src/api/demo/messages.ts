// OWNER: TRANSACTIONS (docs/APP-AGENTS.md). Implements MessagesRepo on the in-memory DemoDB.
// Same rules as the server (supabase/migrations: conversations, messages, my_conversations, notifications):
// members only, no messages between blocked members, unread counters per member, "Photo" preview.
import { RepoError, type MessagesRepo } from '../repository';
import type { AppNotification, ChatMessage, Conversation, UUID } from '../types';
import { delay, ids, requireMe, uuid, type DemoDB } from './store';

/**
 * Demo simulation delays (ms). `null` turns a simulation off (unit tests set them to null or 0).
 * Payment, shipping and the seller's answer to an offer are applied lazily (on read, from the clock),
 * so tests can move the injected clock instead of waiting.
 */
export const demoSim: { replyMs: number | null; paymentMs: number | null; shipMs: number | null; sellerAnswerMs: number | null } = {
  replyMs: 2000,
  paymentMs: 4000,
  shipMs: 8000,
  sellerAnswerMs: 3000,
};

interface MsgState {
  unread: Record<UUID, Record<UUID, number>>;
  listeners: Record<UUID, Set<(m: ChatMessage) => void>>;
}
const states = new WeakMap<DemoDB, MsgState>();
function st(db: DemoDB): MsgState {
  let s = states.get(db);
  if (!s) { s = { unread: {}, listeners: {} }; states.set(db, s); }
  return s;
}

/** Adds a notification for a member (newest first). Used by the offers and orders demo repos too. */
export function notify(db: DemoDB, userId: UUID, n: Omit<AppNotification, 'id' | 'read' | 'createdAt' | 'listingId' | 'orderId' | 'conversationId'> & Partial<AppNotification>): void {
  const full: AppNotification = {
    id: uuid(), read: false, createdAt: db.now().toISOString(), listingId: null, orderId: null, conversationId: null, ...n,
  };
  (db.notifications[userId] ??= []).unshift(full);
}

export function isBlocked(db: DemoDB, a: UUID, b: UUID): boolean {
  return db.blocks.some((x) => (x.blocker === a && x.blocked === b) || (x.blocker === b && x.blocked === a));
}

type DemoConv = DemoDB['conversations'][number];
const other = (c: DemoConv, me: UUID) => (c.userIds[0] === me ? c.userIds[1] : c.userIds[0]);

function project(db: DemoDB, c: DemoConv, me: UUID): Conversation {
  const list = db.messages[c.id] ?? [];
  const last = list[list.length - 1];
  return {
    id: c.id,
    listingId: c.listingId,
    otherUserId: other(c, me),
    lastMessage: last ? (last.text ? last.text : last.photo ? 'Photo' : '') : '',
    lastMessageAt: last?.sentAt ?? c.lastMessageAt,
    unreadCount: st(db).unread[c.id]?.[me] ?? 0,
  };
}

function cannedReply(prompt: string): string {
  const p = prompt.toLowerCase();
  if (/prix|dernier|moins/.test(p)) return "Je peux faire un petit geste. Fais-moi une offre directement sur l'annonce.";
  if (p.includes('dispo')) return 'Oui, toujours disponible !';
  if (p.includes('photo')) return "Je t'envoie ça dès que je peux.";
  if (/où|ou se voit|livr|relais|récup/.test(p)) return 'On peut se voir à Cocody, sinon je te le fais livrer.';
  if (p.includes('merci')) return 'Avec plaisir, bonne journée !';
  const pool = ['D’accord, je regarde et je te redis.', 'Ça marche !', 'Merci pour ton message, je reviens vers toi vite.'];
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Démo : discussions effacées de mon côté (« moi:discussion » → date). */
const cleared = new Map<string, string>();

export function demoMessages(db: DemoDB): MessagesRepo {
  const s = st(db);

  function writable(conversationId: UUID, me: UUID): { c: DemoConv; to: UUID } {
    const c = db.conversations.find((x) => x.id === conversationId && x.userIds.includes(me));
    if (!c) throw new RepoError('Conversation introuvable.', 'not_found');
    const to = other(c, me);
    if (isBlocked(db, me, to)) throw new RepoError('Vous ne pouvez plus échanger de messages avec ce membre.', 'blocked');
    return { c, to };
  }

  function append(c: DemoConv, from: UUID, to: UUID, text: string, photo: ChatMessage['photo']): ChatMessage {
    const m: ChatMessage = { id: uuid(), conversationId: c.id, senderId: from, text, sentAt: db.now().toISOString(), photo };
    (db.messages[c.id] ??= []).push(m);
    c.lastMessage = text || (photo ? 'Photo' : '');
    c.lastMessageAt = m.sentAt;
    const u = (s.unread[c.id] ??= {});
    u[to] = (u[to] ?? 0) + 1;
    s.listeners[c.id]?.forEach((l) => l(m));
    return m;
  }

  function scheduleReply(c: DemoConv, from: UUID, to: UUID, prompt: string) {
    if (demoSim.replyMs === null) return;
    setTimeout(() => {
      if (db.me !== to || isBlocked(db, from, to)) return;
      append(c, from, to, cannedReply(prompt), null);
      const name = db.profiles[from]?.username ?? 'Quelqu’un';
      notify(db, to, { kind: 'message', title: 'Nouveau message', body: `${name} vous a répondu`, listingId: c.listingId, conversationId: c.id });
    }, demoSim.replyMs);
  }

  return {
    async conversations() {
      await delay();
      const me = requireMe(db);
      return db.conversations
        .filter((c) => c.userIds.includes(me) && !isBlocked(db, me, other(c, me)))
        .map((c) => project(db, c, me))
        .filter((c) => { const since = cleared.get(`${me}:${c.id}`); return !since || c.lastMessageAt > since; })
        .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    },
    async messages(conversationId) {
      await delay();
      const me = requireMe(db);
      const c = db.conversations.find((x) => x.id === conversationId && x.userIds.includes(me));
      if (!c) throw new RepoError('Conversation introuvable.', 'not_found');
      const since = cleared.get(`${me}:${conversationId}`);
      return [...(db.messages[conversationId] ?? [])]
        .filter((m) => !since || m.sentAt > since)
        .sort((a, b) => a.sentAt.localeCompare(b.sentAt));
    },
    async clearConversation(conversationId) {
      const me = requireMe(db);
      if (!db.conversations.some((x) => x.id === conversationId && x.userIds.includes(me))) {
        throw new RepoError('Conversation introuvable.', 'not_found');
      }
      cleared.set(`${me}:${conversationId}`, db.now().toISOString());
    },
    async send(conversationId, text) {
      const me = requireMe(db);
      const body = text.trim();
      if (!body) throw new RepoError('Écrivez un message.', 'empty');
      const { c, to } = writable(conversationId, me);
      const m = append(c, me, to, body.slice(0, 2000), null);
      scheduleReply(c, to, me, body);
      return m;
    },
    async sendPhoto(conversationId, photoUri) {
      const me = requireMe(db);
      if (!photoUri) throw new RepoError('Photo vide.', 'empty');
      const { c, to } = writable(conversationId, me);
      const m = append(c, me, to, '', { url: photoUri });
      scheduleReply(c, to, me, 'photo reçue merci');
      return m;
    },
    async conversationWith(userId, listingId) {
      const me = requireMe(db);
      if (userId === me) throw new RepoError('Vous ne pouvez pas vous écrire à vous-même.', 'self');
      if (!db.profiles[userId]) throw new RepoError('Membre introuvable.', 'not_found');
      if (isBlocked(db, me, userId)) throw new RepoError('Vous ne pouvez plus échanger de messages avec ce membre.', 'blocked');
      let c = db.conversations.find((x) => x.userIds.includes(me) && x.userIds.includes(userId) && x.listingId === listingId);
      if (!c) {
        c = { id: uuid(), listingId, otherUserId: userId, lastMessage: '', lastMessageAt: db.now().toISOString(), unreadCount: 0, userIds: [me, userId] };
        db.conversations.push(c);
      }
      return project(db, c, me);
    },
    async markRead(conversationId) {
      const me = requireMe(db);
      (s.unread[conversationId] ??= {})[me] = 0;
    },
    async peerReadAt(conversationId) {
      // Demo: the other member read everything up to their own last message.
      const me = requireMe(db);
      const theirs = (db.messages[conversationId] ?? []).filter((m) => m.senderId !== me).map((m) => m.sentAt).sort();
      return theirs.length ? theirs[theirs.length - 1] : null;
    },
    subscribe(conversationId, onMessage) {
      const set = (s.listeners[conversationId] ??= new Set());
      const me = db.me;
      // Only messages from the other member: my own come back from send().
      const l = (m: ChatMessage) => { if (m.senderId !== me) onMessage(m); };
      set.add(l);
      return () => { set.delete(l); };
    },
    async notifications() {
      await delay();
      const me = requireMe(db);
      return [...(db.notifications[me] ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async deleteNotification(id) {
      const me = requireMe(db);
      db.notifications[me] = (db.notifications[me] ?? []).filter((n) => n.id !== id);
    },
    async registerPushToken() { /* demo: no push */ },
    async unregisterPushToken() { /* demo: no push */ },
    async clearNotifications() {
      const me = requireMe(db);
      db.notifications[me] = [];
    },
    async markNotificationsRead() {
      const me = requireMe(db);
      db.notifications[me] = (db.notifications[me] ?? []).map((n) => ({ ...n, read: true }));
    },
  };
}

/** Conversations Awa ↔ Fatou_K (listing 1) and Awa ↔ SneakDak (listing 3, 1 unread), and Awa's notifications. */
export function seedMessages(db: DemoDB): void {
  const now = db.now();
  const t = now.getTime();
  const ago = (min: number) => new Date(t - min * 60_000).toISOString();
  const yesterday = (h: number, m = 0) => {
    const d = new Date(now); d.setDate(d.getDate() - 1); d.setHours(h, m, 0, 0); return d.toISOString();
  };
  const s = st(db);
  const robe = ids.conversation(1);
  const baskets = ids.conversation(2);
  const lines = (conv: UUID, rows: [UUID, string, string][]): ChatMessage[] =>
    rows.map(([sender, text, at]) => ({ id: uuid(), conversationId: conv, senderId: sender, text, sentAt: at, photo: null }));

  db.messages[robe] = lines(robe, [
    [ids.fatouK, 'Bonjour, la robe wax est toujours dispo ?', yesterday(17, 2)],
    [ids.awa, 'Oui toujours dispo', yesterday(17, 5)],
    [ids.fatouK, 'Dernier prix ?', yesterday(17, 9)],
    [ids.awa, '4000 possible si vous récupérez à Cocody, sinon 4500 livrée', yesterday(17, 12)],
    [ids.fatouK, 'Ok je prends en livraison', yesterday(18, 30)],
    [ids.fatouK, 'Sinon appelle-moi au 07 08 09 10 11, je te paie direct sur Wave', yesterday(18, 31)],
    [ids.awa, 'Parfait, je valide la commande de mon côté', yesterday(18, 42)],
  ]);
  db.messages[baskets] = lines(baskets, [
    [ids.awa, 'Salut ! Les Baskets Nike Air sont toujours disponibles en 42 ?', yesterday(20, 15)],
    [ids.sneak, "Oui toujours dispo. Je peux t'envoyer une photo de la semelle si tu veux.", yesterday(21, 3)],
  ]);
  const conv = (id: UUID, listingId: UUID, a: UUID, b: UUID): DemoConv => {
    const list = db.messages[id];
    const last = list[list.length - 1];
    return { id, listingId, otherUserId: b, lastMessage: last.text, lastMessageAt: last.sentAt, unreadCount: 0, userIds: [a, b] };
  };
  db.conversations.push(conv(robe, ids.listing(1), ids.awa, ids.fatouK), conv(baskets, ids.listing(3), ids.awa, ids.sneak));
  s.unread[baskets] = { [ids.awa]: 1 };

  const n = (i: number, p: Omit<AppNotification, 'id' | 'listingId' | 'orderId' | 'conversationId'> & Partial<AppNotification>): AppNotification =>
    ({ id: ids.notification(i), listingId: null, orderId: null, conversationId: null, ...p });
  db.notifications[ids.awa] = [
    n(1, { kind: 'counter_offer', title: 'Contre-offre reçue', body: 'Fatou_Elegance vous propose 8 500 FCFA pour le Boubou brodé', createdAt: ago(30), read: false, listingId: ids.listing(4) }),
    n(2, { kind: 'price_drop', title: 'Baisse de prix sur une envie', body: 'Boubou traditionnel brodé passe à 10 000 FCFA (−2 000)', createdAt: ago(120), read: false, listingId: ids.listing(4) }),
    n(3, { kind: 'new_in_size', title: 'Nouvel article dans votre taille', body: "Une robe M vient d'être publiée à Cocody", createdAt: ago(300), read: false }),
    n(4, { kind: 'message', title: 'Nouveau message', body: "SneakDak vous a répondu", createdAt: yesterday(21, 3), read: false, listingId: ids.listing(3), conversationId: baskets }),
    n(5, { kind: 'order_update', title: 'Tout est OK ?', body: 'La vendeuse indique vous avoir remis Boubou traditionnel brodé. Confirmez la réception, ou signalez un problème sous 72 h.', createdAt: ago(180), read: false, listingId: ids.listing(4), orderId: ids.order(3) }),
  ];
}
