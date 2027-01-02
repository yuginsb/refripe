// Sell draft persisted in AsyncStorage on every change (photos as local URIs; data: URIs on the web so they
// survive a reload). Only touched from effects / handlers (static web rendering).
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ListingDraft } from '@/api/types';

import { emptyDraft } from './rules';

export type PhotoSlot = 'face' | 'dos' | 'detail' | 'defaut' | 'autre';
export const GUIDED_SLOTS: { slot: Exclude<PhotoSlot, 'autre'>; label: string }[] = [
  { slot: 'face', label: 'Face' },
  { slot: 'dos', label: 'Dos' },
  { slot: 'detail', label: 'Étiquette ou détail' },
  { slot: 'defaut', label: 'Défaut' },
];
export const slotLabel = (s: PhotoSlot) => GUIDED_SLOTS.find((g) => g.slot === s)?.label ?? 'Autre';

export interface SellState {
  step: 0 | 1 | 2;
  draft: ListingDraft;
  /** slots[i] = what photos[i] shows. */
  slots: PhotoSlot[];
  titleTouched: boolean;
  minOfferTouched: boolean;
  /** La proposition à partir de la première photo a été demandée (une seule fois par brouillon). */
  suggestRequested: boolean;
  /** Le titre actuel vient de cette proposition (mention « Proposé à partir de votre photo »). */
  titleSuggested: boolean;
}

export const initialSellState = (): SellState => ({
  step: 0, draft: emptyDraft(), slots: [], titleTouched: false, minOfferTouched: false,
  suggestRequested: false, titleSuggested: false,
});

export function isBlank(s: SellState): boolean {
  const d = s.draft;
  // « Pour qui » ne compte pas : il est prérempli par les choix retenus (sellPrefs.ts).
  return !d.photos.length && !d.itemType && !d.condition && !d.brand && !d.title && !d.description && d.price == null;
}

const KEY = 'refripe.sellDraft.v1';

export async function loadDraft(): Promise<SellState | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as SellState;
    if (!s?.draft || !Array.isArray(s.draft.photos)) return null;
    const slots = s.draft.photos.map((_, i) => s.slots?.[i] ?? 'autre');
    return { ...initialSellState(), ...s, draft: { ...emptyDraft(), ...s.draft }, slots };
  } catch {
    return null;
  }
}

export async function saveDraft(s: SellState): Promise<void> {
  try {
    if (isBlank(s)) await AsyncStorage.removeItem(KEY);
    else await AsyncStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage full (large photos on the web): the draft simply isn't kept.
  }
}

export async function clearDraft(): Promise<void> {
  try { await AsyncStorage.removeItem(KEY); } catch { /* ignore */ }
}
