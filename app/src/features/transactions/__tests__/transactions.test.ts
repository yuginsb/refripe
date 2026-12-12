import { beforeEach, describe, expect, it } from '@jest/globals';

import { createDemoRepo } from '@/api/demo';
import { demoSim } from '@/api/demo/messages';
import { ids, type DemoDB } from '@/api/demo/store';
import type { Repository } from '@/api/repository';

let clock: Date;
let repo: Repository;
let db: DemoDB;
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const as = (user: string) => { db.me = user; };

beforeEach(() => {
  Object.assign(demoSim, { replyMs: null, paymentMs: 4000, shipMs: 8000, sellerAnswerMs: null });
  clock = new Date('2026-12-05T10:00:00Z');
  ({ repo, db } = createDemoRepo(() => clock));
  as(ids.awa);
});

describe('offers', () => {
  it('seeds the two threads', async () => {
    const mine = await repo.offerThread(ids.listing(4));
    expect(mine?.rounds.map((r) => r.amount)).toEqual([7000, 8500]);
    const incoming = await repo.offerThreads('seller');
    expect(incoming.map((t) => t.listingId)).toContain(ids.listing(7));
  });

  it('limits a buyer to 3 offers and asks to wait for the seller', async () => {
    as(ids.karim);
    const l = ids.listing(3); // 8 000, SneakDak
    const t = await repo.makeOffer(l, 5000);
    await expect(repo.makeOffer(l, 5500)).rejects.toMatchObject({ code: 'awaiting_seller' });
    as(ids.sneak);
    await repo.respondToOffer(t.id, 'counter', 7500);
    as(ids.karim);
    await expect(repo.makeOffer(l, 4000)).rejects.toMatchObject({ code: 'invalid_amount' });
    await repo.makeOffer(l, 5500);
    as(ids.sneak);
    await repo.respondToOffer(t.id, 'counter', 7400);
    as(ids.karim);
    await repo.makeOffer(l, 6000);
    as(ids.sneak);
    // After 3 buyer offers the seller can only accept or refuse.
    await expect(repo.respondToOffer(t.id, 'counter', 7000)).rejects.toMatchObject({ code: 'counter_not_allowed' });
    as(ids.karim);
    await expect(repo.makeOffer(l, 6500)).rejects.toMatchObject({ code: 'offer_limit_reached' });
  });

  it('never refuses automatically below the floor', async () => {
    as(ids.karim);
    const t = await repo.makeOffer(ids.listing(4), 1000); // floor is 8 000
    expect(t.status).toBe('pending');
  });

  it('reserves the item for the buyer whose offer is accepted', async () => {
    as(ids.karim);
    const t = await repo.makeOffer(ids.listing(3), 7000);
    as(ids.sneak);
    const accepted = await repo.respondToOffer(t.id, 'accept');
    expect(accepted.status).toBe('accepted');
    const l = db.listings.find((x) => x.id === ids.listing(3))!;
    expect(l.reservedFor).toBe(ids.karim);
    expect(new Date(l.reservedUntil!).getTime() - clock.getTime()).toBe(2 * 3600_000);

    as(ids.awa);
    await expect(repo.createOrder(ids.listing(3), 'yango', 'wave', 'Yopougon, Selmer')).rejects.toMatchObject({ code: 'listing_reserved' });
    // Another buyer can't get an offer accepted meanwhile either.
    as(ids.fatou);
    const t2 = await repo.makeOffer(ids.listing(3), 7500);
    as(ids.sneak);
    await expect(repo.respondToOffer(t2.id, 'accept')).rejects.toMatchObject({ code: 'listing_reserved' });

    advance(2 * 3600_000 + 1000);
    as(ids.awa);
    await expect(repo.createOrder(ids.listing(3), 'yango', 'wave', 'Yopougon, Selmer')).resolves.toMatchObject({ status: 'PAYMENT_PENDING' });
  });

  it('lets the buyer accept a counter-offer', async () => {
    const t = await repo.respondToOffer(ids.thread(1), 'accept');
    expect(t.status).toBe('accepted');
    expect(t.rounds[t.rounds.length - 1]).toMatchObject({ by: 'buyer', action: 'accept', amount: 8500 });
  });
});

describe('orders', () => {
  it('freezes a 5 % commission and a 3 % protection fee on the negotiated price (6 500 → 4 500 : 225 / 4 275, fee 135 → 150 min)', async () => {
    as(ids.karim);
    const t = await repo.makeOffer(ids.listing(6), 4000);
    as(ids.second);
    await repo.respondToOffer(t.id, 'counter', 4500);
    as(ids.karim);
    await repo.respondToOffer(t.id, 'accept');
    const o = await repo.createOrder(ids.listing(6), 'yango', 'wave', 'Almadies, villa 4');
    expect(o).toMatchObject({ itemPrice: 4500, deliveryFee: 2500, deliveryAddress: 'Almadies, villa 4', commissionRate: 0.05, commissionAmount: 225, sellerNet: 4275, buyerFee: 150 });
  });

  it('home delivery needs an address; no relay point', async () => {
    as(ids.karim);
    await expect(repo.createOrder(ids.listing(6), 'yango', 'wave', ' ')).rejects.toMatchObject({ code: 'address_required' });
    await expect(repo.createOrder(ids.listing(6), 'relais', 'wave')).rejects.toMatchObject({ code: 'delivery_unavailable' });
  });

  it('uses the listed price without an accepted offer', async () => {
    as(ids.karim);
    const o = await repo.createOrder(ids.listing(1), 'main_propre', 'orange_money');
    expect(o).toMatchObject({ itemPrice: 4500, deliveryFee: 0, commissionAmount: 225, sellerNet: 4275, buyerFee: 150, status: 'PAYMENT_PENDING' });
    expect(db.listings.find((l) => l.id === ids.listing(1))!.status).toBe('reserved');
  });

  it('pays ~4 s after startPayment, then the simulated seller declares the hand-over', async () => {
    const o = await repo.createOrder(ids.listing(2), 'main_propre', 'wave');
    const session = await repo.startPayment(o.id);
    expect(session).toMatchObject({ amount: 2000 + 150, sandbox: true, maskedPhone: '07 07 •• •• 07' });
    expect((await repo.order(o.id)).status).toBe('PAYMENT_PENDING');
    advance(4000);
    const paid = await repo.order(o.id);
    expect(paid.status).toBe('AWAITING_SHIPMENT');
    expect(paid.history.map((h) => h.status)).toEqual(['PAYMENT_PENDING', 'PAID', 'AWAITING_SHIPMENT']);
    expect(paid.paymentReference).toMatch(/^WAVE-/);
    advance(8000);
    const handed = await repo.order(o.id);
    expect(handed.status).toBe('BUYER_VALIDATION');
    expect(new Date(handed.escrowReleaseAt!).getTime() - clock.getTime()).toBe(72 * 3600_000);
  });

  it('lets the buyer confirm before the seller declares anything, with no code', async () => {
    const o = await repo.createOrder(ids.listing(2), 'main_propre', 'wave');
    await repo.startPayment(o.id);
    advance(4000);
    expect((await repo.order(o.id)).status).toBe('AWAITING_SHIPMENT');
    const done = await repo.confirmReceived(o.id);
    expect(done.status).toBe('COMPLETED');
    expect(db.listings.find((l) => l.id === ids.listing(2))!.status).toBe('sold');
    await expect(repo.confirmReceived(o.id)).rejects.toMatchObject({ code: 'invalid_transition' });
  });

  it('only the seller declares the hand-over, only the buyer confirms', async () => {
    // Order 2: Awa sells to Karim.
    await expect(repo.confirmReceived(ids.order(2))).rejects.toMatchObject({ code: 'forbidden' });
    const o = await repo.markHandedOver(ids.order(2));
    expect(o.status).toBe('BUYER_VALIDATION');
    as(ids.karim);
    await expect(repo.markHandedOver(ids.order(2))).rejects.toBeTruthy();
    expect((await repo.confirmReceived(ids.order(2))).status).toBe('COMPLETED');
  });

  it('opens a dispute within the escrow window only', async () => {
    const o = await repo.openDispute(ids.order(3), 'not_as_described', 'Tache sur la manche', ['blob:1', 'blob:2']);
    expect(o.status).toBe('DISPUTED');
    expect(o.dispute).toMatchObject({ reason: 'not_as_described', photos: [{ url: 'blob:1' }, { url: 'blob:2' }] });
    // A disputed order is never released automatically.
    advance(100 * 3600_000);
    expect((await repo.order(ids.order(3))).status).toBe('DISPUTED');
  });

  it('closes the dispute window and releases the payout at escrowReleaseAt', async () => {
    advance(72 * 3600_000);
    await expect(repo.openDispute(ids.order(3), 'damaged', '', [])).rejects.toMatchObject({ code: 'dispute_window_closed' });
    expect((await repo.order(ids.order(3))).status).toBe('COMPLETED');
    await expect(repo.openDispute(ids.order(3), 'damaged', '', ['a', 'b', 'c', 'd'])).rejects.toBeTruthy();
  });

  it('refuses more than 3 dispute photos', async () => {
    await expect(repo.openDispute(ids.order(3), 'damaged', '', ['a', 'b', 'c', 'd'])).rejects.toMatchObject({ code: 'invalid_photos' });
  });

  it('completes on confirmation and accepts one review', async () => {
    const o = await repo.confirmReceived(ids.order(3));
    expect(o.status).toBe('COMPLETED');
    const r = await repo.submitReview(ids.order(3), 5, 'Parfait');
    expect(r.revieweeId).toBe(ids.fatou);
    await expect(repo.submitReview(ids.order(3), 4, 'Encore')).rejects.toMatchObject({ code: 'already_reviewed' });
    await expect(repo.submitReview(ids.order(1), 5, '')).rejects.toBeTruthy(); // not my purchase
  });
});

describe('messages', () => {
  it('lists conversations with unread counts and marks them read', async () => {
    const list = await repo.conversations();
    expect(list.map((c) => c.otherUserId)).toEqual([ids.sneak, ids.fatouK]);
    expect(list[0].unreadCount).toBe(1);
    await repo.markRead(ids.conversation(2));
    expect((await repo.conversations())[0].unreadCount).toBe(0);
  });

  it('creates a conversation once (empty until a message is sent, like my_conversations)', async () => {
    const c = await repo.conversationWith(ids.karim, ids.listing(7));
    expect((await repo.conversationWith(ids.karim, ids.listing(7))).id).toBe(c.id);
    expect((await repo.conversations()).find((x) => x.id === c.id)?.lastMessage).toBe('');
    await repo.send(c.id, 'Bonjour');
    expect((await repo.conversations())[0]).toMatchObject({ id: c.id, lastMessage: 'Bonjour' });
  });

  it('refuses messages between blocked members', async () => {
    await repo.block(ids.sneak);
    await expect(repo.send(ids.conversation(2), 'Salut')).rejects.toMatchObject({ code: 'blocked' });
  });
});
