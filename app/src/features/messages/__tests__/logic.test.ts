import type { Listing, OfferThread, Order } from '@/api/types';
import { fcfa } from '@/lib/money';
import { orderRef } from '@/lib/ref';

import { orderEvents, shouldPrefillOpener } from '../logic';

const ME = '11111111-1111-4111-8111-111111111111';
const SELLER = '22222222-2222-4222-8222-222222222222';
const listing = { id: '33333333-3333-4333-8333-333333333333', sellerId: SELLER } as Listing;
const order = (over: Partial<Order> = {}): Order => ({
  id: '44444444-4444-4444-8444-444444444444', listingId: listing.id, buyerId: ME, sellerId: SELLER, itemPrice: 2500,
  createdAt: '2026-12-20T10:00:00.000Z', history: [{ status: 'PAYMENT_PENDING', at: '2026-12-20T10:00:00.000Z' }], status: 'PAYMENT_PENDING',
  ...over,
} as Order);
const base = { me: ME, otherUserId: SELLER, listing, messageCount: 0, thread: null, orders: [] as Order[] };

describe('shouldPrefillOpener', () => {
  it('préremplit pour l’acheteur sur un fil vierge', () => {
    expect(shouldPrefillOpener(base)).toBe(true);
  });
  it('jamais pour le vendeur, même s’il ouvre la conversation', () => {
    expect(shouldPrefillOpener({ ...base, me: SELLER, otherUserId: ME })).toBe(false);
  });
  it('pas de message prérempli si le fil a déjà un message, une offre ou une commande', () => {
    expect(shouldPrefillOpener({ ...base, messageCount: 1 })).toBe(false);
    const thread = { rounds: [{ by: 'buyer', action: 'offer', amount: 2000, at: '2026-12-20T09:00:00.000Z' }] } as unknown as OfferThread;
    expect(shouldPrefillOpener({ ...base, thread })).toBe(false);
    expect(shouldPrefillOpener({ ...base, orders: [order({ status: 'CANCELLED' })] })).toBe(false);
  });
  it('pas d’annonce, ou l’autre membre n’en est pas le vendeur : rien', () => {
    expect(shouldPrefillOpener({ ...base, listing: null })).toBe(false);
    expect(shouldPrefillOpener({ ...base, otherUserId: '55555555-5555-4555-8555-555555555555' })).toBe(false);
  });
});

describe('orderEvents', () => {
  it('commande passée, paiement (fusionné), remise, fin', () => {
    const o = order({
      status: 'COMPLETED',
      history: [
        { status: 'PAYMENT_PENDING', at: '2026-12-20T10:00:00.000Z' },
        { status: 'PAID', at: '2026-12-20T10:01:00.000Z' },
        { status: 'AWAITING_SHIPMENT', at: '2026-12-20T10:01:00.000Z' },
        { status: 'DELIVERED', at: '2026-12-20T12:00:00.000Z' },
        { status: 'BUYER_VALIDATION', at: '2026-12-20T12:00:00.000Z' },
        { status: 'COMPLETED', at: '2026-12-20T13:00:00.000Z' },
      ],
    });
    const ev = orderEvents(o);
    expect(ev.map((e) => e.label)).toEqual([
      `Commande passée : ${orderRef(o.id)}, ${fcfa(2500)}`, 'Paiement confirmé', 'Article remis', 'Commande terminée',
    ]);
    expect(ev[0].at).toBe(o.createdAt);
  });
  it('annulation et litige', () => {
    const ev = orderEvents(order({ history: [{ status: 'PAYMENT_PENDING', at: 'a' }, { status: 'CANCELLED', at: 'b' }] }));
    expect(ev.map((e) => e.status)).toEqual(['CREATED', 'CANCELLED']);
    expect(orderEvents(order({ history: [{ status: 'DISPUTED', at: 'c' }] }))[1].label).toBe('Litige ouvert');
  });
});
