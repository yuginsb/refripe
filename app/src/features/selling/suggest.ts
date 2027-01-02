// Proposition du titre, du type, du genre, de la couleur et de la marque à partir de la première photo
// (Edge Function suggest-listing). Ici, seulement la logique pure : lecture de la réponse et fusion dans
// le brouillon sans jamais écraser ce que le vendeur a saisi. La réduction de l'image est dans suggestPhoto.ts.
import type { Gender, ItemType, ListingDraft, ListingSuggestion } from '@/api/types';
import { ITEM_TYPES, SELL_GENDERS } from '@/lib/catalog';

import type { SellState } from './draftStore';
import { coherentDraft, suggestTitle, TITLE_MAX } from './rules';

/** En dessous, seul le titre est proposé (type, genre, couleur et marque trop incertains). */
export const MIN_CONFIDENCE = 0.5;

const TYPES = new Set<string>(ITEM_TYPES.map((t) => t.value));
const GENDERS = new Set<string>(SELL_GENDERS.map((g) => g.value));
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Réponse de la fonction → proposition valide, ou null (champ manquant, valeur hors catalogue…). */
export function parseSuggestion(raw: unknown): ListingSuggestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const title = str(r.title, TITLE_MAX);
  if (title.length < 3) return null;
  const itemType = (typeof r.itemType === 'string' && TYPES.has(r.itemType) ? r.itemType : 'autre') as ItemType;
  const confidence = typeof r.confidence === 'number' && Number.isFinite(r.confidence) ? Math.min(1, Math.max(0, r.confidence)) : 0;
  const s: ListingSuggestion = { title, itemType, color: str(r.color, 20), brand: str(r.brand, 40), confidence };
  if (typeof r.gender === 'string' && GENDERS.has(r.gender)) s.gender = r.gender as Gender;
  return s;
}

/**
 * Applique la proposition aux seuls champs que le vendeur n'a pas touchés :
 * - titre : si le vendeur ne l'a pas écrit lui-même (titleTouched faux), et si le type qu'il a choisi ne
 *   contredit pas la proposition ;
 * - type : s'il n'en a pas choisi ou a choisi « Autre » ;
 * - genre, couleur, marque : seulement s'ils sont vides.
 * Confiance < 0,5 : seulement le titre. Renvoie null si rien ne change.
 */
export function mergeSuggestion(s: SellState, sug: ListingSuggestion): SellState | null {
  const d = s.draft;
  const patch: Partial<ListingDraft> = {};
  const sure = sug.confidence >= MIN_CONFIDENCE;

  if (sure) {
    if (sug.itemType !== 'autre' && (!d.itemType || d.itemType === 'autre')) patch.itemType = sug.itemType;
    if (sug.gender && !d.gender) patch.gender = sug.gender;
    if (sug.color && !d.color.trim()) patch.color = sug.color.toLowerCase();
    if (sug.brand && !d.brand.trim()) patch.brand = sug.brand;
  }

  let titleSuggested = s.titleSuggested;
  let title: string | undefined;
  if (!s.titleTouched) {
    const chosen = d.itemType && d.itemType !== 'autre' ? d.itemType : null;
    // Le vendeur a choisi « Robe » et la photo dit « Jupe » : on ne lui met pas un titre de jupe.
    const contradicts = chosen != null && sug.itemType !== 'autre' && sug.itemType !== chosen;
    if (!contradicts) { title = sug.title; titleSuggested = true; }
    else if ('brand' in patch || 'color' in patch) title = suggestTitle({ ...d, ...patch });
  }

  if (!Object.keys(patch).length && (title === undefined || title === d.title)) return null;
  const draft = coherentDraft({ ...d, ...patch, ...(title !== undefined ? { title } : {}) });
  return { ...s, titleSuggested, draft };
}
