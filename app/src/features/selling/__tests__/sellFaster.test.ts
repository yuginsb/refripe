import { describe, expect, it, jest } from '@jest/globals';

import type { ListingDraft } from '@/api/types';

import { DEFAULT_CONFIG, DEFAULT_PRICE_PILLS, emptyDraft, photoCount, pricePills, roundPrice } from '../rules';
import { applyPrefs, loadSellPrefs, parsePrefs, prefsFromDraft, saveSellPrefs } from '../sellPrefs';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const published = (p: Partial<ListingDraft> = {}): ListingDraft => ({
  ...emptyDraft(),
  photos: [{ uri: 'file:///p1.jpg', width: 1280, height: 960 }],
  itemType: 'robe', gender: 'homme', sizeValue: 'M', condition: 'good', title: 'Robe wax', price: 4500,
  deliveryMethods: ['main_propre'], homeDelivery: 'fixe', homeDeliveryFee: 1500, negotiable: false, ...p,
});

describe('choix retenus d’une annonce à l’autre', () => {
  it('retient pour qui, la remise, la livraison et les offres, jamais le prix, la taille, le titre ni les photos', () => {
    const prefs = prefsFromDraft(published());
    expect(prefs).toEqual({ gender: 'homme', deliveryMethods: ['main_propre'], homeDelivery: 'fixe', homeDeliveryFee: 1500, negotiable: false });
    const next = applyPrefs(emptyDraft(), prefs);
    expect(next).toMatchObject({ gender: 'homme', deliveryMethods: ['main_propre'], homeDeliveryFee: 1500, negotiable: false });
    expect(next).toMatchObject({ price: null, sizeValue: null, title: '', photos: [], itemType: null });
  });

  it('enregistre à la publication et préremplit le brouillon suivant', async () => {
    await saveSellPrefs(published({ deliveryMethods: ['main_propre', 'yango'], homeDelivery: 'offerte', negotiable: true }));
    const next = applyPrefs(emptyDraft(), await loadSellPrefs());
    expect(next).toMatchObject({ gender: 'homme', deliveryMethods: ['main_propre', 'yango'], homeDelivery: 'offerte', homeDeliveryFee: null, negotiable: true });
  });

  it('ignore les valeurs abîmées', () => {
    expect(parsePrefs({ gender: 'chat', deliveryMethods: ['fusée'], homeDeliveryFee: -3, negotiable: 'oui' })).toEqual({});
    expect(applyPrefs(emptyDraft(), null)).toEqual(emptyDraft());
  });
});

describe('nouveau brouillon', () => {
  it('« Aucun défaut » est présélectionné', () => {
    expect(emptyDraft().defectLevel).toBe('none');
    expect(emptyDraft().defectComment).toBe('');
  });
  it('une seule photo obligatoire', () => {
    expect(DEFAULT_CONFIG.minPhotos).toBe(1);
    expect(photoCount(1)).toBe('1 photo');
    expect(photoCount(3)).toBe('3 photos');
  });
});

describe('prix suggérés', () => {
  it('arrondit à 500 FCFA (500 au minimum)', () => {
    expect(roundPrice(2240)).toBe(2000);
    expect(roundPrice(2250)).toBe(2500);
    expect(roundPrice(120)).toBe(500);
  });
  it('prend les quartiles des annonces du même type', () => {
    expect(pricePills('robe', { low: 2100, median: 3300, high: 6800 })).toEqual([2000, 3500, 7000]);
  });
  it('revient aux prix par défaut si les quartiles se confondent ou manquent', () => {
    expect(pricePills('tshirt', { low: 1100, median: 1200, high: 1300 })).toEqual(DEFAULT_PRICE_PILLS.tshirt);
    expect(pricePills('sac', null)).toEqual(DEFAULT_PRICE_PILLS.sac);
    expect(pricePills(null, null)).toEqual([]);
  });
  it('des prix par défaut pour chaque type, croissants et arrondis à 500', () => {
    for (const pills of Object.values(DEFAULT_PRICE_PILLS)) {
      expect(pills.length).toBe(3);
      expect(pills.every((v, i) => v % 500 === 0 && (i === 0 || v > pills[i - 1]))).toBe(true);
    }
  });
});
