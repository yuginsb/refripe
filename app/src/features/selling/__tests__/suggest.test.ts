import { describe, expect, it } from '@jest/globals';

import type { ListingSuggestion } from '@/api/types';
import { createDemoRepo } from '@/api/demo';
import { ITEM_TYPES, SELL_GENDERS } from '@/lib/catalog';

import type { SellState } from '../draftStore';
import { emptyDraft } from '../rules';
import { mergeSuggestion, parseSuggestion } from '../suggest';

// Même état initial que initialSellState() (draftStore importe AsyncStorage, absent sous jest).
const initialSellState = (): SellState => ({
  step: 0, draft: emptyDraft(), slots: [], titleTouched: false, minOfferTouched: false, suggestRequested: false, titleSuggested: false,
});

const sug = (p: Partial<ListingSuggestion> = {}): ListingSuggestion => ({
  title: 'Robe longue en wax orange', itemType: 'robe', gender: 'femme', color: 'orange', brand: 'Vlisco', confidence: 0.9, ...p,
});

function state(p: Partial<SellState['draft']> = {}, s: Partial<SellState> = {}): SellState {
  const base = initialSellState();
  return { ...base, ...s, draft: { ...base.draft, photos: [{ uri: 'file:///p1.jpg', width: 1280, height: 960 }], ...p } };
}

describe('mergeSuggestion (proposition à partir de la première photo)', () => {
  it('remplit un brouillon vierge', () => {
    const out = mergeSuggestion(state(), sug())!;
    expect(out.draft).toMatchObject({ title: 'Robe longue en wax orange', itemType: 'robe', gender: 'femme', color: 'orange', brand: 'Vlisco' });
    expect(out.titleSuggested).toBe(true);
    // Taille remise en cohérence avec le type (robe = tailles en lettres, à choisir).
    expect(out.draft.sizeType).toBe('haut');
    expect(out.draft.sizeValue).toBeNull();
  });

  it("n'écrase jamais un titre écrit par le vendeur", () => {
    const out = mergeSuggestion(state({ title: 'Ma belle robe' }, { titleTouched: true }), sug());
    expect(out!.draft.title).toBe('Ma belle robe');
    expect(out!.titleSuggested).toBe(false);
  });

  it('ne change pas le type choisi, sauf « Autre »', () => {
    const chosen = mergeSuggestion(state({ itemType: 'jupe', title: 'Jupe' }), sug())!;
    expect(chosen.draft.itemType).toBe('jupe');
    // Type choisi contredit par la photo : pas de titre de robe sur une jupe.
    expect(chosen.draft.title).not.toBe('Robe longue en wax orange');
    const other = mergeSuggestion(state({ itemType: 'autre', title: 'Autre' }), sug())!;
    expect(other.draft.itemType).toBe('robe');
    expect(other.draft.title).toBe('Robe longue en wax orange');
  });

  it('garde la couleur, la marque et le genre déjà remplis', () => {
    const out = mergeSuggestion(state({ color: 'bleu', brand: 'Zara', gender: 'homme' }), sug())!;
    expect(out.draft).toMatchObject({ color: 'bleu', brand: 'Zara', gender: 'homme', itemType: 'robe' });
  });

  it('confiance faible : seulement le titre', () => {
    const out = mergeSuggestion(state(), sug({ confidence: 0.3 }))!;
    expect(out.draft).toMatchObject({ title: 'Robe longue en wax orange', itemType: null, gender: null, color: '', brand: '' });
  });

  it('rien à changer : null', () => {
    const out = mergeSuggestion(state({ itemType: 'robe', gender: 'femme', color: 'bleu', brand: 'Zara', title: 'Robe' }, { titleTouched: true }), sug());
    expect(out).toBeNull();
  });

  it('livre : pas de couleur', () => {
    const out = mergeSuggestion(state(), sug({ itemType: 'livre', title: "L'Enfant noir", color: 'rouge', brand: 'Camara Laye', gender: undefined }))!;
    expect(out.draft).toMatchObject({ itemType: 'livre', title: "L'Enfant noir", color: '', brand: 'Camara Laye' });
  });
});

describe('parseSuggestion', () => {
  it('refuse une réponse invalide et ramène les valeurs hors catalogue', () => {
    expect(parseSuggestion(null)).toBeNull();
    expect(parseSuggestion({ title: 'x' })).toBeNull();
    const s = parseSuggestion({ title: '  Sac   à main ', itemType: 'valise', gender: 'chat', color: 'noir', brand: '', confidence: 7 })!;
    expect(s).toEqual({ title: 'Sac à main', itemType: 'autre', color: 'noir', brand: '', confidence: 1 });
  });
});

describe('suggestListing (démo)', () => {
  it('renvoie une proposition plausible', async () => {
    const { repo } = createDemoRepo();
    const s = await repo.suggestListing('data:image/jpeg;base64,AAAA');
    expect(s?.title.length).toBeGreaterThan(3);
    expect(await repo.suggestListing('pas une image')).toBeNull();
  });
});

describe('Edge Function suggest-listing', () => {
  it('a les mêmes types et genres que le catalogue', () => {
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    const fs = require('fs') as { readFileSync(p: string, enc: string): string };
    const src = fs.readFileSync(`${process.cwd()}/../supabase/functions/suggest-listing/index.ts`, 'utf8');
    const block = (name: string) => src.slice(src.indexOf(`const ${name}:`), src.indexOf('];', src.indexOf(`const ${name}:`)));
    const values = (b: string) => [...b.matchAll(/\["([a-z]+)", "/g)].map((m) => m[1]);
    expect(values(block('ITEM_TYPES'))).toEqual(ITEM_TYPES.map((t) => t.value));
    expect(values(block('GENDERS'))).toEqual(SELL_GENDERS.map((g) => g.value));
  });
});
