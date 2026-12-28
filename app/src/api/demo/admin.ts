// Back-office in demo mode: the signed-in demo user (Awa) is an admin. In-memory, same rules as the
// server for what the screens rely on (motif obligatoire, bannissement réservé aux admins…).
import { RepoError } from '../repository';
import type { AdminRepo, LogEntry, PendingListing, Sanction, SanctionKind, Settlement, StaffRole } from '../adminTypes';
import type { ReportReason, UUID } from '../types';
import { ids, uuid, type DemoDB } from './store';

interface DemoAdminState {
  sanctions: (Sanction & { userId: UUID })[];
  log: LogEntry[];
  settings: Record<string, { value: unknown; description: string; updatedAt: string }>;
}

const states = new WeakMap<DemoDB, DemoAdminState>();

function state(db: DemoDB): DemoAdminState {
  let st = states.get(db);
  if (!st) {
    const at = db.now().toISOString();
    st = {
      sanctions: [],
      log: [],
      settings: {
        commission_rate: { value: db.config.commissionRate, description: 'Commission vendeuse', updatedAt: at },
        buyer_fee_rate: { value: db.config.buyerFeeRate, description: 'Frais de protection', updatedAt: at },
        buyer_fee_min: { value: db.config.buyerFeeMin, description: 'Frais de protection minimum', updatedAt: at },
        referral_enabled: { value: db.config.referral.enabled ? 1 : 0, description: 'Parrainage ouvert (1) ou fermé (0)', updatedAt: at },
        referral_seller_sales: { value: db.config.referral.sellerSales, description: 'Ventes sans commission par filleul', updatedAt: at },
        referral_perk_days: { value: db.config.referral.perkDays, description: 'Durée d’un avantage (jours)', updatedAt: at },
        referral_min_order: { value: db.config.referral.minOrder, description: 'Premier achat minimum', updatedAt: at },
        referral_max_rewards_per_month: { value: db.config.referral.monthlyCap, description: 'Filleuls récompensés sur 30 jours', updatedAt: at },
        mod_review_first_listings: { value: 3, description: 'Premières annonces vérifiées avant publication', updatedAt: at },
        mod_report_hide_threshold: { value: 3, description: 'Signalements qui masquent une annonce', updatedAt: at },
        mod_banned_words: { value: ['arme', 'drogue', 'contrefacon'], description: 'Mots qui mettent une annonce en vérification', updatedAt: at },
      },
    };
    states.set(db, st);
  }
  return st;
}

const ROLES: Record<UUID, StaffRole> = { [ids.awa]: 'admin' };

/** Démo : versements dus, déduits des commandes terminées (vendeur) ou remboursées (acheteuse). */
const doneSettlements = new Map<string, { at: string; reference: string }>();

export function demoAdmin(db: DemoDB): AdminRepo {
  const demoSettlements = (done: boolean): Settlement[] => db.orders
    .filter((o) => o.status === 'COMPLETED' || o.status === 'REFUNDED')
    .map((o): Settlement => {
      const payout = o.status === 'COMPLETED';
      const id = `${payout ? 'p' : 'r'}-${o.id}`;
      const d = doneSettlements.get(id);
      const userId = payout ? o.sellerId : o.buyerId;
      return {
        id, kind: payout ? 'payout' : 'refund', orderId: o.id,
        amount: payout ? Math.round(o.itemPrice * 0.95) + o.deliveryFee : o.itemPrice + o.deliveryFee,
        userId, username: db.profiles[userId]?.username ?? '', phone: '+2250700000000',
        listingTitle: o.listingTitle, listingPhoto: o.listingPhoto ?? null, createdAt: o.createdAt,
        doneAt: d?.at ?? null, reference: d?.reference ?? '', provider: 'jeko',
      };
    })
    .filter((x) => (x.doneAt !== null) === done);

  const me = () => {
    if (!db.me) throw new RepoError('Connectez-vous pour continuer.', 'auth');
    return db.me;
  };
  const role = () => (db.me ? ROLES[db.me] ?? null : null);
  const require = (allowed: StaffRole[]) => {
    const r = role();
    if (!r || !allowed.includes(r)) throw new RepoError('Action réservée à l’équipe ReFripe.', 'forbidden');
    return me();
  };
  const reason = (text: string, what = 'le motif') => {
    if (text.trim().length < 5) throw new RepoError(`Indique ${what}.`, 'invalid_reason');
    return text.trim();
  };
  const log = (action: string, targetType: string, targetId: string, why = '') => {
    const st = state(db);
    st.log.unshift({
      id: st.log.length + 1, actorUsername: db.profiles[me()]?.username ?? null, action, targetType, targetId,
      reason: why, details: {}, createdAt: db.now().toISOString(),
    });
  };
  const lift = (x: Sanction & { userId: UUID }) => {
    x.liftedAt = db.now().toISOString(); x.canAppeal = false;
    if (x.kind === 'ban') {
      for (const l of db.listings) {
        if (l.sellerId === x.userId && l.moderation?.state === 'owner_banned') { l.status = 'active'; l.moderation = null; }
      }
    }
  };
  const pending = () => db.listings.filter((l) => l.moderation?.state === 'pending');

  return {
    async myStaffRole() { return role(); },

    async stats() {
      require(['moderateur', 'support', 'admin']);
      const week = db.now().getTime() - 7 * 86400_000;
      const st = state(db);
      return {
        members: Object.keys(db.profiles).length,
        members7d: Object.values(db.profiles).filter((p) => new Date(p.memberSince).getTime() > week).length,
        listingsActive: db.listings.filter((l) => l.status === 'active').length,
        listings7d: db.listings.filter((l) => new Date(l.createdAt).getTime() > week).length,
        pendingListings: pending().length,
        openReports: db.reports.length,
        pendingAppeals: st.sanctions.filter((x) => x.appealStatus === 'pending').length,
        openDisputes: Object.keys(db.disputes).filter((id) => db.orders.find((o) => o.id === id)?.status === 'DISPUTED').length,
        settlementsDue: demoSettlements(false).length,
        suspendedMembers: new Set(st.sanctions.filter((x) => x.kind !== 'warning' && !x.liftedAt).map((x) => x.userId)).size,
        orders30d: db.orders.length,
        salesVolume30d: db.orders.reduce((t, o) => t + o.itemPrice, 0),
        commission30d: 0,
      };
    },

    async pendingListings() {
      require(['moderateur', 'admin']);
      return pending().map((l): PendingListing => ({
        id: l.id, title: l.title, description: l.description, price: l.price, brand: l.brand, photos: l.photos,
        createdAt: l.createdAt, reason: l.moderation?.reason ?? '', sellerId: l.sellerId,
        sellerUsername: db.profiles[l.sellerId]?.username ?? '',
        sellerListings: db.listings.filter((x) => x.sellerId === l.sellerId).length,
        reports: db.reports.filter((r) => r.listingId === l.id).map((r, i) => ({
          id: `${l.id}-${i}`, reason: r.reason as ReportReason, details: r.details, createdAt: l.createdAt,
        })),
      }));
    },

    async openReports() {
      require(['moderateur', 'admin']);
      return db.reports.map((r, i) => {
        const l = r.listingId ? db.listings.find((x) => x.id === r.listingId) : undefined;
        const userId = r.userId ?? l?.sellerId ?? null;
        return {
          id: String(i), reason: r.reason as ReportReason, details: r.details, createdAt: db.now().toISOString(),
          reporterUsername: db.profiles[r.reporter]?.username ?? '', listingId: l?.id ?? null,
          listingTitle: l?.title ?? null, listingActive: l?.status === 'active', listingPhoto: l?.photos[0] ?? null,
          userId, userUsername: userId ? db.profiles[userId]?.username ?? null : null,
          sameTargetReports: db.reports.filter((x) => (r.listingId && x.listingId === r.listingId) || (r.userId && x.userId === r.userId)).length,
        };
      });
    },

    async reviewListing(listingId, approve, why) {
      require(['moderateur', 'admin']);
      const l = db.listings.find((x) => x.id === listingId);
      if (!l) throw new RepoError('Annonce introuvable.', 'not_found');
      if (approve) {
        if (l.moderation?.state !== 'pending') throw new RepoError('Cette annonce n’est pas en vérification.', 'invalid_state');
        l.status = 'active'; l.moderation = null;
        db.reports = db.reports.filter((r) => r.listingId !== listingId);
        log('listing_approved', 'listing', listingId, why);
      } else {
        const text = reason(why, 'le motif du retrait');
        l.status = 'removed'; l.moderation = { state: 'hidden', reason: text };
        db.reports = db.reports.filter((r) => r.listingId !== listingId);
        log('listing_hidden', 'listing', listingId, text);
      }
    },

    async closeReport(reportId, actionTaken, note) {
      require(['moderateur', 'admin']);
      db.reports.splice(Number(reportId), 1);
      log(actionTaken ? 'report_reviewed' : 'report_dismissed', 'report', reportId, note);
    },

    async findMembers(query) {
      const r = require(['moderateur', 'support', 'admin']);
      const q = query.trim().toLowerCase();
      const st = state(db);
      return Object.values(db.profiles)
        .filter((p) => !q || p.username.toLowerCase().includes(q) || p.firstName.toLowerCase().includes(q))
        .map((p) => {
          const active = st.sanctions.filter((x) => x.userId === p.id && !x.liftedAt);
          const susp = active.filter((x) => x.kind === 'suspension').map((x) => x.endsAt ?? '').sort().pop() ?? null;
          return {
            id: p.id, username: p.username, firstName: p.firstName, city: p.city, district: p.district,
            createdAt: p.memberSince, salesCount: p.salesCount, rating: p.rating,
            suspendedUntil: susp, bannedAt: active.find((x) => x.kind === 'ban')?.createdAt ?? null,
            staffRole: ROLES[p.id] ?? null, phone: ROLES[r] === 'moderateur' ? null : db.paymentPhones[p.id] ?? null,
            reportsReceived: db.reports.filter((x) => x.userId === p.id || db.listings.find((l) => l.id === x.listingId)?.sellerId === p.id).length,
            sanctions: st.sanctions.filter((x) => x.userId === p.id).length,
          };
        });
    },

    async memberSanctions(userId) {
      require(['moderateur', 'support', 'admin']);
      return state(db).sanctions.filter((x) => x.userId === userId);
    },

    async sanction(userId, kind: SanctionKind, why, days) {
      const actor = require(['moderateur', 'admin']);
      if (ROLES[userId]) throw new RepoError('Impossible de sanctionner un membre de l’équipe.', 'forbidden');
      if (kind === 'ban' && role() !== 'admin') throw new RepoError('Seul un admin peut fermer un compte.', 'forbidden');
      const text = reason(why);
      if (kind === 'suspension' && (!days || days < 1)) throw new RepoError('Durée de suspension invalide.', 'invalid_days');
      const at = db.now();
      state(db).sanctions.unshift({
        id: uuid(), userId, kind, reason: text, createdAt: at.toISOString(), liftedAt: null,
        endsAt: kind === 'suspension' ? new Date(at.getTime() + (days ?? 0) * 86400_000).toISOString() : null,
        appealText: null, appealStatus: 'none', createdByUsername: db.profiles[actor]?.username ?? null, canAppeal: true,
      });
      if (kind === 'ban') {
        for (const l of db.listings) {
          if (l.sellerId === userId && l.status === 'active') { l.status = 'removed'; l.moderation = { state: 'owner_banned', reason: 'Compte fermé' }; }
        }
      }
      log(`sanction_${kind}`, 'user', userId, text);
    },

    async liftSanction(sanctionId, note) {
      require(['moderateur', 'admin']);
      const x = state(db).sanctions.find((y) => y.id === sanctionId);
      if (!x || x.liftedAt) throw new RepoError('Sanction déjà levée.', 'invalid_state');
      if (x.kind === 'ban' && role() !== 'admin') throw new RepoError('Seul un admin peut rouvrir un compte.', 'forbidden');
      lift(x);
      log('sanction_lifted', 'sanction', sanctionId, note);
    },

    async pendingAppeals() {
      require(['admin']);
      return state(db).sanctions.filter((x) => x.appealStatus === 'pending').map((x) => ({
        id: x.id, userId: x.userId, username: db.profiles[x.userId]?.username ?? '', kind: x.kind, reason: x.reason,
        endsAt: x.endsAt, createdAt: x.createdAt, createdByUsername: x.createdByUsername,
        appealText: x.appealText ?? '', appealAt: x.createdAt,
      }));
    },

    async decideAppeal(sanctionId, accept, note) {
      require(['admin']);
      const x = state(db).sanctions.find((y) => y.id === sanctionId);
      if (!x || x.appealStatus !== 'pending') throw new RepoError('Aucune contestation en attente.', 'invalid_state');
      x.appealStatus = accept ? 'accepted' : 'rejected';
      if (accept && !x.liftedAt) lift(x);
      log(accept ? 'appeal_accepted' : 'appeal_rejected', 'sanction', sanctionId, note);
    },

    async openDisputes() {
      require(['support', 'admin']);
      return db.orders.filter((o) => o.status === 'DISPUTED' && db.disputes[o.id]).map((o) => {
        const d = db.disputes[o.id];
        return {
          orderId: o.id, listingTitle: o.listingTitle, listingPhoto: o.listingPhoto ?? null, itemPrice: o.itemPrice,
          deliveryFee: o.deliveryFee, buyerFee: 0, status: o.status, buyerId: o.buyerId,
          buyerUsername: db.profiles[o.buyerId]?.username ?? '', sellerId: o.sellerId,
          sellerUsername: db.profiles[o.sellerId]?.username ?? '', reason: d.reason, details: d.details,
          photos: d.photos.map((url) => ({ url })), openedAt: d.openedAt,
        };
      });
    },

    async settlements(done) {
      require(['support', 'admin']);
      return demoSettlements(done);
    },
    async settlementDone(id, reference) {
      require(['support', 'admin']);
      if (doneSettlements.has(id)) throw new RepoError('Déjà marqué comme fait.', 'invalid_state');
      doneSettlements.set(id, { at: new Date().toISOString(), reference });
    },

    async resolveDispute(orderId, outcome, note) {
      require(['support', 'admin']);
      const text = reason(note, 'la décision');
      const o = db.orders.find((x) => x.id === orderId);
      if (!o || o.status !== 'DISPUTED') throw new RepoError('Aucun litige ouvert pour cette commande.', 'invalid_state');
      o.status = outcome === 'buyer' ? 'REFUNDED' : 'COMPLETED';
      log('dispute_resolved', 'dispute', orderId, text);
    },

    async settings() {
      require(['admin']);
      return Object.entries(state(db).settings).map(([key, v]) => ({ key, ...v }));
    },

    async setSetting(key, value) {
      require(['admin']);
      const cur = state(db).settings[key];
      if (!cur) throw new RepoError('Réglage inconnu.', 'not_found');
      if (typeof cur.value !== typeof value || Array.isArray(cur.value) !== Array.isArray(value)) {
        throw new RepoError('La nouvelle valeur doit être du même type.', 'invalid_value');
      }
      cur.value = value; cur.updatedAt = db.now().toISOString();
      log('setting_changed', 'setting', key);
    },

    async log(limit = 100) {
      require(['moderateur', 'support', 'admin']);
      return state(db).log.slice(0, limit);
    },

    async staff() {
      require(['moderateur', 'support', 'admin']);
      return Object.entries(ROLES).map(([userId, r]) => ({
        userId, username: db.profiles[userId]?.username ?? '', role: r, createdAt: db.profiles[userId]?.memberSince ?? '',
      }));
    },

    async mySanctions() {
      const uid = me();
      return state(db).sanctions.filter((x) => x.userId === uid)
        .map((x) => ({ ...x, canAppeal: !x.liftedAt && x.appealStatus === 'none' }));
    },

    async appealSanction(sanctionId, text) {
      const uid = me();
      const x = state(db).sanctions.find((y) => y.id === sanctionId && y.userId === uid);
      if (!x) throw new RepoError('Sanction introuvable.', 'not_found');
      if (x.liftedAt || x.appealStatus !== 'none') throw new RepoError('Cette sanction ne peut plus être contestée.', 'invalid_state');
      if (text.trim().length < 10) throw new RepoError('Expliquez en quelques mots pourquoi vous contestez.', 'invalid_text');
      x.appealText = text.trim(); x.appealStatus = 'pending'; x.canAppeal = false;
    },
  };
}
