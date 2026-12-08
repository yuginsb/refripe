// Loads the Messages tab: "À faire" (orders and offers waiting for me) + conversations with their member and listing.
import { repo } from '@/api';
import type { Conversation, Listing, Photo, Profile, UUID } from '@/api/types';
import { countdown } from '@/lib/dates';
import { fcfa } from '@/lib/money';
import type { IconName } from '@/ui';

import { awaitingBuyer, awaitingSeller, lastRound } from '../transactions/logic';

export type TodoTarget =
  | { kind: 'order'; orderId: UUID }
  | { kind: 'chat'; userId: UUID; listingId: UUID }
  | { kind: 'pay'; listingId: UUID }
  | { kind: 'offers'; listingId: UUID }
  | { kind: 'review'; orderId: UUID };

export interface TodoItem {
  key: string;
  icon: IconName;
  label: string;        // "Réception à confirmer"
  detail: string;       // "Boubou brodé · 2 j 14 h"
  at: string;
  photo: Photo | null;
  photoId: UUID;
  target: TodoTarget;
}

export interface Inbox {
  todo: TodoItem[];
  conversations: Conversation[];
  profiles: Record<UUID, Profile>;
  listings: Record<UUID, Listing>;
}

export async function loadInbox(now: Date = new Date()): Promise<Inbox> {
  const [bought, sold, asBuyer, asSeller, conversations] = await Promise.all([
    repo.orders('buyer'), repo.orders('seller'), repo.offerThreads('buyer'), repo.offerThreads('seller'), repo.conversations(),
  ]);
  const listingIds = new Set<UUID>();
  [...asBuyer, ...asSeller].forEach((t) => listingIds.add(t.listingId));
  conversations.forEach((c) => c.listingId && listingIds.add(c.listingId));
  const listings: Record<UUID, Listing> = {};
  await Promise.all([...listingIds].map(async (id) => {
    try { listings[id] = await repo.listing(id); } catch { /* removed listing */ }
  }));
  const userIds = new Set<UUID>([...conversations.map((c) => c.otherUserId), ...asSeller.map((t) => t.buyerId), ...asBuyer.map((t) => t.sellerId)]);
  const profiles = userIds.size ? await repo.profiles([...userIds]).catch(() => ({} as Record<UUID, Profile>)) : {};

  const todo: TodoItem[] = [];
  for (const o of bought) {
    if ((o.status === 'DELIVERED' || o.status === 'BUYER_VALIDATION')) {
      todo.push({ key: `o${o.id}`, icon: 'checkmark-circle-outline', label: 'Réception à confirmer', detail: o.escrowReleaseAt ? `${o.listingTitle}, ${countdown(o.escrowReleaseAt, now)}` : o.listingTitle, at: o.escrowReleaseAt ?? o.createdAt, photo: o.listingPhoto, photoId: o.listingId, target: { kind: 'order', orderId: o.id } });
    } else if (o.status === 'SHIPPED') {
      todo.push({ key: `o${o.id}`, icon: 'key-outline', label: 'Code de retrait', detail: o.listingTitle, at: o.createdAt, photo: o.listingPhoto, photoId: o.listingId, target: { kind: 'order', orderId: o.id } });
    } else if (o.status === 'PAYMENT_PENDING') {
      todo.push({ key: `o${o.id}`, icon: 'card-outline', label: 'Paiement à finir', detail: o.listingTitle, at: o.createdAt, photo: o.listingPhoto, photoId: o.listingId, target: { kind: 'order', orderId: o.id } });
    }
  }
  // Finished purchases without a review yet (the 3 most recent).
  const done = bought.filter((o) => o.status === 'COMPLETED').slice(0, 3);
  const reviewed = await Promise.all(done.map((o) => repo.reviews(o.sellerId).then((rs) => rs.some((r) => r.orderId === o.id)).catch(() => true)));
  done.forEach((o, k) => {
    if (!reviewed[k]) todo.push({ key: `r${o.id}`, icon: 'star-outline', label: 'Avis à donner', detail: o.listingTitle, at: o.createdAt, photo: o.listingPhoto, photoId: o.listingId, target: { kind: 'review', orderId: o.id } });
  });
  for (const o of sold) {
    if (o.status === 'AWAITING_SHIPMENT') {
      todo.push({ key: `o${o.id}`, icon: 'cube-outline', label: 'À expédier', detail: `${o.listingTitle}, ${o.buyerName}`, at: o.createdAt, photo: o.listingPhoto, photoId: o.listingId, target: { kind: 'order', orderId: o.id } });
    } else if (o.status === 'SHIPPED') {
      todo.push({ key: `o${o.id}`, icon: 'keypad-outline', label: 'Remise : saisir le code', detail: `${o.listingTitle}, ${o.buyerName}`, at: o.createdAt, photo: o.listingPhoto, photoId: o.listingId, target: { kind: 'order', orderId: o.id } });
    }
  }
  for (const t of asSeller) {
    const l = listings[t.listingId];
    if (!l || !awaitingSeller(t)) continue;
    const who = profiles[t.buyerId]?.firstName || profiles[t.buyerId]?.username || '';
    todo.push({ key: `t${t.id}`, icon: 'pricetag-outline', label: `Offre : ${fcfa(lastRound(t)!.amount)}`, detail: who ? `${l.title}, ${who}` : l.title, at: t.updatedAt, photo: l.photos[0] ?? null, photoId: l.id, target: { kind: 'offers', listingId: l.id } });
  }
  for (const t of asBuyer) {
    const l = listings[t.listingId];
    if (!l) continue;
    if (awaitingBuyer(t)) {
      todo.push({ key: `t${t.id}`, icon: 'swap-horizontal-outline', label: `Contre-offre : ${fcfa(lastRound(t)!.amount)}`, detail: l.title, at: t.updatedAt, photo: l.photos[0] ?? null, photoId: l.id, target: { kind: 'chat', userId: t.sellerId, listingId: l.id } });
    } else if (t.status === 'accepted' && l.status === 'active' && l.reservedFor && l.reservedUntil && new Date(l.reservedUntil) > now) {
      todo.push({ key: `t${t.id}`, icon: 'bag-check-outline', label: `Offre acceptée : ${fcfa(lastRound(t)!.amount)}`, detail: `${l.title}, ${countdown(l.reservedUntil, now)}`, at: t.updatedAt, photo: l.photos[0] ?? null, photoId: l.id, target: { kind: 'pay', listingId: l.id } });
    }
  }
  todo.sort((a, b) => b.at.localeCompare(a.at));
  return { todo, conversations: conversations.filter((c) => c.lastMessage !== ''), profiles, listings };
}
