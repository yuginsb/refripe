// Back-office (équipe ReFripe) and member-side moderation. Kept out of `Repository`:
// only staff accounts use the admin_* calls, and the server checks the role on every call
// (supabase/migrations/20261212000006_admin_moderation.sql).
import type { DisputeReason, FCFA, ISODate, OrderStatus, Photo, ReportReason, UUID } from './types';

export type StaffRole = 'moderateur' | 'support' | 'admin';
export type SanctionKind = 'warning' | 'suspension' | 'ban';
export type AppealStatus = 'none' | 'pending' | 'accepted' | 'rejected';

export interface AdminStats {
  members: number;
  members7d: number;
  listingsActive: number;
  listings7d: number;
  pendingListings: number;
  openReports: number;
  pendingAppeals: number;
  openDisputes: number;
  /** Versements et remboursements à faire. */
  settlementsDue: number;
  suspendedMembers: number;
  orders30d: number;
  salesVolume30d: FCFA;
  commission30d: FCFA;
}

/** Argent à envoyer : au vendeur d'une vente terminée (payout) ou à l'acheteur remboursé (refund). */
export interface Settlement {
  id: UUID;
  kind: 'payout' | 'refund';
  orderId: UUID;
  amount: FCFA;
  userId: UUID;
  username: string;
  /** Numéro de paiement du membre (Wave / mobile money), vide s'il n'en a pas donné. */
  phone: string;
  listingTitle: string;
  listingPhoto: Photo | null;
  createdAt: ISODate;
  doneAt: ISODate | null;
  reference: string;
  /** Prestataire qui a reçu le paiement (jeko, saspay…) : l'argent part de ce solde. */
  provider: string;
}

export interface ListingReport { id: UUID; reason: ReportReason; details: string; createdAt: ISODate }

export interface PendingListing {
  id: UUID;
  title: string;
  description: string;
  price: FCFA;
  brand: string;
  photos: Photo[];
  createdAt: ISODate;
  reason: string;
  sellerId: UUID;
  sellerUsername: string;
  sellerListings: number;
  reports: ListingReport[];
}

export interface OpenReport {
  id: UUID;
  reason: ReportReason;
  details: string;
  createdAt: ISODate;
  reporterUsername: string;
  listingId: UUID | null;
  listingTitle: string | null;
  listingActive: boolean;
  listingPhoto: Photo | null;
  userId: UUID | null;
  userUsername: string | null;
  sameTargetReports: number;
}

export interface AdminMember {
  id: UUID;
  username: string;
  firstName: string;
  city: string;
  district: string;
  createdAt: ISODate;
  salesCount: number;
  rating: number;
  suspendedUntil: ISODate | null;
  bannedAt: ISODate | null;
  staffRole: StaffRole | null;
  /** Support and admins only. */
  phone: string | null;
  reportsReceived: number;
  sanctions: number;
}

export interface Sanction {
  id: UUID;
  kind: SanctionKind;
  reason: string;
  endsAt: ISODate | null;
  createdAt: ISODate;
  liftedAt: ISODate | null;
  appealText: string | null;
  appealStatus: AppealStatus;
  createdByUsername: string | null;
  /** Member side only: the appeal window is still open. */
  canAppeal: boolean;
}

export interface PendingAppeal {
  id: UUID;
  userId: UUID;
  username: string;
  kind: SanctionKind;
  reason: string;
  endsAt: ISODate | null;
  createdAt: ISODate;
  createdByUsername: string | null;
  appealText: string;
  appealAt: ISODate;
}

export interface OpenDispute {
  orderId: UUID;
  listingTitle: string;
  listingPhoto: Photo | null;
  itemPrice: FCFA;
  deliveryFee: FCFA;
  buyerFee: FCFA;
  status: OrderStatus;
  buyerId: UUID;
  buyerUsername: string;
  sellerId: UUID;
  sellerUsername: string;
  reason: DisputeReason;
  details: string;
  photos: Photo[];
  openedAt: ISODate;
}

export interface AdminSetting { key: string; value: unknown; description: string; updatedAt: ISODate }

export interface LogEntry {
  id: number;
  actorUsername: string | null;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  details: Record<string, unknown>;
  createdAt: ISODate;
}

export interface StaffMember { userId: UUID; username: string; role: StaffRole; createdAt: ISODate }

export interface AdminRepo {
  /** null when I'm not on the team. */
  myStaffRole(): Promise<StaffRole | null>;
  stats(): Promise<AdminStats>;
  pendingListings(): Promise<PendingListing[]>;
  openReports(): Promise<OpenReport[]>;
  /** approve: publish a listing « en vérification » ; otherwise remove it (reason sent to the seller). */
  reviewListing(listingId: UUID, approve: boolean, reason: string): Promise<void>;
  closeReport(reportId: UUID, actionTaken: boolean, note: string): Promise<void>;
  findMembers(query: string): Promise<AdminMember[]>;
  memberSanctions(userId: UUID): Promise<Sanction[]>;
  sanction(userId: UUID, kind: SanctionKind, reason: string, days?: number): Promise<void>;
  liftSanction(sanctionId: UUID, note: string): Promise<void>;
  pendingAppeals(): Promise<PendingAppeal[]>;
  decideAppeal(sanctionId: UUID, accept: boolean, note: string): Promise<void>;
  openDisputes(): Promise<OpenDispute[]>;
  resolveDispute(orderId: UUID, outcome: 'buyer' | 'seller', note: string): Promise<void>;
  settlements(done: boolean): Promise<Settlement[]>;
  /** L'argent a été envoyé (référence de l'opération, facultative) ; le membre est prévenu. */
  settlementDone(id: UUID, reference: string): Promise<void>;
  settings(): Promise<AdminSetting[]>;
  setSetting(key: string, value: unknown): Promise<void>;
  log(limit?: number): Promise<LogEntry[]>;
  staff(): Promise<StaffMember[]>;
  /** Member side: my warnings and sanctions, and contesting one. */
  mySanctions(): Promise<Sanction[]>;
  appealSanction(sanctionId: UUID, text: string): Promise<void>;
}
