import { listingSlug, refPart, shortRef, slugify } from '../ref';

const id = '5f0c2a9e-3b1d-4c7a-9e2f-1a2b3c4d5e6f';

describe('adresses des annonces', () => {
  it('met le titre sans accents après la référence', () => {
    expect(slugify('Robe wax imprimée, motif Ankara !')).toBe('robe-wax-imprimee-motif-ankara');
    expect(listingSlug({ id, title: 'Baskets Nike Air' })).toBe(`${shortRef(id)}-baskets-nike-air`);
    expect(listingSlug({ id, title: '!!!' })).toBe(shortRef(id));
  });
  it('ne garde que la référence pour retrouver l’annonce', () => {
    expect(refPart(`${shortRef(id)}-baskets-nike-air`)).toBe(shortRef(id));
    expect(refPart(shortRef(id))).toBe(shortRef(id));
    expect(refPart(id)).toBe(id);
  });
});
