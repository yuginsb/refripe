// OWNER: COMPTE (docs/APP-AGENTS.md). Implements SellingRepo on the in-memory DemoDB, same rules as the server.
import { tipFor, validateDraft } from '@/features/selling/rules';
import { sellerNet } from '@/lib/money';

import { RepoError, type SellingRepo } from '../repository';
import type { Listing, ListingStats, Order, OrderStatus, SellerSummary } from '../types';
import { delay, ids, requireMe, uuid, type DemoDB } from './store';

const DAY = 86_400_000;
/** Orders that count as a sale (paid and not reversed), like seller_summary(). */
const NOT_A_SALE: OrderStatus[] = ['PAYMENT_PENDING', 'CANCELLED', 'REFUNDED'];

function mine(db: DemoDB, listingId: string): Listing {
  const me = requireMe(db);
  const l = db.listings.find((x) => x.id === listingId);
  if (!l || l.sellerId !== me || l.status === 'removed') throw new RepoError('Annonce introuvable.', 'not_found');
  return l;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** When an order reached its current status (last history entry). */
const statusAt = (o: Order) => o.history[o.history.length - 1]?.at ?? o.createdAt;

export function demoSelling(db: DemoDB): SellingRepo {
  return {
    async publish(draft) {
      await delay(400);
      const me = requireMe(db);
      const profile = db.profiles[me];
      if (!profile) throw new RepoError('Complétez votre profil avant de publier.', 'profile_required');
      const v = validateDraft(draft, db.config);
      const listing: Listing = {
        id: uuid(), sellerId: me, title: v.title, description: v.description, price: v.price, oldPrice: null,
        itemType: v.itemType, sizeType: v.sizeType, sizeValue: v.sizeValue, sizeLabel: v.sizeLabel,
        gender: v.gender, condition: v.condition, defectLevel: v.defectLevel, defectComment: v.defectComment,
        brand: v.brand, color: v.color, city: profile.city, district: profile.district,
        photos: draft.photos.map((p) => ({ url: p.uri })), views: 0, favoritesCount: 0,
        negotiable: v.negotiable, minOffer: v.negotiable ? v.minOffer : null, deliveryMethods: v.deliveryMethods, homeDelivery: v.homeDelivery, homeDeliveryFee: v.homeDeliveryFee,
        status: 'active', createdAt: db.now().toISOString(), reservedUntil: null, reservedFor: null,
      };
      db.listings.unshift(listing);
      return { ...listing };
    },

    async suggestListing(imageDataUrl) {
      // Démo : proposition fixe et plausible, après un court délai (aucun appel extérieur).
      await delay(900);
      if (!imageDataUrl.startsWith('data:image/')) return null;
      return { title: 'Robe longue en wax orange', itemType: 'robe', gender: 'femme', color: 'orange', brand: '', confidence: 0.82 };
    },

    async priceHints(itemType) {
      // Démo : mêmes quartiles que listing_price_hints sur les annonces en mémoire (5 au moins).
      const prices = db.listings.filter((l) => l.itemType === itemType && l.status !== 'removed').map((l) => l.price).sort((a, b) => a - b);
      if (prices.length < 5) return null;
      const q = (p: number) => {
        const i = (prices.length - 1) * p; const lo = Math.floor(i); const hi = Math.ceil(i);
        return Math.round(prices[lo] + (prices[hi] - prices[lo]) * (i - lo));
      };
      return { low: q(0.25), median: q(0.5), high: q(0.75) };
    },

    async updatePrice(listingId, price) {
      await delay();
      const l = mine(db, listingId);
      if (l.status !== 'active') throw new RepoError('Seules vos annonces en vente peuvent changer de prix.', 'not_active');
      if (!Number.isInteger(price) || price < 100) throw new RepoError('Prix minimum : 100 FCFA.', 'price');
      // Same as private.listings_before_update(): a drop keeps the highest former price, a rise above it clears it.
      if (price < l.price) l.oldPrice = Math.max(l.price, l.oldPrice ?? 0);
      else if (l.oldPrice != null && price >= l.oldPrice) l.oldPrice = null;
      l.price = price;
      if (l.minOffer != null && l.minOffer >= price) l.minOffer = null;
      return { ...l };
    },

    async removeListing(listingId) {
      await delay();
      const l = mine(db, listingId);
      if (l.status !== 'active') throw new RepoError('Cette annonce ne peut plus être retirée.', 'not_active');
      l.status = 'removed';
    },

    async deleteListing(listingId) {
      await delay();
      const l = mine(db, listingId);
      if (l.status === 'reserved' || db.orders.some((o) => o.listingId === listingId && !['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(o.status))) {
        throw new RepoError('Une commande est en cours sur cet article, terminez-la avant de supprimer l’annonce.', 'invalid_state');
      }
      l.status = 'removed';
    },

    async myListings() {
      await delay();
      const me = requireMe(db);
      return db.listings
        .filter((l) => l.sellerId === me && l.status !== 'removed')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((l) => ({ ...l }));
    },

    async listingStats() {
      await delay();
      const me = requireMe(db);
      const now = db.now().getTime();
      return db.listings
        .filter((l) => l.sellerId === me && l.status !== 'removed')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((l): ListingStats => {
          const views = l.views + db.views.filter((v) => v.listingId === l.id).length;
          const favCount = Object.values(db.favorites).filter((f) => f.includes(l.id)).length;
          const favorites = Math.max(l.favoritesCount, favCount);
          const conversations = db.conversations.filter((c) => c.listingId === l.id).length;
          // Distinct buyers who made an offer (same as my_listing_stats()).
          const offers = new Set(db.threads.filter((t) => t.listingId === l.id).map((t) => t.buyerId)).size;
          const daysOnline = Math.max(0, Math.floor((now - new Date(l.createdAt).getTime()) / DAY));
          const s = { status: l.status, views, offers, conversations, daysOnline, favorites };
          return {
            listingId: l.id, title: l.title, photo: l.photos[0] ?? null, price: l.price, ...s,
            tip: tipFor({ ...s, photoCount: l.photos.length }),
          };
        });
    },

    async sellerSummary(): Promise<SellerSummary> {
      await delay();
      const me = requireMe(db);
      const now = db.now();
      const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
      const myListings = db.listings.filter((l) => l.sellerId === me);
      const myOrders = db.orders.filter((o) => o.sellerId === me);
      const completedThisMonth = myOrders.filter((o) => o.status === 'COMPLETED' && new Date(statusAt(o)).getTime() >= monthStart);
      const sales = myOrders.filter((o) => !NOT_A_SALE.includes(o.status));
      const firstSaleDays = myListings.flatMap((l) => {
        const times = sales.filter((o) => o.listingId === l.id).map((o) => new Date(o.createdAt).getTime());
        return times.length ? [(Math.min(...times) - new Date(l.createdAt).getTime()) / DAY] : [];
      });
      const med = median(firstSaleDays);
      const old = myListings.filter((l) => new Date(l.createdAt).getTime() <= now.getTime() - 30 * DAY);
      const sold = old.filter((l) => sales.some((o) => o.listingId === l.id));
      return {
        activeListings: myListings.filter((l) => l.status === 'active').length,
        salesThisMonth: completedThisMonth.length,
        netRevenueThisMonth: completedThisMonth.reduce((s, o) => s + o.sellerNet, 0),
        medianDaysToFirstSale: med == null ? null : Math.round(med * 10) / 10,
        sellThroughRate: old.length ? Math.round((sold.length / old.length) * 100) / 100 : null,
      };
    },
  };
}

/**
 * Demo data for Awa's statistics: an older listing with few photos and views (shows a tip) and two items
 * sold this month (completed orders → net revenue, median delay, sell-through).
 */
export function seedSelling(db: DemoDB): void {
  const t = db.now().getTime();
  const ago = (days: number) => new Date(t - days * DAY).toISOString();
  const base = db.listings.find((l) => l.id === ids.listing(5));
  if (!base) return;
  const make = (n: number, p: Partial<Listing>): Listing => ({ ...base, id: ids.listing(n), oldPrice: null, minOffer: null, ...p });
  db.listings.push(
    make(101, { title: 'Jupe plissée satinée', itemType: 'jupe', sizeType: 'haut', sizeValue: 'S', sizeLabel: 'Taille S', price: 3500,
      color: 'Vert', brand: '', photos: [{ asset: 'listing-5' }], views: 6, favoritesCount: 1, createdAt: ago(12), description: 'Jupe midi, satin léger.' }),
    make(102, { title: 'Top en lin blanc', itemType: 'haut', sizeType: 'haut', sizeValue: 'M', sizeLabel: 'Taille M', price: 4505,
      color: 'Blanc', status: 'sold', photos: [{ asset: 'listing-1' }, { asset: 'listing-7' }], views: 40, createdAt: ago(45) }),
    make(103, { title: 'Sandales tressées', itemType: 'chaussures', sizeType: 'chaussures', sizeValue: '39', sizeLabel: 'Pointure 39', price: 4000,
      color: 'Marron', status: 'sold', photos: [{ asset: 'listing-3' }, { asset: 'listing-6' }], views: 22, createdAt: ago(9) }),
  );
  const buyer = db.profiles[ids.fatouK];
  const sale = (n: number, listingId: string, title: string, price: number, createdDaysAgo: number, completedDaysAgo: number): Order => {
    const { commission, net } = sellerNet(price, db.config.commissionRate);
    // Completed within the current month so the summary shows them.
    const sinceMonthStart = (t - Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth(), 1)) / DAY;
    const done = ago(Math.max(0, Math.min(completedDaysAgo, sinceMonthStart - 0.01)));
    return {
      id: ids.order(n), listingId, listingTitle: title, listingPhoto: { asset: 'listing-1' }, sellerId: ids.awa, buyerId: ids.fatouK,
      buyerName: buyer?.username ?? 'Fatou_K', itemPrice: price, deliveryFee: 1000, delivery: 'relais', payment: 'wave',
      status: 'COMPLETED',
      history: [{ status: 'PAID', at: ago(createdDaysAgo) }, { status: 'COMPLETED', at: done }],
      createdAt: ago(createdDaysAgo), commissionRate: db.config.commissionRate, commissionAmount: commission, sellerNet: net, buyerFee: 0,
      escrowReleaseAt: null, paymentReference: `DEMO-${n}`, dispute: null,
    };
  };
  db.orders.push(
    sale(101, ids.listing(102), 'Top en lin blanc', 4505, 41, 2),
    sale(102, ids.listing(103), 'Sandales tressées', 4000, 6, 1),
  );
}
