// Sell-flow rules shared by the screens and both SellingRepo implementations (same checks as the server:
// supabase/migrations listings constraints + docs/API-v4.md).
import { RepoError } from '@/api/repository';
import type {
  AppConfig, DeliveryMethod, ItemType, ListingDraft, ListingStats, PriceHints, SizeType, HomeDelivery,
} from '@/api/types';
import { itemTypeLabel, SIZES, sizeLabel, sizeTypeFor } from '@/lib/catalog';

export const MIN_PRICE = 100;
export const MAX_PRICE = 10_000_000;
export const TITLE_MAX = 80;
export const DESCRIPTION_MAX = 2000;
export const DEFECT_COMMENT_MIN = 3;
/** Order of the delivery methods as stored (server enum order). */
const DELIVERY_ORDER: DeliveryMethod[] = ['relais', 'main_propre', 'yango'];

/** Used until app_config() has loaded (same values as the server defaults). */
export const DEFAULT_CONFIG: AppConfig = {
  commissionRate: 0.05, minPhotos: 1, maxPhotos: 8, escrowHours: 72, reservationHours: 2,
  deliveryFees: { main_propre: 0, relais: 1000, yango: 2500 },
  buyerFeeRate: 0.03, buyerFeeMin: 150,
  referral: { enabled: true, sellerSales: 3, perkDays: 60, minOrder: 2000, monthlyCap: 10 }, paymentNetworkChoice: false,
};

export function emptyDraft(): ListingDraft {
  return {
    photos: [], itemType: null, gender: null, sizeType: null, sizeValue: null, condition: null,
    defectLevel: 'none', defectComment: '', brand: '', color: '', title: '', description: '',
    price: null, negotiable: true, minOffer: null, deliveryMethods: ['main_propre', 'yango'],
    homeDelivery: 'fixe', homeDeliveryFee: null,
  };
}

/** Size scale for the draft (unique when the type has none). */
export function draftSizeType(itemType: ItemType | null, gender: ListingDraft['gender']): SizeType | null {
  if (!itemType) return null;
  return sizeTypeFor(itemType, gender) ?? 'unique';
}

export type { PriceHints };

/**
 * Prix de départ par type quand il y a trop peu d'annonces pour calculer (FCFA, friperie à Abidjan :
 * petits prix). Bas, courant, haut.
 */
export const DEFAULT_PRICE_PILLS: Record<ItemType, [number, number, number]> = {
  robe: [2000, 3500, 5000], traditionnel: [5000, 8000, 12000], ensemble: [3500, 5000, 8000],
  tshirt: [1000, 1500, 2500], chemise: [1500, 2500, 3500], pull: [2000, 3000, 4500], haut: [1500, 2500, 3500],
  veste: [3000, 5000, 8000], pantalon: [2000, 3000, 4500], jean: [2000, 3500, 5000], jupe: [1500, 2500, 4000],
  short: [1000, 2000, 3000], chaussures: [3000, 5000, 8000], sandales: [1500, 2500, 4000], pagne: [3000, 5000, 8000],
  sac: [2000, 3500, 6000], accessoire: [500, 1000, 2000], livre: [1000, 2000, 3000], jouet: [1000, 2000, 3500],
  autre: [1000, 2500, 5000],
};

/** Arrondi aux 500 FCFA les plus proches, 500 au minimum. */
export const roundPrice = (v: number) => Math.max(500, Math.round(v / 500) * 500);

/**
 * Trois prix suggérés pour un type : quartiles des annonces du même type s'il y en a assez,
 * arrondis à 500 ; sinon (ou si l'arrondi les confond) les prix par défaut du type.
 */
export function pricePills(itemType: ItemType | null, hints: PriceHints | null): number[] {
  if (!itemType) return [];
  if (hints && [hints.low, hints.median, hints.high].every((x) => Number.isFinite(x) && x >= MIN_PRICE)) {
    const pills = [...new Set([hints.low, hints.median, hints.high].map(roundPrice))].sort((a, b) => a - b);
    if (pills.length === 3 && pills[2] <= MAX_PRICE) return pills;
  }
  return [...(DEFAULT_PRICE_PILLS[itemType] ?? DEFAULT_PRICE_PILLS.autre)];
}

/** « 1 photo », « 3 photos ». */
export const photoCount = (n: number) => (n <= 1 ? `${Math.max(n, 0)} photo` : `${n} photos`);

/** "Robe Zara bleu" — type, brand, colour. */
export function suggestTitle(d: Pick<ListingDraft, 'itemType' | 'brand' | 'color'>): string {
  // A book's title is its real title, typed by the seller.
  if (!d.itemType || d.itemType === 'livre') return '';
  return [itemTypeLabel(d.itemType), d.brand.trim(), d.color.toLowerCase()].filter(Boolean).join(' ').slice(0, 80);
}

/** Garde la taille cohérente avec le type et le genre (et pas de couleur pour un livre). */
export function coherentDraft(draft: ListingDraft): ListingDraft {
  const d = { ...draft };
  const st = draftSizeType(d.itemType, d.gender);
  d.sizeType = st;
  if (!st || st === 'unique') d.sizeValue = st === 'unique' ? '' : null;
  else if (d.sizeValue && !SIZES[st].includes(d.sizeValue)) d.sizeValue = null;
  // Books: no colour (and none guessed from the cover).
  if (d.itemType === 'livre') d.color = '';
  return d;
}

/** ~70 % of the price, rounded to 100, always below the price (null if the price is too small). */
export function defaultMinOffer(price: number | null): number | null {
  if (!price || price < MIN_PRICE * 2) return null;
  const v = Math.round((price * 0.7) / 100) * 100;
  return v > 0 && v < price ? v : null;
}

export interface NormalizedDraft {
  itemType: ItemType;
  gender: NonNullable<ListingDraft['gender']>;
  sizeType: SizeType;
  sizeValue: string;
  sizeLabel: string;
  condition: NonNullable<ListingDraft['condition']>;
  defectLevel: ListingDraft['defectLevel'];
  defectComment: string | null;
  title: string;
  description: string;
  brand: string;
  color: string;
  price: number;
  negotiable: boolean;
  minOffer: number | null;
  deliveryMethods: DeliveryMethod[];
  homeDelivery: HomeDelivery;
  homeDeliveryFee: number | null;
}

/** Validates a draft like the server and returns the cleaned values; throws RepoError(message, code). */
export function validateDraft(d: ListingDraft, config: Pick<AppConfig, 'minPhotos' | 'maxPhotos'>): NormalizedDraft {
  if (d.photos.length < config.minPhotos) throw new RepoError(`${photoCount(config.minPhotos)} minimum`, 'photos_count');
  if (d.photos.length > config.maxPhotos) throw new RepoError(`${config.maxPhotos} photos maximum`, 'photos_count');
  if (!d.itemType) throw new RepoError('Choisissez le type d\'article.', 'item_type');
  if (!d.gender) throw new RepoError('Choisissez pour qui.', 'gender');
  const sizeType = draftSizeType(d.itemType, d.gender) ?? 'unique';
  const sizeValue = sizeType === 'unique' ? '' : (d.sizeValue ?? '').trim();
  if (sizeType !== 'unique' && !sizeValue) throw new RepoError('Choisissez la taille.', 'size');
  if (!d.condition) throw new RepoError('Choisissez l\'état.', 'condition');
  const defectComment = d.defectComment.trim();
  if (d.defectLevel !== 'none' && defectComment.length < DEFECT_COMMENT_MIN) {
    throw new RepoError('décrivez le défaut (3 caractères minimum).', 'defect_comment');
  }
  const title = d.title.trim();
  if (title.length < 3 || title.length > TITLE_MAX) throw new RepoError('Titre : 3 à 80 caractères.', 'title');
  const description = d.description.trim();
  if (description.length > DESCRIPTION_MAX) throw new RepoError('Description : 2 000 caractères maximum.', 'description');
  const price = d.price ?? 0;
  if (!Number.isInteger(price) || price < MIN_PRICE || price > MAX_PRICE) throw new RepoError('Prix minimum : 100 FCFA.', 'price');
  let minOffer: number | null = null;
  if (d.negotiable && d.minOffer != null && d.minOffer > 0) {
    if (d.minOffer >= price) throw new RepoError('L\'offre minimum doit être inférieure au prix.', 'min_offer');
    minOffer = d.minOffer;
  }
  const deliveryMethods = DELIVERY_ORDER.filter((m) => d.deliveryMethods.includes(m));
  if (!deliveryMethods.length) throw new RepoError('Choisissez au moins un mode de livraison.', 'delivery');
  const home = deliveryMethods.includes('yango');
  const homeDelivery = d.homeDelivery ?? 'fixe';
  const homeDeliveryFee = home && homeDelivery === 'fixe' ? d.homeDeliveryFee : null;
  // null = the usual fee (server default).
  if (homeDeliveryFee != null && (homeDeliveryFee < 0 || homeDeliveryFee > 50000)) {
    throw new RepoError('Indiquez les frais de livraison (0 à 50 000 FCFA).', 'home_delivery_fee');
  }
  return {
    itemType: d.itemType, gender: d.gender, sizeType, sizeValue, sizeLabel: sizeLabel(sizeType, sizeValue),
    condition: d.condition, defectLevel: d.defectLevel,
    defectComment: d.defectLevel === 'none' ? (defectComment || null) : defectComment,
    title, description, brand: d.brand.trim(), color: d.color.trim(), price,
    negotiable: d.negotiable, minOffer, deliveryMethods, homeDelivery, homeDeliveryFee,
  };
}

/** Same tip rules and wording as public.my_listing_stats() (docs/API-v4.md), first match wins. */
export const TIPS = {
  viewsNoOffer: 'Beaucoup de vues, aucune offre : baissez de 10 % ou ajoutez des photos.',
  fewPhotos: 'Ajoutez des photos : face, dos et détail.',
  fewViews: 'Peu de vues : changez la photo principale ou le titre.',
  favoritesNoOffer: 'Des favoris mais pas d\'offre : proposez un petit prix aux intéressées.',
} as const;

export function tipFor(s: Pick<ListingStats, 'status' | 'views' | 'offers' | 'conversations' | 'daysOnline' | 'favorites'> & { photoCount: number }): string | null {
  if (s.status !== 'active') return null;
  if (s.views >= 30 && s.offers === 0 && s.conversations === 0) return TIPS.viewsNoOffer;
  if (s.photoCount < 3) return TIPS.fewPhotos;
  if (s.daysOnline >= 7 && s.views < 10) return TIPS.fewViews;
  if (s.favorites >= 5 && s.offers === 0) return TIPS.favoritesNoOffer;
  return null;
}
