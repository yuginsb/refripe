// Data access CONTRACT. Two implementations, same behaviour:
//   • src/api/supabase/* — the real backend (Supabase, see supabase/migrations)
//   • src/api/demo/*     — in-memory data (EXPO_PUBLIC_DEMO=1, unit tests, screenshots)
// Screens never import supabase directly: they call `repo` from src/api/index.ts.
// Each domain lives in its own file in both folders (catalog, offers, orders, messages, account, selling).

import type { RefKind } from '@/lib/ref';
import type {
  AppConfig, AppNotification, CountryCode, ProfileDetails, ThemeVotes, ChatMessage, Conversation, DeliveryMethod, DisputeReason, FCFA,
  FilterFacets, ItemType, Listing, ListingDraft, ListingFilters, ListingSuggestion, PriceHints, ListingStats, OfferThread, Order, OrderRole,
  OrderStatus, PaymentMethod, PaymentSession, Preferences, Profile, ReferralInfo, ReportReason, Review,
  SellerSummary, SignupInput, UUID,
} from './types';

export class RepoError extends Error {
  constructor(message: string, readonly code: string = 'error') {
    super(message);
  }
}

export interface AccountRepo {
  /** Current user id, or null when signed out. */
  currentUserId(): Promise<UUID | null>;
  /** My profile, or null if the account exists but the profile isn't completed yet (new user). */
  myProfile(): Promise<Profile | null>;
  completeSignup(input: SignupInput): Promise<Profile>;
  updateProfile(patch: Partial<Pick<Profile, 'username' | 'firstName' | 'country' | 'sex' | 'city' | 'district'>>): Promise<Profile>;
  loadPreferences(): Promise<Preferences>;
  savePreferences(prefs: Preferences): Promise<void>;
  /** Up to 4 free handles built from first and last name ("awa.kone", "awakone"…). */
  suggestUsernames(firstName: string, lastName: string, country: CountryCode): Promise<string[]>;
  usernameAvailable(username: string): Promise<boolean>;
  /** Profile photo (Réglages › Modifier le profil): uploads the local image and returns the updated profile. */
  setAvatar(localUri: string): Promise<Profile>;
  removeAvatar(): Promise<Profile>;
  /** Last name and birth date (private to me). */
  details(): Promise<ProfileDetails>;
  saveDetails(d: ProfileDetails): Promise<void>;
  /** Home-delivery address kept for the next purchases (Réglages and payment). */
  saveDeliveryAddress(address: string): Promise<void>;
  /** Test phase (web): my colour theme vote and everyone's totals. */
  themeVotes(): Promise<ThemeVotes>;
  voteTheme(theme: string, comment: string): Promise<ThemeVotes>;
  /** Phone used for Wave / Orange Money, asked at first payment. */
  setPaymentPhone(phone: string): Promise<void>;
  hasPaymentPhone(): Promise<boolean>;
  /** Parrainage: my code, counters and perks (creates the code on first call). */
  myReferral(): Promise<ReferralInfo>;
  /** Referee enters a referrer's code, before the first purchase. Needs a payment phone. */
  applyReferralCode(code: string): Promise<ReferralInfo>;
  /** Frais de protection I would pay for this price from this seller (0 when a referral perk applies). */
  quoteBuyerFee(sellerId: UUID, itemPrice: FCFA): Promise<{ buyerFee: FCFA; waived: boolean }>;
  blockedUserIds(): Promise<UUID[]>;
  block(userId: UUID): Promise<void>;
  unblock(userId: UUID): Promise<void>;
  report(target: { listingId?: UUID; userId?: UUID }, reason: ReportReason, details: string): Promise<void>;
  deleteAccount(): Promise<void>;
  /** Assistant : question hors de la base locale (Edge Function `assistant`, membres connectés). */
  askAssistant(question: string, history: { role: 'user' | 'assistant'; text: string }[]): Promise<{ answer: string; left: number }>;
}

export interface CatalogRepo {
  config(): Promise<AppConfig>;
  /** UUID d'un identifiant court d'adresse (src/lib/ref.ts). not_found s'il n'existe pas ou n'est pas visible. */
  resolveRef(kind: RefKind, ref: string): Promise<UUID>;
  feed(filters: ListingFilters, page?: { limit: number; offset: number }): Promise<Listing[]>;
  facets(filters: ListingFilters): Promise<FilterFacets>;
  listing(id: UUID): Promise<Listing>;
  listingsBySeller(sellerId: UUID): Promise<Listing[]>;
  profile(id: UUID): Promise<Profile>;
  profiles(ids: UUID[]): Promise<Record<UUID, Profile>>;
  recordView(listingId: UUID): Promise<void>;
  favoriteIds(): Promise<UUID[]>;
  setFavorite(listingId: UUID, on: boolean): Promise<void>;
  favorites(): Promise<Listing[]>;
  reviews(userId: UUID): Promise<Review[]>;
}

export interface OffersRepo {
  /** My thread as buyer on this listing, if any. */
  offerThread(listingId: UUID): Promise<OfferThread | null>;
  offerThreads(role: OrderRole): Promise<OfferThread[]>;
  makeOffer(listingId: UUID, amount: FCFA): Promise<OfferThread>;
  /** Seller answers (accept / refuse / counter); buyer accepts a counter with action 'accept'. */
  respondToOffer(threadId: UUID, action: 'accept' | 'refuse' | 'counter', amount?: FCFA): Promise<OfferThread>;
}

export interface OrdersRepo {
  /** `address`: required for home delivery (« yango »). */
  createOrder(listingId: UUID, delivery: DeliveryMethod, payment: PaymentMethod, address?: string): Promise<Order>;
  /** Starts (or resumes) payment of a PAYMENT_PENDING order; then poll order(id) until it leaves PAYMENT_PENDING. */
  startPayment(orderId: UUID): Promise<PaymentSession>;
  orders(role: OrderRole): Promise<Order[]>;
  order(id: UUID): Promise<Order>;
  /** Commandes de cette annonce entre moi et l'autre membre (moi acheteur ou vendeur), plus anciennes d'abord. */
  conversationOrders(listingId: UUID, otherUserId: UUID): Promise<Order[]>;
  /** Cancelling (PAYMENT_PENDING, PAID, AWAITING_SHIPMENT → CANCELLED). */
  advanceOrder(id: UUID, to: OrderStatus): Promise<Order>;
  /** Vendeur : article plus disponible après paiement. Commande annulée, acheteur remboursé, annonce retirée. */
  cancelUnavailable(id: UUID): Promise<Order>;
  /** Buyer: « J'ai reçu l'article » → COMPLETED (the seller is paid). */
  confirmReceived(orderId: UUID): Promise<Order>;
  /** Seller: « Article remis » → BUYER_VALIDATION; the buyer has escrowHours to confirm or report a problem. */
  markHandedOver(orderId: UUID): Promise<Order>;
  /** Buyer, within the escrow window: freezes the payout. Photos are local URIs, uploaded by the repo. */
  openDispute(orderId: UUID, reason: DisputeReason, details: string, photoUris: string[]): Promise<Order>;
  submitReview(orderId: UUID, rating: number, comment: string): Promise<Review>;
}

export interface MessagesRepo {
  conversations(): Promise<Conversation[]>;
  messages(conversationId: UUID): Promise<ChatMessage[]>;
  /** Efface la discussion de mon côté (l'autre membre la garde) ; elle revient au prochain message. */
  clearConversation(conversationId: UUID): Promise<void>;
  send(conversationId: UUID, text: string): Promise<ChatMessage>;
  sendPhoto(conversationId: UUID, photoUri: string): Promise<ChatMessage>;
  /** Get or create the conversation with a member, optionally about a listing. */
  conversationWith(userId: UUID, listingId: UUID | null): Promise<Conversation>;
  markRead(conversationId: UUID): Promise<void>;
  /** When the other member last read this conversation (null: never). My messages sent before are « lus ». */
  peerReadAt(conversationId: UUID): Promise<string | null>;
  /** Called on every new message in this conversation (realtime on Supabase, timer in demo). Returns unsubscribe. */
  subscribe(conversationId: UUID, onMessage: (m: ChatMessage) => void): () => void;
  notifications(): Promise<AppNotification[]>;
  markNotificationsRead(): Promise<void>;
  deleteNotification(id: UUID): Promise<void>;
  clearNotifications(): Promise<void>;
  /** Push notifications (phone app): remember this device's Expo token for the member, or forget it. */
  registerPushToken(token: string, platform: 'ios' | 'android'): Promise<void>;
  unregisterPushToken(token: string): Promise<void>;
}

export interface SellingRepo {
  /** Uploads the photos then creates the listing (status active). Enforces config.minPhotos. */
  publish(draft: ListingDraft): Promise<Listing>;
  /** Titre, type, couleur… proposés à partir de la première photo (data URL JPEG réduite). null en cas d'échec. */
  suggestListing(imageDataUrl: string): Promise<ListingSuggestion | null>;
  /** Quartiles des prix des annonces du même type (agrégats seulement) ; null s'il y en a trop peu ou en cas d'échec. */
  priceHints(itemType: ItemType): Promise<PriceHints | null>;
  updatePrice(listingId: UUID, price: FCFA): Promise<Listing>;
  removeListing(listingId: UUID): Promise<void>;
  /** Supprime l'annonce (vendue comprise), sauf pendant une commande en cours. */
  deleteListing(listingId: UUID): Promise<void>;
  myListings(): Promise<Listing[]>;
  listingStats(): Promise<ListingStats[]>;
  sellerSummary(): Promise<SellerSummary>;
}

export type Repository = AccountRepo & CatalogRepo & OffersRepo & OrdersRepo & MessagesRepo & SellingRepo;
