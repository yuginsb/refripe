import { describe, expect, it } from '@jest/globals';

import { listingShareText, profileUrl } from '../share';
import { onlineCount, showcaseProgress } from '../showcase';

describe('vitrine du vendeur', () => {
  it('rien tant qu’aucune annonce n’est en ligne', () => {
    expect(showcaseProgress(0)).toBeNull();
  });
  it('progression vers 5 annonces', () => {
    expect(showcaseProgress(1)?.text).toBe('Vous avez 1 annonce en ligne. Encore 4 pour compléter votre vitrine.');
    expect(showcaseProgress(2)).toMatchObject({ ratio: 0.4, done: false, text: 'Vous avez 2 annonces en ligne. Encore 3 pour compléter votre vitrine.' });
    expect(showcaseProgress(4)?.text).toBe('Vous avez 4 annonces en ligne. Encore 1 pour compléter votre vitrine.');
  });
  it('à 5 et plus : belle vitrine', () => {
    for (const n of [5, 12]) {
      expect(showcaseProgress(n)).toMatchObject({ done: true, ratio: 1, text: 'Belle vitrine ! Partagez votre profil pour attirer plus d’acheteurs.' });
    }
  });
  it('ne compte que les annonces visibles', () => {
    expect(onlineCount([
      { status: 'active' }, { status: 'reserved' }, { status: 'sold' }, { status: 'removed' },
      { status: 'removed', moderation: { state: 'pending' } }, { status: 'active', moderation: { state: 'pending' } },
    ])).toBe(2);
  });
});

describe('textes de partage', () => {
  it('message WhatsApp d’une annonce avec le lien court', () => {
    const l = { id: '0b5c9d2e-1f3a-4b6c-8d7e-9f0a1b2c3d4e', title: 'Robe wax', price: 3500 };
    expect(listingShareText(l)).toMatch(/^Je vends Robe wax à 3\s500\sFCFA sur ReFripe : https:\/\/refripe\.ci\/annonce\/[a-z0-9]+-robe-wax$/);
    expect(profileUrl(l.id)).toMatch(/^https:\/\/refripe\.ci\/membre\/[a-z0-9]+$/);
  });
});
