// Back-office against Supabase: RPC admin_* (role checked server-side), my_sanctions, appeal_sanction.
import { supabase } from '@/lib/supabase';

import type {
  AdminMember, AdminRepo, AdminSetting, AdminStats, LogEntry, OpenDispute, OpenReport, PendingAppeal,
  PendingListing, Sanction, Settlement, StaffMember, StaffRole,
} from '../adminTypes';
import type { Photo } from '../types';
import { BUCKETS, rpc, toPhoto } from './shared';

type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);
const s = (v: unknown) => (v == null ? '' : String(v));
const sOrNull = (v: unknown) => (v == null ? null : String(v));
const photos = (v: unknown) => ((v as string[] | null) ?? []).map((p) => toPhoto(p)).filter((p): p is Photo => !!p);

function mapSanction(r: Row): Sanction {
  return {
    id: s(r.id), kind: r.kind as Sanction['kind'], reason: s(r.reason), endsAt: sOrNull(r.ends_at),
    createdAt: s(r.created_at), liftedAt: sOrNull(r.lifted_at), appealText: sOrNull(r.appeal_text),
    appealStatus: (r.appeal_status as Sanction['appealStatus']) ?? 'none',
    createdByUsername: sOrNull(r.created_by_username), canAppeal: r.can_appeal === true,
  };
}

async function signedDisputePhotos(paths: string[]): Promise<Photo[]> {
  if (!paths.length) return [];
  const { data } = await supabase().storage.from(BUCKETS.disputes).createSignedUrls(paths, 3600);
  return (data ?? []).filter((x) => !!x.signedUrl).map((x) => ({ url: x.signedUrl as string }));
}

export function supabaseAdmin(): AdminRepo {
  return {
    async myStaffRole() {
      const { data: session } = await supabase().auth.getSession();
      if (!session.session) return null;
      return ((await rpc<string | null>('my_staff_role')) as StaffRole | null) ?? null;
    },

    async stats(): Promise<AdminStats> {
      const r = (await rpc<Row>('admin_stats')) ?? {};
      return {
        members: n(r.members), members7d: n(r.members_7d), listingsActive: n(r.listings_active),
        listings7d: n(r.listings_7d), pendingListings: n(r.pending_listings), openReports: n(r.open_reports),
        pendingAppeals: n(r.pending_appeals), openDisputes: n(r.open_disputes), settlementsDue: n(r.settlements_due),
        suspendedMembers: n(r.suspended_members), orders30d: n(r.orders_30d),
        salesVolume30d: n(r.sales_volume_30d), commission30d: n(r.commission_30d),
      };
    },

    async pendingListings() {
      const rows = (await rpc<Row[]>('admin_pending_listings')) ?? [];
      return rows.map((r): PendingListing => ({
        id: s(r.id), title: s(r.title), description: s(r.description), price: n(r.price), brand: s(r.brand),
        photos: photos(r.photos), createdAt: s(r.created_at), reason: s(r.reason),
        sellerId: s(r.seller_id), sellerUsername: s(r.seller_username), sellerListings: n(r.seller_listings),
        reports: ((r.reports as Row[]) ?? []).map((x) => ({
          id: s(x.id), reason: x.reason as PendingListing['reports'][number]['reason'],
          details: s(x.details), createdAt: s(x.created_at),
        })),
      }));
    },

    async openReports() {
      const rows = (await rpc<Row[]>('admin_open_reports')) ?? [];
      return rows.map((r): OpenReport => ({
        id: s(r.id), reason: r.reason as OpenReport['reason'], details: s(r.details), createdAt: s(r.created_at),
        reporterUsername: s(r.reporter_username), listingId: sOrNull(r.listing_id), listingTitle: sOrNull(r.listing_title),
        listingActive: r.listing_status === 'active', listingPhoto: photos(r.listing_photos)[0] ?? null,
        userId: sOrNull(r.user_id), userUsername: sOrNull(r.user_username), sameTargetReports: n(r.same_target_reports),
      }));
    },

    async reviewListing(listingId, approve, reason) {
      await rpc('admin_review_listing', { p_listing_id: listingId, p_approve: approve, p_reason: reason });
    },
    async closeReport(reportId, actionTaken, note) {
      await rpc('admin_close_report', { p_report_id: reportId, p_action_taken: actionTaken, p_note: note });
    },

    async findMembers(query) {
      const rows = (await rpc<Row[]>('admin_find_members', { p_query: query })) ?? [];
      return rows.map((r): AdminMember => ({
        id: s(r.id), username: s(r.username), firstName: s(r.first_name), city: s(r.city), district: s(r.district),
        createdAt: s(r.created_at), salesCount: n(r.sales_count), rating: n(r.rating),
        suspendedUntil: sOrNull(r.suspended_until), bannedAt: sOrNull(r.banned_at),
        staffRole: (r.staff_role as StaffRole | null) ?? null, phone: sOrNull(r.phone),
        reportsReceived: n(r.reports_received), sanctions: n(r.sanctions),
      }));
    },
    async memberSanctions(userId) {
      return ((await rpc<Row[]>('admin_member_sanctions', { p_user_id: userId })) ?? []).map(mapSanction);
    },
    async sanction(userId, kind, reason, days) {
      await rpc('admin_sanction', { p_user_id: userId, p_kind: kind, p_reason: reason, p_days: days ?? null });
    },
    async liftSanction(sanctionId, note) {
      await rpc('admin_lift_sanction', { p_sanction_id: sanctionId, p_note: note });
    },

    async pendingAppeals() {
      const rows = (await rpc<Row[]>('admin_pending_appeals')) ?? [];
      return rows.map((r): PendingAppeal => ({
        id: s(r.id), userId: s(r.user_id), username: s(r.username), kind: r.kind as PendingAppeal['kind'],
        reason: s(r.reason), endsAt: sOrNull(r.ends_at), createdAt: s(r.created_at),
        createdByUsername: sOrNull(r.created_by_username), appealText: s(r.appeal_text), appealAt: s(r.appeal_at),
      }));
    },
    async decideAppeal(sanctionId, accept, note) {
      await rpc('admin_decide_appeal', { p_sanction_id: sanctionId, p_accept: accept, p_note: note });
    },

    async openDisputes() {
      const rows = (await rpc<Row[]>('admin_open_disputes')) ?? [];
      return Promise.all(rows.map(async (r): Promise<OpenDispute> => ({
        orderId: s(r.order_id), listingTitle: s(r.listing_title), listingPhoto: toPhoto(r.listing_photo),
        itemPrice: n(r.item_price), deliveryFee: n(r.delivery_fee), buyerFee: n(r.buyer_fee),
        status: r.status as OpenDispute['status'], buyerId: s(r.buyer_id), buyerUsername: s(r.buyer_username),
        sellerId: s(r.seller_id), sellerUsername: s(r.seller_username), reason: r.reason as OpenDispute['reason'],
        details: s(r.details), openedAt: s(r.opened_at),
        photos: await signedDisputePhotos(((r.photos as string[]) ?? []).filter(Boolean)),
      })));
    },
    async resolveDispute(orderId, outcome, note) {
      await rpc('admin_resolve_dispute', { p_order_id: orderId, p_outcome: outcome, p_note: note });
    },

    async settlements(done) {
      const rows = (await rpc<Row[]>('admin_settlements', { p_done: done })) ?? [];
      return rows.map((r): Settlement => ({
        id: s(r.id), kind: r.kind === 'refund' ? 'refund' : 'payout', orderId: s(r.order_id), amount: n(r.amount),
        userId: s(r.user_id), username: s(r.username), phone: s(r.phone), listingTitle: s(r.listing_title),
        listingPhoto: toPhoto(r.listing_photo), createdAt: s(r.created_at), doneAt: (r.done_at as string | null) ?? null, provider: s(r.provider),
        reference: s(r.reference),
      }));
    },
    async settlementDone(id, reference) {
      await rpc('admin_settlement_done', { p_id: id, p_reference: reference });
    },

    async settings() {
      const rows = (await rpc<Row[]>('admin_settings')) ?? [];
      return rows.map((r): AdminSetting => ({
        key: s(r.key), value: r.value, description: s(r.description), updatedAt: s(r.updated_at),
      }));
    },
    async setSetting(key, value) {
      await rpc('admin_set_setting', { p_key: key, p_value: value });
    },

    async log(limit = 100) {
      const rows = (await rpc<Row[]>('admin_log', { p_limit: limit })) ?? [];
      return rows.map((r): LogEntry => ({
        id: n(r.id), actorUsername: sOrNull(r.actor_username), action: s(r.action), targetType: s(r.target_type),
        targetId: s(r.target_id), reason: s(r.reason), details: (r.details as Record<string, unknown>) ?? {},
        createdAt: s(r.created_at),
      }));
    },
    async staff() {
      const rows = (await rpc<Row[]>('admin_staff')) ?? [];
      return rows.map((r): StaffMember => ({
        userId: s(r.user_id), username: s(r.username), role: r.role as StaffRole, createdAt: s(r.created_at),
      }));
    },

    async mySanctions() {
      return ((await rpc<Row[]>('my_sanctions')) ?? []).map(mapSanction);
    },
    async appealSanction(sanctionId, text) {
      await rpc('appeal_sanction', { p_sanction_id: sanctionId, p_text: text });
    },
  };
}
