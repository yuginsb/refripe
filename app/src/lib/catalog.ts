// French labels and option lists shared by every screen. Keep copy short and human.
import type {
  DefectLevel, DeliveryMethod, DisputeReason, Gender, ItemCondition, ItemType, ListingSort,
  OrderStatus, PaymentMethod, ReportReason, SizeType,
} from '@/api/types';

/** « Pour qui » when selling: « Tout » (mixte) shows in both Femme and Homme. */
export const SELL_GENDERS: { value: Gender; label: string }[] = [
  { value: 'femme', label: 'Femme' },
  { value: 'homme', label: 'Homme' },
  { value: 'enfant', label: 'Enfants' },
  { value: 'bebe', label: 'Bébés' },
  { value: 'mixte', label: 'Tout' },
];

/** Home delivery terms, as the seller picks them and as buyers read them. */
export const HOME_DELIVERY: { value: import('@/api/types').HomeDelivery; label: string; detail: string }[] = [
  { value: 'offerte', label: 'Livraison offerte', detail: 'Vous payez le coursier, l’acheteur ne paie rien en plus' },
  { value: 'fixe', label: 'Frais fixes', detail: 'Vous fixez le montant, payé par l’acheteur avec l’article' },
  { value: 'adresse', label: 'Selon l’adresse', detail: 'L’acheteur paie le coursier à la livraison, selon la distance' },
];

/** What the buyer pays for home delivery on this listing: amount at checkout + how it reads. */
export function homeDeliveryTerms(l: { homeDelivery?: import('@/api/types').HomeDelivery; homeDeliveryFee?: number | null }, defaultFee: number) {
  const mode = l.homeDelivery ?? 'fixe';
  if (mode === 'offerte') return { amount: 0, label: 'Offerte', onArrival: false };
  if (mode === 'adresse') return { amount: 0, label: 'Au coursier', onArrival: true };
  const amount = l.homeDeliveryFee ?? defaultFee;
  return { amount, label: amount === 0 ? 'Offerte' : `${amount.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} FCFA`, onArrival: false };
}

export const GENDERS: { value: Gender | null; label: string }[] = [
  { value: 'femme', label: 'Femme' },
  { value: 'homme', label: 'Homme' },
  { value: 'enfant', label: 'Enfants' },
  { value: 'bebe', label: 'Bébés' },
  { value: null, label: 'Tout' },
];

/**
 * What people wear and sell most (v4.5), with what each type covers.
 * « haut » stays for listings published before v4.5 but is no longer offered.
 */
export const ITEM_TYPES: { value: ItemType; label: string; detail: string }[] = [
  { value: 'robe', label: 'Robe', detail: 'Robe courte, longue, de soirée, en wax' },
  { value: 'traditionnel', label: 'Tenue traditionnelle', detail: 'Boubou, kaftan, bazin, dashiki, complet pagne' },
  { value: 'ensemble', label: 'Ensemble', detail: 'Deux-pièces, tailleur, costume, survêtement' },
  { value: 'tshirt', label: 'T-shirt et polo', detail: 'T-shirt, polo, débardeur, maillot de foot' },
  { value: 'chemise', label: 'Chemise et chemisier', detail: 'Chemise, chemisier, blouse' },
  { value: 'pull', label: 'Pull et sweat', detail: 'Pull, sweat, hoodie, gilet' },
  { value: 'veste', label: 'Veste et manteau', detail: 'Veste, blouson, blazer, manteau' },
  { value: 'pantalon', label: 'Pantalon', detail: 'Pantalon de ville, chino, cargo, jogging' },
  { value: 'jean', label: 'Jean', detail: 'Jean droit, slim, large' },
  { value: 'jupe', label: 'Jupe', detail: 'Jupe courte, longue, en wax' },
  { value: 'short', label: 'Short et culotte', detail: 'Short, bermuda, culotte' },
  { value: 'chaussures', label: 'Chaussures', detail: 'Baskets, escarpins, mocassins, bottines' },
  { value: 'sandales', label: 'Sandales et claquettes', detail: 'Sandales, claquettes, tongs, mules' },
  { value: 'pagne', label: 'Pagne et tissu', detail: 'Wax, kente, bogolan, au mètre ou en yards' },
  { value: 'sac', label: 'Sac', detail: 'Sac à main, sac à dos, pochette' },
  { value: 'accessoire', label: 'Accessoire', detail: 'Bijoux, ceinture, foulard, casquette, lunettes' },
  { value: 'livre', label: 'Livre', detail: 'Roman, BD, manga, manuel scolaire, livre pour enfants' },
  { value: 'jouet', label: 'Jouets et jeux', detail: 'Peluches, poupées, jeux de société, puzzles, jeux vidéo' },
  { value: 'autre', label: 'Autre', detail: 'Tout le reste' },
];
const LEGACY_TYPES: { value: ItemType; label: string }[] = [{ value: 'haut', label: 'Haut' }];
export const itemTypeLabel = (t: ItemType) => [...ITEM_TYPES, ...LEGACY_TYPES].find((x) => x.value === t)?.label ?? 'Autre';

/**
 * Which size scale applies to an item type (v4 audit fix: filters and the sell flow only show
 * the sizes that make sense). `null` = no size (bags, accessories, fabric).
 */
export function sizeTypeFor(t: ItemType, gender: Gender | null = null): SizeType | null {
  if (gender === 'enfant' || gender === 'bebe') return t === 'sac' || t === 'accessoire' || t === 'autre' || t === 'pagne' || t === 'livre' || t === 'jouet' ? null : 'enfant';
  switch (t) {
    // Pointure
    case 'chaussures': case 'sandales': return 'chaussures';
    // Taille en chiffres (34, 36, 38…)
    case 'pantalon': case 'jean': case 'jupe': case 'short': return 'pantalon';
    // No size
    case 'sac': case 'accessoire': case 'pagne': case 'autre': case 'livre': case 'jouet': return null;
    // Taille en lettres (XS, S, M…): robe, t-shirt, chemise, pull, veste, ensemble, tenue traditionnelle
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
/**
 * Size scales are generic: the same « M » fits a dress and a t-shirt, the same « 40 » trousers and
 * shorts. (Internal keys « haut » / « pantalon » are historical names of the two clothing scales.)
 */
export const SIZE_SECTION_LABEL: Record<SizeType, string> = {
  haut: 'Taille', pantalon: 'Taille', chaussures: 'Pointure', enfant: 'Âge', unique: 'Taille',
};
/** Names of the scales where several can show at once (filters, « Mes tailles »). */
export const SIZE_SCALE_NAME: Record<SizeType, string> = {
  haut: 'Taille S, M, L', pantalon: 'Taille 36, 38, 40', chaussures: 'Pointure', enfant: 'Âge', unique: 'Taille unique',
};
/** "Taille M", "Pointure 42", "4 ans", "Taille unique". */
export function sizeLabel(type: SizeType, value: string): string {
  // No size for bags, accessories, fabric…: nothing to show.
  if (type === 'unique' || !value) return '';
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

/**
 * Delivery offered today: hand to hand, or home delivery by courier (internal value « yango »).
 * No relay points for now; « relais » only names older orders.
 */
export const DELIVERY: { value: DeliveryMethod; label: string; detail: string }[] = [
  { value: 'main_propre', label: 'Main propre', detail: 'Lieu à convenir avec le vendeur' },
  { value: 'yango', label: 'Livraison à domicile', detail: 'Par coursier, à l’adresse de votre choix' },
];
const LEGACY_DELIVERY: { value: DeliveryMethod; label: string; detail: string }[] = [
  { value: 'relais', label: 'Point relais', detail: '' },
];
export const deliveryLabel = (d: DeliveryMethod) => [...DELIVERY, ...LEGACY_DELIVERY].find((x) => x.value === d)?.label ?? '';

/**
 * The buyer's network, chosen in ReFripe before paying: Jèko needs it to open the payment request,
 * and the order keeps it (« Payé avec MTN MoMo »). With SasPay (fallback), the buyer confirms it on
 * SasPay's page.
 */
export const PAYMENTS: { value: PaymentMethod; label: string; countries: string[] }[] = [
  { value: 'wave', label: 'Wave', countries: ['CI', 'SN', 'ML', 'BF', 'GM', 'UG'] },
  { value: 'orange_money', label: 'Orange Money', countries: ['CI', 'SN', 'ML', 'BF', 'CM', 'GN', 'NE', 'CD', 'CF', 'MG', 'BW', 'LR', 'SL', 'GW'] },
  { value: 'mtn', label: 'MTN MoMo', countries: ['CI', 'CM', 'GH', 'BJ', 'GN', 'UG', 'RW', 'ZM', 'CG'] },
  { value: 'moov', label: 'Moov Money', countries: ['CI', 'BJ', 'TG', 'BF', 'ML', 'NE'] },
  { value: 'djamo', label: 'Djamo', countries: ['CI', 'SN'] },
  // No choice in ReFripe (SasPay asks on its own page): the order says « Mobile Money ».
  { value: 'mobile_money', label: 'Mobile Money', countries: [] },
];
/** Methods open in a country (all of them when none matches, so nobody is stuck). */
const ENABLED_PAYMENTS: PaymentMethod[] = ['wave', 'orange_money', 'mtn', 'moov', 'djamo'];
export const paymentsFor = (country: string | null | undefined, chooseNetwork = true) => {
  if (!chooseNetwork) return PAYMENTS.filter((p) => p.value === 'mobile_money');
  const open = PAYMENTS.filter((p) => ENABLED_PAYMENTS.includes(p.value));
  const list = open.filter((p) => !country || p.countries.includes(country));
  return list.length ? list : open;
};
export const paymentLabel = (p: PaymentMethod) => PAYMENTS.find((x) => x.value === p)?.label ?? '';

export const SORTS: { value: ListingSort; label: string }[] = [
  { value: 'recent', label: 'Plus récents' },
  { value: 'price_asc', label: 'Prix croissant' },
  { value: 'price_desc', label: 'Prix décroissant' },
  { value: 'popular', label: 'Populaires' },
];

/** Budget ranges of the filters (min included, max included; null = open end). */
export const BUDGETS: { key: string; min: number | null; max: number | null; label: string }[] = [
  { key: '0-2000', min: null, max: 2000, label: 'Moins de 2 000 F' },
  { key: '2000-5000', min: 2000, max: 5000, label: '2 000 à 5 000 F' },
  { key: '5000-10000', min: 5000, max: 10000, label: '5 000 à 10 000 F' },
  { key: '10000-20000', min: 10000, max: 20000, label: '10 000 à 20 000 F' },
  { key: '20000+', min: 20000, max: null, label: 'Plus de 20 000 F' },
];
export const budgetOf = (min: number | null, max: number | null) => BUDGETS.find((b) => b.min === min && b.max === max) ?? null;

export { AFRICA, citiesOf, countryLabel, countryOfCity, districtsOf, OTHER_CITY } from './geo';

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

/** Buyer-facing step of an order (3-step tracker: Payé, Remis, Terminé). */
export const ORDER_STEPS = ['Payé', 'Remis', 'Terminé'] as const;
export function orderStep(s: OrderStatus): number {
  switch (s) {
    case 'PAYMENT_PENDING': return -1;
    case 'PAID': case 'AWAITING_SHIPMENT': case 'SHIPPED': return 0;
    case 'DELIVERED': case 'BUYER_VALIDATION': case 'DISPUTED': return 1;
    default: return 2;
  }
}
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PAYMENT_PENDING: 'Paiement en attente',
  PAID: 'Payée',
  AWAITING_SHIPMENT: 'À remettre',
  SHIPPED: 'Chez le coursier',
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
