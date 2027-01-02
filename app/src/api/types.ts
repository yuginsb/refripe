// Domain model shared by every screen (CONTRACT — rename nothing without updating all features).
// Mirrors the Supabase schema (supabase/migrations) and the former Swift app (ReFripe/Core/Models.swift).
// Money is always an integer amount in FCFA (XOF has no minor unit). Dates are ISO strings.

export type FCFA = number;
export type UUID = string;
export type ISODate = string;

export type Gender = 'femme' | 'homme' | 'enfant' | 'bebe' | 'mixte';
/** Home delivery: who pays the courier (see lib/catalog HOME_DELIVERY). */
export type HomeDelivery = 'offerte' | 'fixe' | 'adresse';
export type ItemCondition = 'new_with_tags' | 'excellent' | 'very_good' | 'good' | 'fair';
export type SizeType = 'haut' | 'pantalon' | 'chaussures' | 'enfant' | 'unique';
export type ItemType =
  | 'robe' | 'pagne' | 'ensemble' | 'haut' | 'chemise' | 'pantalon'
  | 'jean' | 'jupe' | 'chaussures' | 'sac' | 'accessoire' | 'autre'
  | 'tshirt' | 'pull' | 'veste' | 'traditionnel' | 'short' | 'sandales' | 'livre' | 'jouet';
export type DeliveryMethod = 'relais' | 'main_propre' | 'yango';
export type PaymentMethod = 'wave' | 'orange_money' | 'mtn' | 'moov' | 'djamo' | 'mobile_money';
export type ListingStatus = 'active' | 'reserved' | 'sold' | 'removed';
/** v4: declared at publication, shown under the condition on the listing page. */
export type DefectLevel = 'none' | 'minor' | 'visible';

/** A photo: a remote URL (Supabase Storage / absolute) or a bundled demo asset key ("listing-3"). */
export type Photo = { url: string } | { asset: string };

export interface Listing {
  id: UUID;
  sellerId: UUID;
  title: string;
  description: string;
  price: FCFA;
  oldPrice: FCFA | null;          // set when the price dropped → "Prix en baisse"
  itemType: ItemType;
  sizeType: SizeType;
  sizeValue: string;              // raw value used by filters: "M", "42", "4 ans", "" for unique
  sizeLabel: string;              // display: "Taille M", "Pointure 42", "Taille unique"
  gender: Gender;
  condition: ItemCondition;
  defectLevel: DefectLevel;       // v4
  defectComment: string | null;
  brand: string;
  color: string;
  city: string;
  district: string;
  photos: Photo[];
  views: number;
  favoritesCount: number;
  negotiable: boolean;
  /** Seller's private floor — only ever present on MY listings. */
  minOffer: FCFA | null;
  deliveryMethods: DeliveryMethod[];
  /** Home delivery terms chosen by the seller (« yango » = à domicile). */
  homeDelivery?: HomeDelivery;
  homeDeliveryFee?: FCFA | null;
  status: ListingStatus;
  createdAt: ISODate;
  reservedUntil: ISODate | null;  // only `reservedFor` may buy until then (2 h after an accepted offer)
  reservedFor: UUID | null;
  /** Only on MY listings: checked or removed by the ReFripe team (status is then 'removed'). */
  moderation?: ListingModeration | null;
}

export interface ListingModeration {
  /** pending: en vérification, hidden: retirée par l'équipe, owner_banned: compte fermé. */
  state: 'pending' | 'hidden' | 'owner_banned';
  reason: string;
}

/** ISO 3166-1 alpha-2 code of an African country (see lib/geo). */
export type CountryCode = string;
export type Sex = 'f' | 'm';
/** Private: seen and edited by the person only. */
/** Test phase: colour theme vote (web). `counts` per theme name. */
export interface ThemeVotes { mine: string | null; comment: string; total: number; counts: Record<string, number> }

export interface ProfileDetails { lastName: string; birthDate: string | null; /** Saved home-delivery address. */ deliveryAddress?: string }

export interface Profile {
  id: UUID;
  username: string;
  firstName: string;
  country: CountryCode;
  /** f / m, for « vendeuse » or « vendeur » in texts; null = not given. */
  sex: Sex | null;
  city: string;
  district: string;
  avatarUrl: string | null;
  verified: boolean;
  rating: number;                 // 0…5
  reviewCount: number;
  salesCount: number;
  responseTimeMinutes: number | null;
  memberSince: ISODate;
}

export interface Preferences {
  categories: Gender[];
  sizes: Partial<Record<SizeType, string>>;   // { haut: 'M', pantalon: '38', chaussures: '40' }
  onboardingCompleted: boolean;
}

/** Server-side commercial settings (table app_settings), editable without redeploying. */
export interface AppConfig {
  commissionRate: number;         // 0.10 = 10 %
  minPhotos: number;              // 1
  maxPhotos: number;              // 8
  escrowHours: number;            // 72
  reservationHours: number;       // 2
  deliveryFees: Record<DeliveryMethod, FCFA>;   // main_propre 0, relais 1000, yango 2500
  /** Frais de protection paid by the buyer: max(price × rate, min), on top of the price. */
  buyerFeeRate: number;           // 0.03 = 3 %
  buyerFeeMin: FCFA;              // 150
  referral: ReferralConfig;
  /** Choose the network (Wave, Orange Money…) in ReFripe before paying: on when Jèko collects. */
  paymentNetworkChoice: boolean;
}

/** Parrainage settings (app_settings), see docs/PARRAINAGE.md. */
export interface ReferralConfig {
  enabled: boolean;
  sellerSales: number;            // sales without commission won by a seller referrer
  perkDays: number;               // validity of a perk
  minOrder: FCFA;                 // referee's purchase that rewards the referrer
  monthlyCap: number;             // rewarded referees per referrer over 30 days
}

export type ReferralPerkKind = 'buyer_fee_waiver' | 'seller_commission_waiver';

/** My referral state (RPC my_referral). */
export interface ReferralInfo {
  code: string;
  enabled: boolean;
  /** Code of my referrer, if I entered one. */
  referredBy: string | null;
  canApplyCode: boolean;
  invited: number;
  qualified: number;
  rewardedLast30Days: number;
  monthlyCap: number;
  sellerSales: number;
  perkDays: number;
  minOrder: FCFA;
  perks: { kind: ReferralPerkKind; count: number; nextExpiry: ISODate }[];
}

export type ListingSort = 'recent' | 'price_asc' | 'price_desc' | 'popular';

export interface ListingFilters {
  query: string;
  gender: Gender | null;          // null = "Tout"
  itemTypes: ItemType[];
  sizes: string[];                // values compared with Listing.sizeValue
  districts: string[];
  priceMax: FCFA | null;          // null = no limit
  priceMin: FCFA | null;          // null = from 0 (budget ranges: « 2 000 à 5 000 F »)
  conditions: ItemCondition[];
  negotiableOnly: boolean;
  sort: ListingSort;
}

/** Counts per option, each computed with every OTHER active filter applied (so options never lead to zero silently). */
export interface FilterFacets {
  total: number;
  itemTypes: Partial<Record<ItemType, number>>;
  sizes: Record<string, number>;
  districts: Record<string, number>;
  conditions: Partial<Record<ItemCondition, number>>;
}

// Negotiation (max 3 buyer offers)
export type OfferParty = 'buyer' | 'seller';
export type OfferAction = 'offer' | 'counter' | 'accept' | 'refuse';
export type OfferStatus = 'pending' | 'accepted' | 'refused' | 'expired';
export interface OfferRound { by: OfferParty; amount: FCFA; action: OfferAction; at: ISODate }
export interface OfferThread {
  id: UUID;
  listingId: UUID;
  buyerId: UUID;
  sellerId: UUID;
  rounds: OfferRound[];
  status: OfferStatus;
  updatedAt: ISODate;
}

// Orders (escrow lifecycle)
export type OrderStatus =
  | 'PAYMENT_PENDING' | 'PAID' | 'AWAITING_SHIPMENT' | 'SHIPPED' | 'DELIVERED'
  | 'BUYER_VALIDATION' | 'COMPLETED' | 'CANCELLED' | 'DISPUTED' | 'RETURN_PENDING' | 'REFUNDED';
export type DisputeReason = 'not_received' | 'not_as_described' | 'damaged' | 'other';

export interface Order {
  id: UUID;
  listingId: UUID;
  listingTitle: string;
  listingPhoto: Photo | null;
  sellerId: UUID;
  buyerId: UUID;
  buyerName: string;
  itemPrice: FCFA;                // negotiated price if an offer was accepted
  deliveryFee: FCFA;
  delivery: DeliveryMethod;
  /** Home delivery (« yango »): where the courier goes. */
  deliveryAddress?: string | null;
  /** Home delivery « selon l'adresse »: paid to the courier on arrival, not in the total. */
  deliveryPayOnArrival?: boolean;
  payment: PaymentMethod;
  status: OrderStatus;
  history: { status: OrderStatus; at: ISODate }[];
  createdAt: ISODate;
  /** v4: frozen at creation from app_settings. */
  commissionRate: number;
  commissionAmount: FCFA;
  sellerNet: FCFA;
  /** Frais de protection paid by the buyer (included in the total). 0 when offered by a referral perk. */
  buyerFee: FCFA;
  buyerFeeWaived?: boolean;
  /** Seller's commission offered by a referral perk. */
  commissionWaived?: boolean;
  escrowReleaseAt: ISODate | null;
  paymentReference: string | null;
  dispute: { reason: DisputeReason; details: string; photos: Photo[]; openedAt: ISODate } | null;
}
export type OrderRole = 'buyer' | 'seller';

export interface PaymentSession {
  orderId: UUID;
  method: PaymentMethod;
  amount: FCFA;
  checkoutUrl: string | null;
  ussdCode: string | null;
  maskedPhone: string | null;
  sandbox: boolean;
}

// Messaging
export interface Conversation {
  id: UUID;
  listingId: UUID | null;
  otherUserId: UUID;
  lastMessage: string;
  lastMessageAt: ISODate;
  unreadCount: number;
}
export interface ChatMessage {
  id: UUID;
  conversationId: UUID;
  senderId: UUID;
  text: string;
  sentAt: ISODate;
  photo: Photo | null;
}

export type NotificationKind =
  | 'counter_offer' | 'price_drop' | 'new_in_size' | 'message' | 'streak' | 'order_update'
  | 'offer_received' | 'offer_accepted' | 'offer_refused' | 'new_sale' | 'referral' | 'moderation'
  /** Encouragements aux vendeurs (vues, favoris) ; annonce en vente depuis 2 semaines. */
  | 'seller_tip' | 'listing_stale';
export interface AppNotification {
  id: UUID;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: ISODate;
  read: boolean;
  listingId: UUID | null;
  orderId: UUID | null;
  conversationId: UUID | null;
}

export interface Review {
  id: UUID;
  orderId: UUID;
  reviewerId: UUID;
  revieweeId: UUID;
  rating: number;                 // 1…5
  comment: string;
  createdAt: ISODate;
}
export type ReportReason = 'counterfeit' | 'prohibited' | 'misleading' | 'offensive' | 'scam' | 'other';

// v4 seller statistics (per listing + summary), replacing the old aggregate/gamified dashboard.
export interface ListingStats {
  listingId: UUID;
  title: string;
  photo: Photo | null;
  price: FCFA;
  status: ListingStatus;
  daysOnline: number;
  views: number;
  favorites: number;
  conversations: number;
  offers: number;
  /** One rule-based tip, or null. e.g. "Beaucoup de vues, aucune offre : baisse de 10 % ou ajoute des photos." */
  tip: string | null;
}
export interface SellerSummary {
  activeListings: number;
  salesThisMonth: number;
  netRevenueThisMonth: FCFA;
  medianDaysToFirstSale: number | null;
  sellThroughRate: number | null;   // 0…1, sold / published over 30 days
}

// Sell flow
/** Quartiles des prix d'un type d'article (RPC listing_price_hints). */
export interface PriceHints { low: number; median: number; high: number }

/** Proposition faite à partir de la première photo d'une annonce (Edge Function suggest-listing). */
export interface ListingSuggestion {
  title: string;
  itemType: ItemType;
  gender?: Gender;
  color: string;
  brand: string;
  /** 0 à 1 : en dessous de 0,5, seul le titre est proposé. */
  confidence: number;
}
export interface LocalPhoto { uri: string; width: number; height: number; base64?: string | null }
export interface ListingDraft {
  photos: LocalPhoto[];
  itemType: ItemType | null;
  gender: Gender | null;
  sizeType: SizeType | null;
  sizeValue: string | null;
  condition: ItemCondition | null;
  defectLevel: DefectLevel;
  defectComment: string;
  brand: string;
  color: string;
  title: string;
  description: string;
  price: FCFA | null;
  negotiable: boolean;
  minOffer: FCFA | null;
  deliveryMethods: DeliveryMethod[];
  homeDelivery: HomeDelivery;
  homeDeliveryFee: FCFA | null;
}

export interface SignupInput {
  firstName: string;
  username: string;
  country: CountryCode;
  city: string;
  district: string;
  isAdultConfirmed: boolean;
  sex?: Sex | null;
}
