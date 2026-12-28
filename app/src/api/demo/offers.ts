// OWNER: TRANSACTIONS (docs/APP-AGENTS.md). Implements OffersRepo on the in-memory DemoDB.
// Same rules as the server (make_offer / respond_offer, docs/BACKEND.md §9): max 3 buyer offers, a new offer
// must beat the previous one, meeting a counter accepts it, an accepted offer reserves the item for
// config.reservationHours. The seller's floor (minOffer) is never revealed: no automatic refusal.
// Demo only: when someone else sells, a simulated seller answers `demoSim.sellerAnswerMs` later (applied on read).
import { RepoError, type OffersRepo } from '../repository';
import type { FCFA, Listing, OfferThread, UUID } from '../types';
import { fcfa } from '@/lib/money';
import { delay, ids, requireMe, uuid, type DemoDB } from './store';
import { demoSim, notify } from './messages';

export const MAX_BUYER_OFFERS = 3;

const step = (price: FCFA) => (price >= 6000 ? 500 : 250);
const roundTo = (v: number, s: number) => Math.round(v / s) * s;
const buyerCount = (t: OfferThread) => t.rounds.filter((r) => r.by === 'buyer').length;
const lastBuyer = (t: OfferThread) => [...t.rounds].reverse().find((r) => r.by === 'buyer');

/** Amount agreed in an accepted thread, or null. */
export function acceptedAmount(t: OfferThread | null | undefined): FCFA | null {
  if (!t || t.status !== 'accepted') return null;
  return [...t.rounds].reverse().find((r) => r.action === 'accept')?.amount ?? null;
}

export function reservedForOther(l: Listing, buyer: UUID, now: Date): boolean {
  return !!l.reservedUntil && !!l.reservedFor && l.reservedFor !== buyer && new Date(l.reservedUntil) > now;
}

const hm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function reserve(db: DemoDB, l: Listing, buyer: UUID) {
  const now = db.now();
  if (reservedForOther(l, buyer, now)) {
    throw new RepoError(`Article déjà réservé pour une autre acheteuse jusqu'à ${hm(l.reservedUntil!)}.`, 'listing_reserved');
  }
  l.reservedUntil = new Date(now.getTime() + db.config.reservationHours * 3600_000).toISOString();
  l.reservedFor = buyer;
}

const pending = new WeakMap<DemoDB, Record<UUID, number>>();
const dueMap = (db: DemoDB) => { let m = pending.get(db); if (!m) { m = {}; pending.set(db, m); } return m; };

/** Simulated seller answers that are due (demo only; applied when threads are read). */
function runSimulatedSellers(db: DemoDB) {
  const due = dueMap(db);
  const now = db.now();
  for (const [id, at] of Object.entries(due)) {
    if (at > now.getTime()) continue;
    delete due[id];
    const t = db.threads.find((x) => x.id === id);
    const l = t && db.listings.find((x) => x.id === t.listingId);
    if (!t || !l || t.status !== 'pending' || t.rounds[t.rounds.length - 1]?.by !== 'buyer') continue;
    const s = step(l.price);
    const buyer = lastBuyer(t)!.amount;
    const highEnough = buyer >= roundTo(l.price * 0.9, s);
    const at2 = new Date(at).toISOString();
    const seller = db.profiles[l.sellerId]?.username ?? 'La vendeuse';
    if (highEnough || buyerCount(t) >= MAX_BUYER_OFFERS) {
      if (highEnough || buyer >= (l.minOffer ?? 0)) {
        try { reserve(db, l, t.buyerId); } catch { continue; }
        t.rounds.push({ by: 'seller', amount: buyer, action: 'accept', at: at2 });
        t.status = 'accepted';
        notify(db, t.buyerId, { kind: 'offer_accepted', title: 'Offre acceptée', body: `${seller} a accepté ${fcfa(buyer)} pour ${l.title}. Réservé pour vous ${db.config.reservationHours} h.`, listingId: l.id, createdAt: at2 });
      } else {
        t.rounds.push({ by: 'seller', amount: buyer, action: 'refuse', at: at2 });
        t.status = 'refused';
        notify(db, t.buyerId, { kind: 'offer_refused', title: 'Offre refusée', body: `${seller} a refusé votre offre pour ${l.title}`, listingId: l.id, createdAt: at2 });
      }
    } else {
      let counter = roundTo((buyer + l.price) / 2, s);
      if (counter <= buyer) counter = buyer + s;
      if (counter >= l.price) counter = l.price - s;
      t.rounds.push({ by: 'seller', amount: counter, action: 'counter', at: at2 });
      notify(db, t.buyerId, { kind: 'counter_offer', title: 'Contre-offre reçue', body: `${seller} vous propose ${fcfa(counter)} pour ${l.title}`, listingId: l.id, createdAt: at2 });
    }
    t.updatedAt = at2;
  }
}

const copy = (t: OfferThread): OfferThread => ({ ...t, rounds: t.rounds.map((r) => ({ ...r })) });

export function demoOffers(db: DemoDB): OffersRepo {
  const listing = (id: UUID) => {
    const l = db.listings.find((x) => x.id === id);
    if (!l || l.status === 'removed') throw new RepoError('Annonce introuvable.', 'not_found');
    return l;
  };
  const name = (id: UUID, fallback: string) => db.profiles[id]?.username ?? fallback;

  return {
    async offerThread(listingId) {
      await delay(80);
      const me = requireMe(db);
      runSimulatedSellers(db);
      const t = [...db.threads].reverse().find((x) => x.listingId === listingId && x.buyerId === me);
      return t ? copy(t) : null;
    },
    async offerThreads(role) {
      await delay(80);
      const me = requireMe(db);
      runSimulatedSellers(db);
      return db.threads
        .filter((t) => (role === 'buyer' ? t.buyerId === me : t.sellerId === me))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(copy);
    },
    async makeOffer(listingId, amount) {
      await delay();
      const me = requireMe(db);
      runSimulatedSellers(db);
      const l = listing(listingId);
      if (l.sellerId === me) throw new RepoError("Vous ne pouvez pas faire d'offre sur votre propre article.", 'own_listing');
      if (l.status !== 'active') throw new RepoError("Cet article n'est plus disponible.", 'listing_unavailable');
      if (!l.negotiable) throw new RepoError("Pas d'offre sur cet article.", 'not_negotiable');
      if (!Number.isInteger(amount) || amount <= 0) throw new RepoError('Indiquez un montant.', 'invalid_amount');
      if (amount >= l.price) throw new RepoError(`Votre offre doit être sous le prix (${fcfa(l.price)}).`, 'invalid_amount');
      const now = db.now().toISOString();
      let t = [...db.threads].reverse().find((x) => x.listingId === listingId && x.buyerId === me);
      if (t) {
        if (t.status === 'accepted') throw new RepoError('Votre offre est déjà acceptée : vous pouvez payer.', 'already_accepted');
        if (t.status !== 'pending') throw new RepoError('La vendeuse a décliné votre offre. Vous pouvez acheter au prix affiché.', 'refused');
        if (buyerCount(t) >= MAX_BUYER_OFFERS) throw new RepoError(`Vous avez déjà fait ${MAX_BUYER_OFFERS} offres sur cet article.`, 'offer_limit_reached');
        const last = t.rounds[t.rounds.length - 1];
        if (last?.by === 'buyer') throw new RepoError('Attendez la réponse de la vendeuse.', 'awaiting_seller');
        const prev = lastBuyer(t)?.amount;
        if (prev !== undefined && amount <= prev) throw new RepoError(`Proposez plus que votre dernière offre (${fcfa(prev)}).`, 'invalid_amount');
        if (last?.by === 'seller' && last.action === 'counter' && amount >= last.amount) {
          reserve(db, l, me);
          t.rounds.push({ by: 'buyer', amount: last.amount, action: 'accept', at: now });
          t.status = 'accepted';
          t.updatedAt = now;
          notify(db, l.sellerId, { kind: 'offer_accepted', title: 'Contre-offre acceptée', body: `${name(me, "L'acheteuse")} accepte ${fcfa(last.amount)} pour ${l.title}`, listingId: l.id });
          return copy(t);
        }
        t.rounds.push({ by: 'buyer', amount, action: 'offer', at: now });
        t.updatedAt = now;
      } else {
        t = { id: uuid(), listingId, buyerId: me, sellerId: l.sellerId, rounds: [{ by: 'buyer', amount, action: 'offer', at: now }], status: 'pending', updatedAt: now };
        db.threads.push(t);
      }
      notify(db, l.sellerId, { kind: 'offer_received', title: 'Nouvelle offre', body: `${name(me, 'Une acheteuse')} propose ${fcfa(amount)} pour ${l.title}`, listingId: l.id });
      if (demoSim.sellerAnswerMs !== null) dueMap(db)[t.id] = db.now().getTime() + demoSim.sellerAnswerMs;
      return copy(t);
    },
    async respondToOffer(threadId, action, amount) {
      await delay();
      const me = requireMe(db);
      runSimulatedSellers(db);
      const t = db.threads.find((x) => x.id === threadId);
      if (!t || (t.buyerId !== me && t.sellerId !== me)) throw new RepoError('Offre introuvable.', 'not_found');
      if (t.status !== 'pending') throw new RepoError('Cette offre est déjà close.', 'closed');
      const l = listing(t.listingId);
      if (l.status !== 'active') throw new RepoError('Cet article n’est plus disponible.', 'listing_unavailable');
      const last = t.rounds[t.rounds.length - 1];
      const now = db.now().toISOString();

      if (t.buyerId === me) {
        // Buyer answers the seller's counter-offer.
        if (last?.by !== 'seller' || last.action !== 'counter') throw new RepoError('Aucune contre-offre à accepter.', 'invalid_state');
        if (action !== 'accept') throw new RepoError('Faites une nouvelle offre.', 'invalid_action');
        reserve(db, l, me);
        t.rounds.push({ by: 'buyer', amount: last.amount, action: 'accept', at: now });
        t.status = 'accepted';
        notify(db, t.sellerId, { kind: 'offer_accepted', title: 'Contre-offre acceptée', body: `${name(me, "L'acheteuse")} accepte ${fcfa(last.amount)} pour ${l.title}`, listingId: l.id });
        t.updatedAt = now;
        return copy(t);
      }

      const offer = lastBuyer(t);
      if (!offer || last?.by !== 'buyer') throw new RepoError('Aucune offre en attente de réponse.', 'invalid_state');
      const seller = name(me, 'La vendeuse');
      if (action === 'accept') {
        reserve(db, l, t.buyerId);
        t.rounds.push({ by: 'seller', amount: offer.amount, action: 'accept', at: now });
        t.status = 'accepted';
        notify(db, t.buyerId, { kind: 'offer_accepted', title: 'Offre acceptée', body: `${seller} a accepté ${fcfa(offer.amount)} pour ${l.title}. Réservé pour vous ${db.config.reservationHours} h.`, listingId: l.id });
      } else if (action === 'refuse') {
        t.rounds.push({ by: 'seller', amount: offer.amount, action: 'refuse', at: now });
        t.status = 'refused';
        notify(db, t.buyerId, { kind: 'offer_refused', title: 'Offre refusée', body: `${seller} a refusé votre offre pour ${l.title}`, listingId: l.id });
      } else {
        if (buyerCount(t) >= MAX_BUYER_OFFERS) throw new RepoError('L’acheteuse a utilisé ses 3 offres : acceptez ou refusez.', 'counter_not_allowed');
        if (amount === undefined || amount <= offer.amount || amount >= l.price) {
          throw new RepoError(`Votre contre-offre doit être entre ${fcfa(offer.amount)} et ${fcfa(l.price)}.`, 'invalid_amount');
        }
        t.rounds.push({ by: 'seller', amount, action: 'counter', at: now });
        notify(db, t.buyerId, { kind: 'counter_offer', title: 'Contre-offre reçue', body: `${seller} vous propose ${fcfa(amount)} pour ${l.title}`, listingId: l.id });
      }
      t.updatedAt = now;
      return copy(t);
    },
  };
}

/** Awa ↔ Fatou_Elegance on the boubou (counter 8 500 pending), Karim → Awa on the girl's dress (2 000 pending). */
export function seedOffers(db: DemoDB): void {
  const t = db.now().getTime();
  const ago = (min: number) => new Date(t - min * 60_000).toISOString();
  db.threads.push(
    {
      id: ids.thread(1), listingId: ids.listing(4), buyerId: ids.awa, sellerId: ids.fatou,
      rounds: [
        { by: 'buyer', amount: 7000, action: 'offer', at: ago(70) },
        { by: 'seller', amount: 8500, action: 'counter', at: ago(30) },
      ],
      status: 'pending', updatedAt: ago(30),
    },
    {
      id: ids.thread(2), listingId: ids.listing(7), buyerId: ids.karim, sellerId: ids.awa,
      rounds: [{ by: 'buyer', amount: 2000, action: 'offer', at: ago(180) }],
      status: 'pending', updatedAt: ago(180),
    },
  );
}
