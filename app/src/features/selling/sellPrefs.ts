// Choix du vendeur retenus d'une annonce à l'autre : pour qui, remise (main propre / livraison),
// conditions et frais de livraison à domicile, ouvert aux offres. Enregistrés à la publication, sur
// l'appareil (AsyncStorage, qui passe par localStorage sur le web), et repris par chaque nouveau brouillon.
// Jamais le prix, la taille, le titre ni les photos.
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { DeliveryMethod, Gender, HomeDelivery, ListingDraft } from '@/api/types';
import { SELL_GENDERS } from '@/lib/catalog';

export interface SellPrefs {
  gender: Gender | null;
  deliveryMethods: DeliveryMethod[];
  homeDelivery: HomeDelivery;
  homeDeliveryFee: number | null;
  negotiable: boolean;
}

const KEY = 'refripe.sellPrefs.v1';
const GENDERS = new Set<string>(SELL_GENDERS.map((g) => g.value));
const METHODS = new Set<string>(['relais', 'main_propre', 'yango']);
const HOME = new Set<string>(['offerte', 'fixe', 'adresse']);

/** Ce qu'on retient d'une annonce publiée. */
export function prefsFromDraft(d: ListingDraft): SellPrefs {
  return {
    gender: d.gender,
    deliveryMethods: [...d.deliveryMethods],
    homeDelivery: d.homeDelivery,
    homeDeliveryFee: d.homeDelivery === 'fixe' ? d.homeDeliveryFee : null,
    negotiable: d.negotiable,
  };
}

/** Relit des choix enregistrés (ancienne version, valeur abîmée) : seuls les champs valides sont gardés. */
export function parsePrefs(raw: unknown): Partial<SellPrefs> {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const out: Partial<SellPrefs> = {};
  if (typeof r.gender === 'string' && GENDERS.has(r.gender)) out.gender = r.gender as Gender;
  if (Array.isArray(r.deliveryMethods)) {
    const m = r.deliveryMethods.filter((x): x is DeliveryMethod => typeof x === 'string' && METHODS.has(x));
    if (m.length) out.deliveryMethods = [...new Set(m)];
  }
  if (typeof r.homeDelivery === 'string' && HOME.has(r.homeDelivery)) out.homeDelivery = r.homeDelivery as HomeDelivery;
  if (typeof r.homeDeliveryFee === 'number' && Number.isInteger(r.homeDeliveryFee) && r.homeDeliveryFee >= 0) out.homeDeliveryFee = r.homeDeliveryFee;
  if (typeof r.negotiable === 'boolean') out.negotiable = r.negotiable;
  return out;
}

/** Nouveau brouillon prérempli avec les choix retenus (le vendeur peut tout changer). */
export function applyPrefs(d: ListingDraft, prefs: Partial<SellPrefs> | null): ListingDraft {
  if (!prefs) return d;
  return { ...d, ...prefs, deliveryMethods: prefs.deliveryMethods ? [...prefs.deliveryMethods] : d.deliveryMethods };
}

export async function saveSellPrefs(d: ListingDraft): Promise<void> {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(prefsFromDraft(d))); } catch { /* stockage plein : rien de retenu */ }
}

export async function loadSellPrefs(): Promise<Partial<SellPrefs> | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? parsePrefs(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
