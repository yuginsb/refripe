// OWNER: TRANSACTIONS (docs/APP-AGENTS.md). Implements OrdersRepo on the in-memory DemoDB.
// Same rules as the server (create_order, payment-init sandbox, advance_order, confirm_received, mark_handed_over, open_dispute,
// submit_review, release_escrow): commission frozen at creation, 4-digit hand-off code visible to the buyer
// only, DELIVERED → BUYER_VALIDATION with escrow release after config.escrowHours, disputes freeze the payout.
// Time-based steps (payment ~4 s, simulated seller shipping ~8 s, escrow release) are applied on read,
// from the injected clock.
import { RepoError, type OrdersRepo } from '../repository';
import type { DisputeReason, Order, OrderStatus, PaymentMethod, Review, UUID } from '../types';
import { fcfa, sellerNet } from '@/lib/money';
import { delay, ids, requireMe, uuid, type DemoDB } from './store';
import { demoSim, isBlocked, notify } from './messages';
import { acceptedAmount, reservedForOther } from './offers';
import { homeDeliveryTerms } from '@/lib/catalog';
import { priceOrder, qualifyReferral, releasePerks } from './referral';

const HAPPY: OrderStatus[] = ['PAYMENT_PENDING', 'PAID', 'AWAITING_SHIPMENT', 'SHIPPED', 'DELIVERED', 'BUYER_VALIDATION', 'COMPLETED'];
const LABEL: Record<OrderStatus, string> = {
  PAYMENT_PENDING: 'Paiement en attente', PAID: 'Payée', AWAITING_SHIPMENT: 'À remettre', SHIPPED: 'Chez le coursier',
  DELIVERED: 'Remise', BUYER_VALIDATION: 'À confirmer', COMPLETED: 'Terminée', CANCELLED: 'Annulée',
  DISPUTED: 'Litige en cours', RETURN_PENDING: 'Retour en cours', REFUNDED: 'Remboursée',
};

interface OrderState {
  paymentDue: Record<UUID, number>;   // order id → when the simulated payment succeeds
  shipDue: Record<UUID, number>;      // order id → when the simulated seller declares « Article remis »
}
const states = new WeakMap<DemoDB, OrderState>();
function st(db: DemoDB): OrderState {
  let s = states.get(db);
  if (!s) { s = { paymentDue: {}, shipDue: {} }; states.set(db, s); }
  return s;
}

export const orderTotal = (o: Pick<Order, 'itemPrice' | 'deliveryFee' | 'buyerFee'>) => o.itemPrice + o.deliveryFee + (o.buyerFee ?? 0);

function canMove(from: OrderStatus, to: OrderStatus): boolean {
  const a = HAPPY.indexOf(from), b = HAPPY.indexOf(to);
  if (a >= 0 && b === a + 1) return true;
  switch (to) {
    case 'CANCELLED': return ['PAYMENT_PENDING', 'PAID', 'AWAITING_SHIPMENT'].includes(from);
    case 'COMPLETED': return from === 'DELIVERED' || from === 'DISPUTED';
    case 'REFUNDED': return ['DISPUTED', 'RETURN_PENDING', 'CANCELLED'].includes(from);
    case 'RETURN_PENDING': return ['DELIVERED', 'BUYER_VALIDATION', 'DISPUTED'].includes(from);
    default: return false;
  }
}


export function demoOrders(db: DemoDB): OrdersRepo {
  const s = st(db);
  const find = (id: UUID) => db.orders.find((o) => o.id === id);

  /** Status change + side effects, like private.transition_order. */
  /** `quiet`: the buyer confirmed herself, no « Tout est OK ? » to send. */
  function apply(o: Order, status: OrderStatus, atMs = db.now().getTime(), quiet = false) {
    const at = new Date(atMs).toISOString();
    o.status = status;
    o.history.push({ status, at });
    const l = db.listings.find((x) => x.id === o.listingId);
    switch (status) {
      case 'PAID': {
        o.paymentReference = `${o.payment === 'wave' ? 'WAVE' : 'OM'}-${uuid().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
        notify(db, o.buyerId, { kind: 'order_update', title: 'Paiement confirmé', body: `${fcfa(orderTotal(o))} protégés jusqu'à la réception de ${o.listingTitle}`, listingId: o.listingId, orderId: o.id, createdAt: at });
        notify(db, o.sellerId, { kind: 'new_sale', title: 'Nouvelle vente', body: `${o.listingTitle} a été payé. Vous recevrez ${fcfa(o.sellerNet)} (frais ReFripe déduits). Préparez la remise.`, listingId: o.listingId, orderId: o.id, createdAt: at });
        o.status = 'AWAITING_SHIPMENT';
        o.history.push({ status: 'AWAITING_SHIPMENT', at });
        if (demoSim.shipMs !== null && o.sellerId !== db.me) s.shipDue[o.id] = atMs + demoSim.shipMs;
        break;
      }
      case 'SHIPPED':
        notify(db, o.buyerId, { kind: 'order_update', title: 'Article confié au coursier', body: `${o.listingTitle} est en route. À la réception, appuyez sur « J'ai reçu l'article ».`, listingId: o.listingId, orderId: o.id, createdAt: at });
        break;
      case 'DELIVERED':
        o.escrowReleaseAt = new Date(atMs + db.config.escrowHours * 3600_000).toISOString();
        o.status = 'BUYER_VALIDATION';
        o.history.push({ status: 'BUYER_VALIDATION', at });
        if (!quiet) notify(db, o.buyerId, { kind: 'order_update', title: 'Tout est OK ?', body: `La vendeuse indique vous avoir remis ${o.listingTitle}. Confirmez la réception, ou signalez un problème sous ${db.config.escrowHours} h. Sans réponse, elle sera payée.`, listingId: o.listingId, orderId: o.id, createdAt: at });
        break;
      case 'COMPLETED':
        if (l) l.status = 'sold';
        qualifyReferral(db, o);
        break;
      case 'CANCELLED': case 'REFUNDED':
        if (l && l.status === 'reserved') l.status = 'active';
        releasePerks(db, o.id);
        break;
      default:
    }
  }

  /** Applies whatever is due at the current clock: simulated payment, simulated shipping, escrow release. */
  function tick() {
    const now = db.now().getTime();
    for (const o of db.orders) {
      const pay = s.paymentDue[o.id];
      if (pay !== undefined && pay <= now && o.status === 'PAYMENT_PENDING') { delete s.paymentDue[o.id]; apply(o, 'PAID', pay); }
      const ship = s.shipDue[o.id];
      if (ship !== undefined && ship <= now && o.status === 'AWAITING_SHIPMENT') { delete s.shipDue[o.id]; apply(o, 'DELIVERED', ship); }
      if ((o.status === 'BUYER_VALIDATION' || o.status === 'DELIVERED') && o.escrowReleaseAt && new Date(o.escrowReleaseAt).getTime() <= now) {
        apply(o, 'COMPLETED', new Date(o.escrowReleaseAt).getTime());
      }
    }
  }

  /** What the signed-in member may see: the dispute is joined. */
  function visible(o: Order): Order {
    const d = db.disputes[o.id];
    return {
      ...o,
      history: [...o.history],
      dispute: d ? { reason: d.reason, details: d.details, photos: d.photos.map((url) => ({ url })), openedAt: d.openedAt } : null,
    };
  }

  function mine(id: UUID, me: UUID): Order {
    tick();
    const o = find(id);
    if (!o || (o.buyerId !== me && o.sellerId !== me)) throw new RepoError('Commande introuvable.', 'not_found');
    return o;
  }

  return {
    async createOrder(listingId, delivery, payment, address) {
      await delay();
      const me = requireMe(db);
      tick();
      const l = db.listings.find((x) => x.id === listingId);
      if (!l || l.status === 'removed') throw new RepoError('Annonce introuvable.', 'not_found');
      if (l.sellerId === me) throw new RepoError('Vous ne pouvez pas acheter votre propre annonce.', 'own_listing');
      if (l.status !== 'active') throw new RepoError('Cet article vient d’être réservé ou vendu.', 'listing_unavailable');
      if (reservedForOther(l, me, db.now())) {
        const d = new Date(l.reservedUntil!);
        throw new RepoError(`Réservé pour une autre acheteuse jusqu'à ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}.`, 'listing_reserved');
      }
      if (isBlocked(db, me, l.sellerId)) throw new RepoError('Vous ne pouvez pas acheter à ce membre.', 'blocked');
      if (!l.deliveryMethods.includes(delivery)) throw new RepoError('Ce mode de livraison n’est pas proposé pour cet article.', 'delivery_unavailable');
      if (delivery === 'relais') throw new RepoError('Le point relais n’est pas encore disponible.', 'delivery_unavailable');
      if (delivery === 'yango' && (address ?? '').trim().length < 5) throw new RepoError('Indiquez votre adresse de livraison.', 'address_required');
      const thread = db.threads.find((t) => t.listingId === listingId && t.buyerId === me && t.status === 'accepted');
      const itemPrice = Math.min(acceptedAmount(thread) ?? l.price, l.price);
      const id = uuid();
      const pricing = priceOrder(db, id, me, l.sellerId, itemPrice);
      const { commission, net } = sellerNet(itemPrice, pricing.commissionRate);
      const now = db.now().toISOString();
      const me_ = db.profiles[me];
      const o: Order = {
        id, listingId: l.id, listingTitle: l.title, listingPhoto: l.photos[0] ?? null,
        sellerId: l.sellerId, buyerId: me, buyerName: me_?.firstName || me_?.username || 'Moi',
        itemPrice,
        deliveryFee: delivery === 'yango' ? homeDeliveryTerms(l, db.config.deliveryFees.yango ?? 0).amount : db.config.deliveryFees[delivery] ?? 0,
        deliveryPayOnArrival: delivery === 'yango' && homeDeliveryTerms(l, 0).onArrival,
        delivery, payment,
        deliveryAddress: delivery === 'yango' ? (address ?? '').trim() : null,
        status: 'PAYMENT_PENDING', history: [{ status: 'PAYMENT_PENDING', at: now }], createdAt: now,
        ...pricing, commissionAmount: commission, sellerNet: net,
        escrowReleaseAt: null, paymentReference: null, dispute: null,
      };
      db.orders.unshift(o);
      l.status = 'reserved';
      return visible(o);
    },
    async startPayment(orderId) {
      await delay();
      const me = requireMe(db);
      const o = mine(orderId, me);
      if (o.buyerId !== me) throw new RepoError('Commande introuvable.', 'not_found');
      if (o.status !== 'PAYMENT_PENDING') throw new RepoError('Cette commande est déjà payée.', 'invalid_state');
      if (demoSim.paymentMs !== null && s.paymentDue[o.id] === undefined) s.paymentDue[o.id] = db.now().getTime() + demoSim.paymentMs;
      const phone = db.paymentPhones[me];
      return {
        orderId: o.id, method: o.payment as PaymentMethod, amount: orderTotal(o),
        checkoutUrl: null, ussdCode: o.payment === 'orange_money' ? '#144*82#' : null,
        maskedPhone: maskPhone(phone), sandbox: true,
      };
    },
    async orders(role) {
      await delay();
      const me = requireMe(db);
      tick();
      return db.orders
        .filter((o) => (role === 'buyer' ? o.buyerId === me : o.sellerId === me))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(visible);
    },
    async conversationOrders(listingId, otherUserId) {
      await delay(80);
      const me = requireMe(db);
      tick();
      return db.orders
        .filter((o) => o.listingId === listingId
          && ((o.buyerId === me && o.sellerId === otherUserId) || (o.sellerId === me && o.buyerId === otherUserId)))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map(visible);
    },
    async order(id) {
      await delay(80);
      return visible(mine(id, requireMe(db)));
    },
    async advanceOrder(id, to) {
      await delay();
      const me = requireMe(db);
      const o = mine(id, me);
      if (!canMove(o.status, to)) throw new RepoError(`Impossible de passer de « ${LABEL[o.status]} » à « ${LABEL[to]} ».`, 'invalid_transition');
      if (to !== 'CANCELLED') throw new RepoError('Action non autorisée.', 'forbidden');
      if (to === 'CANCELLED' && o.status === 'PAYMENT_PENDING' && o.buyerId !== me) throw new RepoError('Action non autorisée.', 'forbidden');
      if (to === 'CANCELLED') delete s.paymentDue[o.id];
      apply(o, to);
      return visible(o);
    },
    async cancelUnavailable(id) {
      await delay();
      const me = requireMe(db);
      const o = mine(id, me);
      if (o.sellerId !== me) throw new RepoError('Action non autorisée.', 'forbidden');
      if (!['PAID', 'AWAITING_SHIPMENT'].includes(o.status)) throw new RepoError('Cette commande ne peut plus être annulée : l’article a déjà été remis.', 'invalid_transition');
      apply(o, 'CANCELLED');
      const l = db.listings.find((x) => x.id === o.listingId);
      if (l) l.status = 'removed';
      return visible(o);
    },
    async confirmReceived(orderId) {
      await delay();
      const me = requireMe(db);
      const o = mine(orderId, me);
      if (o.buyerId !== me) throw new RepoError("Seule l'acheteuse confirme la réception.", 'forbidden');
      if (!['AWAITING_SHIPMENT', 'SHIPPED', 'DELIVERED', 'BUYER_VALIDATION'].includes(o.status)) {
        throw new RepoError(`Action impossible : la commande est « ${LABEL[o.status]} ».`, 'invalid_transition');
      }
      delete s.shipDue[o.id];
      if (o.status === 'AWAITING_SHIPMENT' || o.status === 'SHIPPED') apply(o, 'DELIVERED', undefined, true);
      apply(o, 'COMPLETED');
      notify(db, o.sellerId, { kind: 'order_update', title: 'Vente terminée', body: `${fcfa(o.sellerNet)} pour ${o.listingTitle} vont être versés sur votre numéro Mobile Money. Vous serez prévenu à l’envoi.`, listingId: o.listingId, orderId: o.id });
      return visible(o);
    },
    async markHandedOver(orderId) {
      await delay();
      const me = requireMe(db);
      const o = mine(orderId, me);
      if (o.sellerId !== me) throw new RepoError('Seule la vendeuse déclare la remise.', 'forbidden');
      if (o.status !== 'AWAITING_SHIPMENT' && o.status !== 'SHIPPED') throw new RepoError(`Action impossible : la commande est « ${LABEL[o.status]} ».`, 'invalid_transition');
      apply(o, 'DELIVERED');
      return visible(o);
    },
    async openDispute(orderId, reason: DisputeReason, details, photoUris) {
      await delay();
      const me = requireMe(db);
      const o = find(orderId);
      if (!o || (o.buyerId !== me && o.sellerId !== me)) throw new RepoError('Commande introuvable.', 'not_found');
      if (o.buyerId !== me) throw new RepoError("Seule l'acheteuse peut ouvrir un litige.", 'forbidden');
      if (db.disputes[o.id]) throw new RepoError('Un litige est déjà ouvert pour cette commande.', 'already_disputed');
      if (o.escrowReleaseAt && new Date(o.escrowReleaseAt) <= db.now()) {
        tick();
        throw new RepoError('Le délai pour signaler un problème est dépassé.', 'dispute_window_closed');
      }
      if (o.status !== 'DELIVERED' && o.status !== 'BUYER_VALIDATION') throw new RepoError(`Un litige ne peut être ouvert qu’après la remise (« ${LABEL[o.status]} »).`, 'invalid_state');
      if (photoUris.length > 3) throw new RepoError('3 photos maximum.', 'invalid_photos');
      db.disputes[o.id] = { reason, details: details.trim().slice(0, 2000), photos: [...photoUris], openedAt: db.now().toISOString() };
      apply(o, 'DISPUTED');
      notify(db, o.sellerId, { kind: 'order_update', title: 'Litige ouvert', body: `Un problème est signalé sur ${o.listingTitle}. Le versement est suspendu.`, listingId: o.listingId, orderId: o.id });
      return visible(o);
    },
    async submitReview(orderId, rating, comment) {
      await delay();
      const me = requireMe(db);
      const o = mine(orderId, me);
      if (o.buyerId !== me) throw new RepoError("Seule l'acheteuse peut noter la vendeuse.", 'forbidden');
      if (o.status !== 'COMPLETED') throw new RepoError('Vous pourrez noter une fois la commande terminée.', 'invalid_state');
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new RepoError('Choisissez de 1 à 5 étoiles.', 'invalid_rating');
      if (db.reviews.some((r) => r.orderId === orderId)) throw new RepoError('Vous avez déjà noté cette commande.', 'already_reviewed');
      const review: Review = { id: uuid(), orderId, reviewerId: me, revieweeId: o.sellerId, rating, comment: comment.trim().slice(0, 500), createdAt: db.now().toISOString() };
      db.reviews.push(review);
      const p = db.profiles[o.sellerId];
      if (p) {
        const n = p.reviewCount;
        db.profiles[o.sellerId] = { ...p, reviewCount: n + 1, rating: Math.min(5, (p.rating * n + rating) / (n + 1)) };
      }
      return review;
    },
  };
}

/** "+2250707070707" → "07 07 •• •• 07"; Senegal "+221771234567" → "77 ••• •• 67". */
export function maskPhone(phone: string | undefined | null): string | null {
  if (!phone) return null;
  const d = phone.replace(/\D/g, '');
  if (d.startsWith('225') && d.length === 13) { const x = d.slice(3); return `${x.slice(0, 2)} ${x.slice(2, 4)} •• •• ${x.slice(8, 10)}`; }
  if (d.startsWith('221') && d.length === 12) { const x = d.slice(3); return `${x.slice(0, 2)} ••• •• ${x.slice(7, 9)}`; }
  return d.length > 4 ? `•• ${d.slice(-2)}` : null;
}

/** Orders 1–5 of the former demo (Awa sells 1–2, buys 3–5), hand-off codes 4821 (order 2) and 7315 (order 3). */
export function seedOrders(db: DemoDB): void {
  const now = db.now();
  const t = now.getTime();
  const ago = (h: number) => new Date(t - h * 3600_000);
  const yesterday = (h: number, m = 0) => { const d = new Date(now); d.setDate(d.getDate() - 1); d.setHours(h, m, 0, 0); return d; };
  const past = (month: number, day: number, hour = 14) => {
    const d = new Date(now.getFullYear(), month - 1, day, hour);
    if (d > now) d.setFullYear(d.getFullYear() - 1);
    return d;
  };
  const plus = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);
  const rate = db.config.commissionRate;

  const order = (n: number, listingN: number, buyer: UUID, buyerName: string, price: number,
    delivery: Order['delivery'], payment: Order['payment'], history: [OrderStatus, Date][]): Order => {
    const l = db.listings.find((x) => x.id === ids.listing(listingN))!;
    const { commission, net } = sellerNet(price, rate);
    const delivered = history.find(([s]) => s === 'DELIVERED')?.[1];
    const paid = history.some(([s]) => s === 'PAID');
    return {
      id: ids.order(n), listingId: l.id, listingTitle: l.title, listingPhoto: l.photos[0] ?? null,
      sellerId: l.sellerId, buyerId: buyer, buyerName, itemPrice: price, deliveryFee: db.config.deliveryFees[delivery],
      delivery, payment, status: history[history.length - 1][0],
      history: history.map(([status, at]) => ({ status, at: at.toISOString() })), createdAt: history[0][1].toISOString(),
      commissionRate: rate, commissionAmount: commission, sellerNet: net, buyerFee: 0,
      escrowReleaseAt: delivered ? new Date(delivered.getTime() + db.config.escrowHours * 3600_000).toISOString() : null,
      paymentReference: paid ? `${payment === 'wave' ? 'WAVE' : 'OM'}-DEMO${1000 + n}` : null, dispute: null,
    };
  };
  const y1 = yesterday(18, 40);
  const d3 = new Date(t - 3 * 86400_000);
  const y10 = yesterday(10);
  db.orders.push(
    order(1, 1, ids.fatouK, 'Fatou K.', 4500, 'yango', 'wave',
      [['PAYMENT_PENDING', y1], ['PAID', plus(y1, 1)], ['AWAITING_SHIPMENT', plus(y1, 1)]]),
    order(2, 5, ids.karim, 'Karim D.', 3000, 'yango', 'orange_money',
      [['PAYMENT_PENDING', d3], ['PAID', plus(d3, 1)], ['AWAITING_SHIPMENT', plus(d3, 1)], ['SHIPPED', ago(48)]]),
    order(3, 4, ids.awa, 'Awa', 9000, 'yango', 'wave',
      [['PAYMENT_PENDING', y10], ['PAID', plus(y10, 1)], ['AWAITING_SHIPMENT', plus(y10, 1)], ['SHIPPED', yesterday(16)],
        ['DELIVERED', ago(3)], ['BUYER_VALIDATION', ago(3)]]),
    order(4, 3, ids.awa, 'Awa', 8000, 'yango', 'wave',
      [['PAYMENT_PENDING', past(7, 12)], ['PAID', past(7, 12)], ['AWAITING_SHIPMENT', past(7, 12)], ['SHIPPED', past(7, 13)],
        ['DELIVERED', past(7, 14)], ['BUYER_VALIDATION', past(7, 14)], ['COMPLETED', past(7, 16)]]),
    order(5, 6, ids.awa, 'Awa', 6500, 'main_propre', 'orange_money',
      [['PAYMENT_PENDING', past(6, 2)], ['PAID', past(6, 2)], ['AWAITING_SHIPMENT', past(6, 2)], ['SHIPPED', past(6, 3)],
        ['DELIVERED', past(6, 4)], ['BUYER_VALIDATION', past(6, 4)], ['COMPLETED', past(6, 5)]]),
  );
}
