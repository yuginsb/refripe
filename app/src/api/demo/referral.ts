// Parrainage and frais de protection on the in-memory DemoDB. Same rules as the server
// (supabase/migrations/20261212000004_fees_and_referral.sql, docs/PARRAINAGE.md):
// a perk removes fees, never pays money; one perk per side per order; nothing between referrer and referee;
// perks come back when the order is cancelled; the referrer is rewarded when the referee's first purchase
// (≥ referral.minOrder, not from the referrer) is COMPLETED, within referral.monthlyCap over 30 days.
import { RepoError, type AccountRepo } from '../repository';
import type { FCFA, Order, ReferralInfo, ReferralPerkKind, UUID } from '../types';
import { buyerFee } from '@/lib/money';

import { notify } from './messages';
import { requireMe, uuid, type DemoDB } from './store';

interface Referral { id: UUID; referrer: UUID; referee: UUID; code: string; phone: string; status: 'pending' | 'qualified'; rewarded: boolean; qualifiedAt: string | null }
interface Perk { id: UUID; userId: UUID; kind: ReferralPerkKind; referralId: UUID; grantedAt: string; expiresAt: string; orderId: UUID | null }
interface ReferralState { codes: Record<UUID, string>; referrals: Referral[]; perks: Perk[] }

const states = new WeakMap<DemoDB, ReferralState>();
function st(db: DemoDB): ReferralState {
  let s = states.get(db);
  if (!s) { s = { codes: {}, referrals: [], perks: [] }; states.set(db, s); }
  return s;
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const DAY = 86400_000;
const digits = (phone: string | undefined) => (phone ?? '').replace(/\D/g, '').replace(/^00/, '');

function codeOf(db: DemoDB, user: UUID): string {
  const s = st(db);
  if (!s.codes[user]) {
    const taken = new Set(Object.values(s.codes));
    let c = '';
    do { c = Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join(''); } while (taken.has(c));
    s.codes[user] = c;
  }
  return s.codes[user];
}

const isPair = (db: DemoDB, a: UUID, b: UUID) =>
  st(db).referrals.some((r) => (r.referrer === a && r.referee === b) || (r.referrer === b && r.referee === a));

function availablePerk(db: DemoDB, user: UUID, kind: ReferralPerkKind): Perk | undefined {
  const now = db.now().getTime();
  return st(db).perks
    .filter((p) => p.userId === user && p.kind === kind && !p.orderId && new Date(p.expiresAt).getTime() > now)
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))[0];
}

/** Commission and frais de protection of a new order, perks taken (like private.orders_set_commission). */
export function priceOrder(db: DemoDB, orderId: UUID, buyer: UUID, seller: UUID, itemPrice: FCFA):
  Pick<Order, 'commissionRate' | 'buyerFee' | 'buyerFeeWaived' | 'commissionWaived'> {
  const cfg = db.config;
  const pair = isPair(db, buyer, seller);
  let commissionRate = cfg.commissionRate;
  let commissionWaived = false;
  const sellerPerk = pair ? undefined : availablePerk(db, seller, 'seller_commission_waiver');
  if (sellerPerk) { sellerPerk.orderId = orderId; commissionRate = 0; commissionWaived = true; }
  let fee = buyerFee(itemPrice, cfg.buyerFeeRate, cfg.buyerFeeMin);
  let buyerFeeWaived = false;
  const buyerPerk = pair || fee === 0 ? undefined : availablePerk(db, buyer, 'buyer_fee_waiver');
  if (buyerPerk) { buyerPerk.orderId = orderId; fee = 0; buyerFeeWaived = true; }
  return { commissionRate, buyerFee: fee, buyerFeeWaived, commissionWaived };
}

/** Order cancelled or refunded: its perks are available again. */
export function releasePerks(db: DemoDB, orderId: UUID): void {
  for (const p of st(db).perks) if (p.orderId === orderId) p.orderId = null;
}

/** Order completed: rewards the referrer of the buyer if this is the qualifying purchase. */
export function qualifyReferral(db: DemoDB, o: Order): void {
  const s = st(db);
  const r = s.referrals.find((x) => x.referee === o.buyerId && x.status === 'pending');
  const ref = db.config.referral;
  if (!r || o.sellerId === r.referrer || o.itemPrice < ref.minOrder) return;
  const now = db.now();
  r.status = 'qualified';
  r.qualifiedAt = now.toISOString();
  if (!ref.enabled) return;
  const buyerName = db.profiles[o.buyerId]?.firstName || db.profiles[o.buyerId]?.username || 'Votre filleul';
  const recent = s.referrals.filter((x) => x.referrer === r.referrer && x.rewarded && x.qualifiedAt
    && now.getTime() - new Date(x.qualifiedAt).getTime() < 30 * DAY).length;
  if (recent >= ref.monthlyCap) {
    notify(db, r.referrer, { kind: 'referral', title: 'Plafond de parrainage atteint', body: `${buyerName} a fait son premier achat. Vous avez déjà ${ref.monthlyCap} récompenses ce mois-ci : celle-ci n’est pas ajoutée.` });
    return;
  }
  const expiresAt = new Date(now.getTime() + ref.perkDays * DAY).toISOString();
  const seller = db.listings.some((l) => l.sellerId === r.referrer && l.status !== 'removed') || (db.profiles[r.referrer]?.salesCount ?? 0) > 0;
  const grant = (kind: ReferralPerkKind) => s.perks.push({ id: uuid(), userId: r.referrer, kind, referralId: r.id, grantedAt: now.toISOString(), expiresAt, orderId: null });
  if (seller) {
    for (let i = 0; i < ref.sellerSales; i++) grant('seller_commission_waiver');
    notify(db, r.referrer, { kind: 'referral', title: 'Parrainage récompensé', body: `${buyerName} a reçu son premier achat. Vos ${ref.sellerSales} prochaines ventes sont sans commission (valable ${ref.perkDays} jours).` });
  } else {
    grant('buyer_fee_waiver');
    notify(db, r.referrer, { kind: 'referral', title: 'Parrainage récompensé', body: `${buyerName} a reçu son premier achat. Votre prochain achat est sans frais de protection (valable ${ref.perkDays} jours).` });
  }
  r.rewarded = true;
}

function info(db: DemoDB, me: UUID): ReferralInfo {
  const s = st(db);
  const ref = db.config.referral;
  const now = db.now().getTime();
  const mine = s.referrals.filter((r) => r.referrer === me);
  const parent = s.referrals.find((r) => r.referee === me);
  const hasOrders = db.orders.some((o) => o.buyerId === me && o.status !== 'CANCELLED');
  const live = s.perks.filter((p) => p.userId === me && !p.orderId && new Date(p.expiresAt).getTime() > now);
  const perks = (['buyer_fee_waiver', 'seller_commission_waiver'] as ReferralPerkKind[])
    .map((kind) => {
      const list = live.filter((p) => p.kind === kind).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
      return { kind, count: list.length, nextExpiry: list[0]?.expiresAt ?? '' };
    })
    .filter((p) => p.count > 0);
  return {
    code: codeOf(db, me),
    enabled: ref.enabled,
    referredBy: parent ? (s.codes[parent.referrer] ?? parent.code) : null,
    canApplyCode: ref.enabled && !parent && !hasOrders,
    invited: mine.length,
    qualified: mine.filter((r) => r.status === 'qualified').length,
    rewardedLast30Days: mine.filter((r) => r.rewarded && r.qualifiedAt && now - new Date(r.qualifiedAt).getTime() < 30 * DAY).length,
    monthlyCap: ref.monthlyCap,
    sellerSales: ref.sellerSales,
    perkDays: ref.perkDays,
    minOrder: ref.minOrder,
    perks,
  };
}

export function demoReferral(db: DemoDB): Pick<AccountRepo, 'myReferral' | 'applyReferralCode' | 'quoteBuyerFee'> {
  return {
    async myReferral() {
      const me = requireMe(db);
      if (!db.profiles[me]) throw new RepoError('Complétez votre profil pour parrainer.', 'profile_required');
      return info(db, me);
    },
    async applyReferralCode(raw) {
      const me = requireMe(db);
      const s = st(db);
      const ref = db.config.referral;
      if (!ref.enabled) throw new RepoError('Le parrainage est fermé pour le moment.', 'referral_closed');
      const code = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const referrer = Object.entries(s.codes).find(([, c]) => c === code)?.[0];
      const blocked = !!referrer && db.blocks.some((b) => (b.blocker === me && b.blocked === referrer) || (b.blocker === referrer && b.blocked === me));
      if (!referrer || blocked) throw new RepoError('Code de parrainage inconnu.', 'referral_code_unknown');
      if (referrer === me) throw new RepoError('Vous ne pouvez pas utiliser votre propre code.', 'referral_self');
      if (s.referrals.some((r) => r.referee === me)) throw new RepoError('Vous avez déjà un parrain.', 'referral_already');
      if (db.orders.some((o) => o.buyerId === me && o.status !== 'CANCELLED')) throw new RepoError('Le code de parrainage s’ajoute avant votre premier achat.', 'referral_too_late');
      const phone = digits(db.paymentPhones[me]);
      if (!phone) throw new RepoError('Ajoutez votre numéro de paiement pour utiliser un code.', 'payment_phone_required');
      if (phone === digits(db.paymentPhones[referrer]) || s.referrals.some((r) => r.phone === phone)) {
        throw new RepoError('Ce numéro a déjà profité du parrainage.', 'referral_phone_used');
      }
      const now = db.now();
      const r: Referral = { id: uuid(), referrer, referee: me, code, phone, status: 'pending', rewarded: false, qualifiedAt: null };
      s.referrals.push(r);
      s.perks.push({ id: uuid(), userId: me, kind: 'buyer_fee_waiver', referralId: r.id, grantedAt: now.toISOString(), expiresAt: new Date(now.getTime() + ref.perkDays * DAY).toISOString(), orderId: null });
      const name = db.profiles[me]?.firstName || db.profiles[me]?.username || 'Quelqu’un';
      notify(db, referrer, { kind: 'referral', title: 'Nouveau filleul', body: `${name} a utilisé votre code. Vous serez récompensé quand son premier achat sera reçu.` });
      return info(db, me);
    },
    async quoteBuyerFee(sellerId, itemPrice) {
      const me = requireMe(db);
      if (!(itemPrice > 0)) throw new RepoError('Prix invalide.', 'invalid_price');
      const fee = buyerFee(itemPrice, db.config.buyerFeeRate, db.config.buyerFeeMin);
      if (fee > 0 && !isPair(db, me, sellerId) && availablePerk(db, me, 'buyer_fee_waiver')) return { buyerFee: 0, waived: true };
      return { buyerFee: fee, waived: false };
    },
  };
}
