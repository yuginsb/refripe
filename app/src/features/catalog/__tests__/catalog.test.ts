import { describe, expect, it } from '@jest/globals';

import { createDemoRepo } from '@/api/demo';
import { ids } from '@/api/demo/store';
import type { ListingFilters } from '@/api/types';

import { activeFilters, activeFilterCount, pruneSizes, sizeChipLabel, sizeSections } from '../filters';
import { EMPTY_FILTERS, facets, normalize, search, tokens } from '../query';

const NOW = new Date('2026-12-05T12:00:00Z');
const f = (p: Partial<ListingFilters>): ListingFilters => ({ ...EMPTY_FILTERS, ...p });

function setup(me: string | null = ids.awa) {
  const { repo, db } = createDemoRepo(() => NOW);
  db.me = me;
  return { repo, db };
}

describe('query (pure)', () => {
  it('normalizes accents and splits tokens', () => {
    expect(normalize('Bazín Été')).toBe('bazin ete');
    expect(tokens('  robe, wax ! a ')).toEqual(['robe', 'wax']);
  });

  it('Pagne + S + 39 → total 0 but facets still point to results', () => {
    const { db } = setup(ids.karim);
    const base = db.listings.find((l) => l.id === ids.listing(1))!;
    const extra = [
      { ...base, id: 'p-s', itemType: 'haut' as const, sizeValue: 'S', title: 'Top', description: '' },
      { ...base, id: 'p-39', itemType: 'chaussures' as const, sizeType: 'chaussures' as const, sizeValue: '39', title: 'Sandales', description: '' },
    ];
    const all = [...db.listings, ...extra];
    const ctx = { me: ids.karim, blocked: new Set<string>() };
    const r = facets(all, f({ itemTypes: ['pagne'], sizes: ['S', '39'] }), ctx);
    expect(r.total).toBe(0);
    // Types counted with the sizes applied: S and 39 exist.
    expect(r.itemTypes.haut).toBeGreaterThanOrEqual(1);
    expect(r.itemTypes.chaussures).toBeGreaterThanOrEqual(1);
    expect(r.itemTypes.pagne ?? 0).toBe(0);
    // Sizes counted with Pagne applied: pagnes have no size → no size chip to propose, but dropping sizes helps.
    expect(r.sizes).toEqual({});
    expect(facets(all, f({ itemTypes: ['pagne'] }), ctx).total).toBeGreaterThanOrEqual(1); // seeded wax pagne
    // Sizes facet is non-zero as soon as a sized type is selected.
    const robe = facets(all, f({ itemTypes: ['robe', 'pagne'], sizes: ['S', '39'] }), ctx);
    expect(Object.keys(robe.sizes).length).toBeGreaterThan(0);
  });

  it('facets count each dimension with the OTHER filters applied', () => {
    const { db } = setup();
    const ctx = { me: ids.awa, blocked: new Set<string>() };
    const r = facets(db.listings, f({ itemTypes: ['chemise'], sizes: ['42'] }), ctx);
    expect(r.total).toBe(0);
    expect(r.itemTypes.chaussures).toBe(1); // 42 → the Nike
    expect(r.sizes.L).toBe(1);              // chemise → L
    expect(r.districts).toEqual({});
  });

  it('accents: "bazín" matches the Bazin boubou', () => {
    const { db } = setup();
    const res = search(db.listings, f({ query: 'bazín' }), { me: ids.awa, blocked: new Set() });
    expect(res.map((l) => l.id)).toContain(ids.listing(4));
  });

  it('synonyms: "wax" widens to robes / pagnes / ensembles', () => {
    const { db } = setup();
    const res = search(db.listings, f({ query: 'wax' }), { me: ids.karim, blocked: new Set() });
    const types = new Set(res.map((l) => l.itemType));
    expect(types.has('robe')).toBe(true);
    expect(res.every((l) => ['robe', 'pagne', 'ensemble'].includes(l.itemType))).toBe(true);
    // "baskets" finds shoes even though the title says "Baskets Nike Air" — and "sandale" too (synonym only)
    expect(search(db.listings, f({ query: 'sandale' }), { me: null, blocked: new Set() }).map((l) => l.id)).toEqual([ids.listing(3)]);
  });

  it('sorts by price and popularity', () => {
    const { db } = setup();
    const ctx = { me: null, blocked: new Set<string>() };
    const asc = search(db.listings, f({ sort: 'price_asc' }), ctx).map((l) => l.price);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    expect(search(db.listings, f({ sort: 'popular' }), ctx)[0].id).toBe(ids.listing(3));
  });
});

describe('demo catalog repo', () => {
  it('feed includes my listings, excludes blocked members (both directions)', async () => {
    const { repo, db } = setup();
    const all = await repo.feed(EMPTY_FILTERS);
    expect(all.some((l) => l.sellerId === ids.awa)).toBe(true);
    expect(all.some((l) => l.sellerId === ids.karim)).toBe(true);
    db.blocks.push({ blocker: ids.awa, blocked: ids.karim });
    db.blocks.push({ blocker: ids.sneak, blocked: ids.awa });
    const after = await repo.feed(EMPTY_FILTERS);
    expect(after.some((l) => l.sellerId === ids.karim || l.sellerId === ids.sneak)).toBe(false);
    expect((await repo.facets(EMPTY_FILTERS)).total).toBe(after.length);
  });

  it('feed paginates, keeps offer reservations, shows paid items as sold, hides received ones', async () => {
    const { repo, db } = setup();
    db.listings.find((l) => l.id === ids.listing(2))!.status = 'sold';
    db.listings.find((l) => l.id === ids.listing(5))!.status = 'reserved'; // paid, order running
    const r = db.listings.find((l) => l.id === ids.listing(3))!;
    r.reservedFor = ids.karim; r.reservedUntil = new Date(NOW.getTime() + 3600_000).toISOString();
    const all = await repo.feed(EMPTY_FILTERS);
    expect(all.map((l) => l.id)).not.toContain(ids.listing(2));
    expect(all.find((l) => l.id === ids.listing(5))?.status).toBe('reserved');
    expect(all.find((l) => l.id === ids.listing(3))?.reservedFor).toBe(ids.karim);
    const p1 = await repo.feed(EMPTY_FILTERS, { limit: 2, offset: 0 });
    const p2 = await repo.feed(EMPTY_FILTERS, { limit: 2, offset: 2 });
    expect(p1.length).toBe(2);
    expect(p2[0].id).toBe(all[2].id);
  });

  it('seeds a wax pagne held for Karim after an accepted offer (still listed)', async () => {
    const { repo } = setup();
    const res = await repo.feed({ ...EMPTY_FILTERS, query: 'wax', itemTypes: ['pagne'] });
    expect(res).toHaveLength(1);
    expect(res[0].status).toBe('active');
    expect(res[0].reservedFor).toBe(ids.karim);
  });

  it('never leaks the seller floor (minOffer) except on my own listings', async () => {
    const { repo } = setup();
    expect((await repo.listing(ids.listing(3))).minOffer).toBeNull();
    expect((await repo.listing(ids.listing(1))).minOffer).toBe(3500);
  });

  it('favorites toggle and list', async () => {
    const { repo } = setup();
    await repo.setFavorite(ids.listing(2), true);
    expect(await repo.favoriteIds()).toContain(ids.listing(2));
    await repo.setFavorite(ids.listing(4), false);
    const favs = await repo.favorites();
    expect(favs.map((l) => l.id)).toEqual([ids.listing(2), ids.listing(3)]);
  });

  it('records views on others’ listings only', async () => {
    const { repo, db } = setup();
    const before = db.listings.find((l) => l.id === ids.listing(2))!.views;
    await repo.recordView(ids.listing(2));
    await repo.recordView(ids.listing(1));
    expect(db.listings.find((l) => l.id === ids.listing(2))!.views).toBe(before + 1);
    expect(db.views).toHaveLength(1);
  });

  it('seeds 10 reviews for Awa averaging 4,8', async () => {
    const { repo } = setup();
    const r = await repo.reviews(ids.awa);
    expect(r).toHaveLength(10);
    expect(r.filter((x) => x.rating === 5)).toHaveLength(8);
    expect(r.reduce((a, x) => a + x.rating, 0) / r.length).toBeCloseTo(4.8);
    expect(r[0].createdAt >= r[1].createdAt).toBe(true);
  });

  it('config and profiles', async () => {
    const { repo } = setup();
    expect((await repo.config()).deliveryFees.relais).toBe(1000);
    const ps = await repo.profiles([ids.karim, ids.karim, 'nope']);
    expect(Object.keys(ps)).toEqual([ids.karim]);
  });
});

describe('filter helpers', () => {
  it('size sections follow the selected types', () => {
    expect(sizeSections([], null)).toEqual([]);
    expect(sizeSections(['haut'], null).map((s) => s.values[0])).toEqual(['XS']);
    expect(sizeSections(['haut', 'jean'], null).map((s) => s.title)).toEqual(['Taille S, M, L', 'Taille 36, 38, 40']);
    expect(sizeSections(['chaussures'], null).map((s) => s.title)).toEqual(['Pointure']);
    expect(sizeSections(['robe', 'chaussures'], null).map((s) => s.title)).toEqual(['Taille', 'Pointure']);
    expect(sizeSections(['sac', 'pagne'], null)).toEqual([]);
    expect(sizeSections(['robe'], 'enfant').map((s) => s.title)).toEqual(['Âge']);
  });

  it('drops sizes that no longer apply', () => {
    expect(pruneSizes(f({ itemTypes: ['chaussures'], sizes: ['M', '39'] })).sizes).toEqual(['39']);
    expect(pruneSizes(f({ itemTypes: ['pagne'], sizes: ['M'] })).sizes).toEqual([]);
  });

  it('labels and counts active filters', () => {
    const x = f({ itemTypes: ['pagne'], sizes: ['S', '39'], priceMin: 2000, priceMax: 5000 });
    expect(activeFilterCount(x)).toBe(4);
    expect(activeFilters(x).map((a) => a.label)).toEqual(['Pagne et tissu', 'Taille S', 'Pointure 39', '2 000 à 5 000 F']);
    expect(sizeChipLabel('40', ['chaussures'])).toBe('Pointure 40');
  });
});
