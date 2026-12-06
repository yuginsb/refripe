import { describe, expect, it } from '@jest/globals';

import { createDemoRepo } from '@/api/demo';
import { ids } from '@/api/demo/store';
import type { ListingDraft } from '@/api/types';
import { sellerNet } from '@/lib/money';

import { defaultMinOffer, emptyDraft, TIPS } from '../rules';

const NOW = new Date('2026-12-15T12:00:00Z');

function setup() {
  const { repo, db } = createDemoRepo(() => NOW);
  db.me = ids.awa;
  return { repo, db };
}

const photo = (n: number) => ({ uri: `file:///p${n}.jpg`, width: 1280, height: 960 });

function draft(p: Partial<ListingDraft> = {}): ListingDraft {
  return {
    ...emptyDraft(),
    photos: [photo(1), photo(2)],
    itemType: 'robe', gender: 'femme', sizeValue: 'M', condition: 'very_good',
    title: 'Robe wax bleue', price: 4505, ...p,
  };
}

describe('demo selling repo', () => {
  it('publishes a valid draft with my district and local photos', async () => {
    const { repo, db } = setup();
    const l = await repo.publish(draft({ brand: 'Wax local' }));
    expect(l.status).toBe('active');
    expect(l.sellerId).toBe(ids.awa);
    expect(l.district).toBe('Cocody');
    expect(l.sizeType).toBe('haut');
    expect(l.sizeLabel).toBe('Taille M');
    expect(l.photos).toEqual([{ url: 'file:///p1.jpg' }, { url: 'file:///p2.jpg' }]);
    expect(db.listings.some((x) => x.id === l.id)).toBe(true);
    expect((await repo.myListings())[0].id).toBe(l.id);
  });

  it('requires config.minPhotos photos', async () => {
    const { repo } = setup();
    await expect(repo.publish(draft({ photos: [photo(1)] }))).rejects.toMatchObject({ message: '2 photos minimum', code: 'photos_count' });
    await expect(repo.publish(draft({ photos: Array.from({ length: 21 }, (_, i) => photo(i)) }))).rejects.toMatchObject({ code: 'photos_count' });
  });

  it('requires a defect comment when a defect is declared', async () => {
    const { repo } = setup();
    await expect(repo.publish(draft({ defectLevel: 'minor', defectComment: '' }))).rejects.toMatchObject({ code: 'defect_comment' });
    const l = await repo.publish(draft({ defectLevel: 'minor', defectComment: 'Petite tache au col' }));
    expect(l.defectLevel).toBe('minor');
    expect(l.defectComment).toBe('Petite tache au col');
  });

  it('checks price and private minimum offer', async () => {
    const { repo } = setup();
    await expect(repo.publish(draft({ price: 50 }))).rejects.toMatchObject({ code: 'price' });
    await expect(repo.publish(draft({ minOffer: 4505 }))).rejects.toMatchObject({ code: 'min_offer' });
    const l = await repo.publish(draft({ minOffer: 3200 }));
    expect(l.minOffer).toBe(3200);
    const n = await repo.publish(draft({ negotiable: false, minOffer: 3200 }));
    expect(n.minOffer).toBeNull();
  });

  it('uses the unique size for bags', async () => {
    const { repo } = setup();
    const l = await repo.publish(draft({ itemType: 'sac', sizeValue: 'M' }));
    expect(l.sizeType).toBe('unique');
    expect(l.sizeValue).toBe('');
    expect(l.sizeLabel).toBe('Taille unique');
  });

  it('computes the seller net like the server', () => {
    expect(sellerNet(4505, 0.1)).toEqual({ commission: 451, net: 4054 });
    expect(sellerNet(4500, 0.1)).toEqual({ commission: 450, net: 4050 });
    expect(defaultMinOffer(4500)).toBe(3200);
    expect(defaultMinOffer(150)).toBeNull();
  });

  it('updates the price (old price on a drop) and removes a listing', async () => {
    const { repo } = setup();
    const l = await repo.updatePrice(ids.listing(5), 2500);
    expect(l.price).toBe(2500);
    expect(l.oldPrice).toBe(3000);
    const up = await repo.updatePrice(ids.listing(5), 3200);
    expect(up.oldPrice).toBeNull();
    await expect(repo.updatePrice(ids.listing(3), 100)).rejects.toMatchObject({ code: 'not_found' });
    await repo.removeListing(ids.listing(5));
    expect((await repo.myListings()).some((x) => x.id === ids.listing(5))).toBe(false);
    expect((await repo.listingStats()).some((x) => x.listingId === ids.listing(5))).toBe(false);
  });

  it('gives the tips in the contract order', async () => {
    const { repo, db } = setup();
    // Independent of other domains' demo seeds (offers / messages on Awa's listings).
    db.threads = []; db.conversations = [];
    const stats = await repo.listingStats();
    const byId = Object.fromEntries(stats.map((s) => [s.listingId, s]));
    // Listing 1: 132 views, no offer, no conversation → rule 1 wins over everything.
    expect(byId[ids.listing(1)].tip).toBe(TIPS.viewsNoOffer);
    // Seeded skirt: 1 photo → rule 2.
    expect(byId[ids.listing(101)].tip).toBe(TIPS.fewPhotos);
    // Sold listings get no tip.
    expect(byId[ids.listing(102)].tip).toBeNull();

    // Rule 3: online ≥ 7 days, < 10 views, 3 photos.
    const l = db.listings.find((x) => x.id === ids.listing(101))!;
    l.photos = [{ asset: 'listing-1' }, { asset: 'listing-2' }, { asset: 'listing-3' }];
    expect((await repo.listingStats()).find((s) => s.listingId === l.id)!.tip).toBe(TIPS.fewViews);

    // Rule 4: favourites ≥ 5, no offer, enough views.
    l.views = 20; l.favoritesCount = 6;
    expect((await repo.listingStats()).find((s) => s.listingId === l.id)!.tip).toBe(TIPS.favoritesNoOffer);

    // Counters come from the db: views log, conversations, offers.
    db.views.push({ listingId: l.id, userId: null, at: NOW.toISOString() });
    db.threads.push({ id: 't1', listingId: l.id, buyerId: ids.karim, sellerId: ids.awa, rounds: [], status: 'pending', updatedAt: NOW.toISOString() });
    const s = (await repo.listingStats()).find((x) => x.listingId === l.id)!;
    expect(s.views).toBe(21);
    expect(s.offers).toBe(1);
    expect(s.daysOnline).toBe(12);
    expect(s.tip).toBeNull();
  });

  it('summarises the month', async () => {
    const { repo, db } = setup();
    db.orders = db.orders.filter((o) => o.id === ids.order(101) || o.id === ids.order(102));
    const s = await repo.sellerSummary();
    expect(s.salesThisMonth).toBe(2);
    expect(s.netRevenueThisMonth).toBe(sellerNet(4505, 0.1).net + sellerNet(4000, 0.1).net);
    expect(s.activeListings).toBe(4);
    expect(s.medianDaysToFirstSale).toBe(3.5);
    expect(s.sellThroughRate).toBe(1);
  });
});
