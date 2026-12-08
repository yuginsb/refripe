// French labels and option lists shared by every screen. Keep copy short and human.
import type {
  CountryCode, DefectLevel, DeliveryMethod, DisputeReason, Gender, ItemCondition, ItemType, ListingSort,
  OrderStatus, PaymentMethod, ReportReason, SizeType,
} from '@/api/types';

export const GENDERS: { value: Gender | null; label: string }[] = [
  { value: null, label: 'Tout' },
  { value: 'femme', label: 'Femme' },
  { value: 'homme', label: 'Homme' },
  { value: 'enfant', label: 'Enfants' },
  { value: 'bebe', label: 'Bébés' },
];

export const ITEM_TYPES: { value: ItemType; label: string }[] = [
  { value: 'robe', label: 'Robe' },
  { value: 'pagne', label: 'Pagne' },
  { value: 'ensemble', label: 'Ensemble' },
  { value: 'haut', label: 'Haut' },
  { value: 'chemise', label: 'Chemise' },
  { value: 'pantalon', label: 'Pantalon' },
  { value: 'jean', label: 'Jean' },
  { value: 'jupe', label: 'Jupe' },
  { value: 'chaussures', label: 'Chaussures' },
  { value: 'sac', label: 'Sac' },
  { value: 'accessoire', label: 'Accessoire' },
  { value: 'autre', label: 'Autre' },
];
export const itemTypeLabel = (t: ItemType) => ITEM_TYPES.find((x) => x.value === t)?.label ?? 'Autre';

/**
 * Which size scale applies to an item type (v4 audit fix: filters and the sell flow only show
 * the sizes that make sense). `null` = no size (bags, accessories, fabric).
 */
export function sizeTypeFor(t: ItemType, gender: Gender | null = null): SizeType | null {
  if (gender === 'enfant' || gender === 'bebe') return t === 'sac' || t === 'accessoire' || t === 'autre' ? null : 'enfant';
  switch (t) {
    case 'chaussures': return 'chaussures';
    case 'pantalon': case 'jean': return 'pantalon';
    case 'sac': case 'accessoire': case 'pagne': case 'autre': return null;
    default: return 'haut';
  }
}

export const SIZES: Record<SizeType, string[]> = {
  haut: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  pantalon: ['34', '36', '38', '40', '42', '44', '46'],
  chaussures: ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45'],
  enfant: ['0-3 mois', '3-6 mois', '6-12 mois', '1 an', '2 ans', '3 ans', '4 ans', '6 ans', '8 ans', '10 ans', '12 ans'],
  unique: [],
};
export const SIZE_SECTION_LABEL: Record<SizeType, string> = {
  haut: 'Taille', pantalon: 'Taille', chaussures: 'Pointure', enfant: 'Âge', unique: 'Taille',
};
/** "Taille M", "Pointure 42", "4 ans", "Taille unique". */
export function sizeLabel(type: SizeType, value: string): string {
  if (type === 'unique' || !value) return 'Taille unique';
  if (type === 'chaussures') return `Pointure ${value}`;
  if (type === 'enfant') return value;
  return `Taille ${value}`;
}

export const CONDITIONS: { value: ItemCondition; label: string }[] = [
  { value: 'new_with_tags', label: 'Neuf avec étiquette' },
  { value: 'excellent', label: 'Excellent état' },
  { value: 'very_good', label: 'Très bon état' },
  { value: 'good', label: 'Bon état' },
  { value: 'fair', label: 'État correct' },
];
export const conditionLabel = (c: ItemCondition) => CONDITIONS.find((x) => x.value === c)?.label ?? '';

export const DEFECT_LEVELS: { value: DefectLevel; label: string }[] = [
  { value: 'none', label: 'Aucun défaut' },
  { value: 'minor', label: 'Petit défaut' },
  { value: 'visible', label: 'Défaut visible' },
];
export const defectLabel = (d: DefectLevel) => DEFECT_LEVELS.find((x) => x.value === d)?.label ?? '';

export const DELIVERY: { value: DeliveryMethod; label: string; detail: string }[] = [
  { value: 'main_propre', label: 'Main propre', detail: 'Rendez-vous dans la commune' },
  { value: 'relais', label: 'Point relais', detail: '24-48 h' },
  { value: 'yango', label: 'Coursier Yango', detail: '30-60 min' },
];
export const deliveryLabel = (d: DeliveryMethod) => DELIVERY.find((x) => x.value === d)?.label ?? '';

export const PAYMENTS: { value: PaymentMethod; label: string }[] = [
  { value: 'wave', label: 'Wave' },
  { value: 'orange_money', label: 'Orange Money' },
];
export const paymentLabel = (p: PaymentMethod) => PAYMENTS.find((x) => x.value === p)?.label ?? '';

export const SORTS: { value: ListingSort; label: string }[] = [
  { value: 'recent', label: 'Plus récents' },
  { value: 'price_asc', label: 'Prix croissant' },
  { value: 'price_desc', label: 'Prix décroissant' },
  { value: 'popular', label: 'Populaires' },
];

export const BUDGETS: { value: number; label: string }[] = [
  { value: 2000, label: '− 2 000' },
  { value: 5000, label: '− 5 000' },
  { value: 10000, label: '− 10 000' },
];

export const CITIES = ['Abidjan', 'Dakar'] as const;
export type City = (typeof CITIES)[number];

/** Countries and the cities open at launch (same list as private.city_country on the server). */
export const COUNTRIES: { code: CountryCode; label: string; cities: City[] }[] = [
  { code: 'CI', label: "Côte d'Ivoire", cities: ['Abidjan'] },
  { code: 'SN', label: 'Sénégal', cities: ['Dakar'] },
];
export const countryLabel = (c: CountryCode) => COUNTRIES.find((x) => x.code === c)?.label ?? '';
export const citiesOf = (c: CountryCode): City[] => COUNTRIES.find((x) => x.code === c)?.cities ?? [];
export const countryOfCity = (city: string): CountryCode => (city === 'Dakar' ? 'SN' : 'CI');
export const DISTRICTS: Record<(typeof CITIES)[number], string[]> = {
  Abidjan: ['Cocody', 'Plateau', 'Marcory', 'Yopougon', 'Treichville', 'Koumassi', 'Adjamé', 'Abobo', 'Port-Bouët', 'Riviera', 'Bingerville'],
  Dakar: ['Plateau', 'Almadies', 'Médina', 'Mermoz', 'Ouakam', 'Parcelles', 'Yoff', 'Sacré-Cœur'],
};

export const DISPUTE_REASONS: { value: DisputeReason; label: string }[] = [
  { value: 'not_received', label: 'Pas reçu' },
  { value: 'not_as_described', label: 'Pas conforme' },
  { value: 'damaged', label: 'Abîmé' },
  { value: 'other', label: 'Autre' },
];

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'counterfeit', label: 'Contrefaçon' },
  { value: 'prohibited', label: 'Article interdit' },
  { value: 'misleading', label: 'Annonce trompeuse' },
  { value: 'offensive', label: 'Contenu choquant' },
  { value: 'scam', label: 'Arnaque' },
  { value: 'other', label: 'Autre' },
];

/** Buyer-facing step of an order (4-step tracker: Payé · Expédié · Remis · Terminé). */
export const ORDER_STEPS = ['Payé', 'Expédié', 'Remis', 'Terminé'] as const;
export function orderStep(s: OrderStatus): number {
  switch (s) {
    case 'PAYMENT_PENDING': return -1;
    case 'PAID': case 'AWAITING_SHIPMENT': return 0;
    case 'SHIPPED': return 1;
    case 'DELIVERED': case 'BUYER_VALIDATION': case 'DISPUTED': return 2;
    default: return 3;
  }
}
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PAYMENT_PENDING: 'Paiement en attente',
  PAID: 'Payée',
  AWAITING_SHIPMENT: 'À expédier',
  SHIPPED: 'Expédiée',
  DELIVERED: 'Remise',
  BUYER_VALIDATION: 'À confirmer',
  COMPLETED: 'Terminée',
  CANCELLED: 'Annulée, remboursée',
  DISPUTED: 'Litige en cours',
  RETURN_PENDING: 'Retour en cours',
  REFUNDED: 'Remboursée',
};

/** Local words people type → item types (search). Accent-insensitive matching is done by the repo. */
export const SEARCH_SYNONYMS: Record<string, ItemType[]> = {
  wax: ['pagne', 'robe', 'ensemble'],
  pagne: ['pagne'],
  bazin: ['robe', 'ensemble'],
  boubou: ['robe', 'ensemble'],
  tissu: ['pagne'],
  basket: ['chaussures'],
  baskets: ['chaussures'],
  sandale: ['chaussures'],
  sac: ['sac'],
  jean: ['jean'],
  jupe: ['jupe'],
};
