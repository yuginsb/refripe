// OWNER: ACHAT (docs/APP-AGENTS.md). Implements CatalogRepo on the in-memory DemoDB.
import { facets, search, type SearchContext } from '@/features/catalog/query';

import { shortRef } from '@/lib/ref';

import { RepoError, type CatalogRepo } from '../repository';
import type { Listing, Review, UUID } from '../types';
import { delay, ids, requireMe, type DemoDB } from './store';

function context(db: DemoDB): SearchContext {
  const me = db.me;
  const blocked = new Set<UUID>();
  if (me) {
    for (const b of db.blocks) {
      if (b.blocker === me) blocked.add(b.blocked);
      if (b.blocked === me) blocked.add(b.blocker);
    }
  }
  return { me, blocked };
}

/** Like listings_public: reservation fields only while the reservation runs; never the seller's floor. */
function publicView(db: DemoDB, l: Listing): Listing {
  const running = !!l.reservedUntil && new Date(l.reservedUntil).getTime() > db.now().getTime();
  const own = !!db.me && l.sellerId === db.me;
  return {
    ...l,
    photos: [...l.photos],
    deliveryMethods: [...l.deliveryMethods],
    minOffer: own ? l.minOffer : null,
    reservedUntil: running ? l.reservedUntil : null,
    reservedFor: running ? l.reservedFor : null,
  };
}

export function demoCatalog(db: DemoDB): CatalogRepo {
  const visible = (l: Listing) => l.status !== 'removed' && !context(db).blocked.has(l.sellerId);
  return {
    async resolveRef(kind, ref) {
      const all: UUID[] = kind === 'listing' ? db.listings.map((x) => x.id)
        : kind === 'order' ? db.orders.map((x) => x.id)
          : kind === 'conversation' ? db.conversations.map((x) => x.id) : Object.keys(db.profiles);
      const id = all.find((x) => shortRef(x) === ref.toLowerCase());
      if (!id) throw new RepoError('Cette page n’existe pas ou plus.', 'not_found');
      return id;
    },
    async config() { return { ...db.config, deliveryFees: { ...db.config.deliveryFees } }; },
    async feed(filters, page = { limit: 40, offset: 0 }) {
      await delay();
      return search(db.listings, filters, context(db), page).map((l) => publicView(db, l));
    },
    async facets(filters) {
      await delay(60);
      return facets(db.listings, filters, context(db));
    },
    async listing(id) {
      await delay();
      const l = db.listings.find((x) => x.id === id);
      if (!l || (!visible(l) && l.sellerId !== db.me)) throw new RepoError('Cette annonce n’est plus disponible.', 'not_found');
      return publicView(db, l);
    },
    async listingsBySeller(sellerId) {
      await delay();
      return db.listings
        .filter((l) => l.sellerId === sellerId && visible(l))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((l) => publicView(db, l));
    },
    async profile(id) {
      await delay();
      const p = db.profiles[id];
      if (!p) throw new RepoError('Ce membre n’existe plus.', 'not_found');
      return { ...p };
    },
    async profiles(list) {
      const out: Record<UUID, (typeof db.profiles)[string]> = {};
      for (const id of new Set(list)) if (db.profiles[id]) out[id] = { ...db.profiles[id] };
      return out;
    },
    async recordView(listingId) {
      const l = db.listings.find((x) => x.id === listingId);
      if (!l || l.sellerId === db.me) return;
      db.views.push({ listingId, userId: db.me, at: db.now().toISOString() });
      l.views += 1;
    },
    async favoriteIds() {
      const me = requireMe(db);
      return [...(db.favorites[me] ?? [])];
    },
    async setFavorite(listingId, on) {
      const me = requireMe(db);
      const l = db.listings.find((x) => x.id === listingId);
      if (!l) throw new RepoError('Cette annonce n’est plus disponible.', 'not_found');
      const list = db.favorites[me] ?? [];
      const has = list.includes(listingId);
      if (on && !has) { db.favorites[me] = [listingId, ...list]; l.favoritesCount += 1; }
      if (!on && has) { db.favorites[me] = list.filter((x) => x !== listingId); l.favoritesCount = Math.max(0, l.favoritesCount - 1); }
    },
    async favorites() {
      await delay();
      const me = requireMe(db);
      return (db.favorites[me] ?? [])
        .map((id) => db.listings.find((l) => l.id === id))
        .filter((l): l is Listing => !!l && visible(l))
        .map((l) => publicView(db, l));
    },
    async reviews(userId) {
      await delay();
      return db.reviews
        .filter((r) => r.revieweeId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((r) => ({ ...r }));
    },
  };
}

/**
 * Adds this domain's demo data (called once at startup): a wax pagne reserved for Karim (shows the
 * "Réservé" state and makes the Pagne filter non-empty), and the reviews received by Awa and Karim.
 */
export function seedCatalog(db: DemoDB): void {
  const t = db.now().getTime();
  const daysAgo = (d: number) => new Date(t - d * 86400_000).toISOString();
  const base = db.listings.find((l) => l.id === ids.listing(1));
  if (base && !db.listings.some((l) => l.id === ids.listing(201))) {
    db.listings.push({
      ...base, id: ids.listing(201), sellerId: ids.fatouK, title: 'Pagne wax 6 yards',
      description: 'Pagne wax hollandais jamais coupé, 6 yards. Motifs orange et bleu, couleurs vives.',
      price: 7000, oldPrice: null, itemType: 'pagne', sizeType: 'unique', sizeValue: '', sizeLabel: 'Taille unique',
      gender: 'femme', condition: 'new_with_tags', brand: 'Vlisco', color: 'Orange', district: 'Riviera', city: 'Abidjan',
      photos: [{ asset: 'listing-1' }], views: 47, favoritesCount: 9, negotiable: true, minOffer: 6000,
      deliveryMethods: ['main_propre', 'yango'], status: 'active', createdAt: new Date(t - 30 * 3600_000).toISOString(),
      reservedFor: ids.karim, reservedUntil: new Date(t + 90 * 60_000).toISOString(),
    });
  }
  const add = (n: number, reviewee: UUID, reviewer: UUID, rating: number, comment: string, days: number) => {
    const r: Review = {
      id: ids.review(100 + n), orderId: ids.order(900 + n), reviewerId: reviewer, revieweeId: reviewee,
      rating, comment, createdAt: daysAgo(days),
    };
    db.reviews.push(r);
  };
  // Awa: 10 reviews, 8 × 5★ + 2 × 4★ → 4,8 (matches her profile).
  const awa: [UUID, number, string, number][] = [
    [ids.karim, 5, 'Robe conforme aux photos, merci !', 3],
    [ids.fatouK, 5, 'Très bon contact, remise rapide à Cocody.', 9],
    [ids.sneak, 5, 'Article impeccable, je recommande.', 16],
    [ids.fatou, 4, 'Bon état, petit retard au rendez-vous.', 24],
    [ids.second, 5, 'Emballage soigné, super vendeuse.', 33],
    [ids.karim, 5, 'Parfait pour le baptême de ma fille.', 41],
    [ids.fatouK, 5, 'Toujours aussi sérieuse.', 55],
    [ids.sneak, 4, 'Taille un peu petite mais conforme.', 70],
    [ids.fatou, 5, 'Réponse rapide, très agréable.', 92],
    [ids.second, 5, 'Top, je reviendrai !', 120],
  ];
  awa.forEach(([who, rating, comment, days], i) => add(i + 1, ids.awa, who, rating, comment, days));
  // Karim: 9 reviews, 4 × 5★ + 5 × 4★ → 4,4.
  const karim: [UUID, number, string, number][] = [
    [ids.awa, 4, 'Chemise propre, comme décrit.', 6],
    [ids.sneak, 5, 'Rendez-vous au Plateau sans souci.', 12],
    [ids.fatouK, 4, 'Bien, un peu long à répondre.', 20],
    [ids.second, 5, 'Très correct.', 29],
    [ids.fatou, 4, 'Conforme.', 38],
    [ids.awa, 5, 'Super ensemble pour mon fils.', 47],
    [ids.sneak, 4, 'Petit défaut signalé, honnête.', 52],
    [ids.fatouK, 5, 'Merci !', 58],
    [ids.second, 4, 'Bon vendeur.', 60],
  ];
  karim.forEach(([who, rating, comment, days], i) => add(20 + i, ids.karim, who, rating, comment, days));
}
