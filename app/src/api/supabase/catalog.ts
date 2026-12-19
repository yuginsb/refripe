// OWNER: ACHAT (docs/APP-AGENTS.md). Implements CatalogRepo against Supabase (contract: docs/API-v4.md).
import { supabase } from '@/lib/supabase';

import { RepoError, type CatalogRepo } from '../repository';
import type { AppConfig, FilterFacets, Listing, ListingFilters, Review, UUID } from '../types';
import {
  LISTING_OWN_COLUMNS, LISTING_PUBLIC_COLUMNS, PROFILE_COLUMNS, mapListing, mapProfile, rpc, throwIf, uid,
} from './shared';

type Row = Record<string, unknown>;

const orNull = <T,>(list: T[]) => (list.length ? list : null);

/** Common parameters of search_listings / search_facets (names from docs/API-v4.md). */
function searchParams(f: ListingFilters): Row {
  return {
    p_query: f.query.trim() || null,
    p_gender: f.gender,
    p_item_types: orNull(f.itemTypes),
    p_sizes: orNull(f.sizes),
    p_districts: orNull(f.districts),
    p_price_max: f.priceMax,
    p_price_min: f.priceMin ?? null,
    p_conditions: orNull(f.conditions),
    p_negotiable_only: f.negotiableOnly || null,
  };
}

const counts = (v: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries((v as Record<string, unknown>) ?? {}).map(([k, n]) => [k, Number(n) || 0]));

function mapReview(r: Row): Review {
  return {
    id: r.id as string,
    orderId: r.order_id as string,
    reviewerId: r.reviewer_id as string,
    revieweeId: r.reviewee_id as string,
    rating: Number(r.rating),
    comment: (r.comment as string) ?? '',
    createdAt: r.created_at as string,
  };
}

async function currentUid(): Promise<string | null> {
  const { data } = await supabase().auth.getSession();
  return data.session?.user.id ?? null;
}

export function supabaseCatalog(): CatalogRepo {
  const sb = () => supabase();
  return {
    async resolveRef(kind, ref) {
      const table = { listing: 'listings', order: 'orders', conversation: 'conversations', profile: 'profiles' }[kind];
      const { data, error } = await sb().from(table).select('id').eq('ref', ref.toLowerCase()).limit(1);
      throwIf(error);
      const id = (data as Row[] | null)?.[0]?.id as string | undefined;
      if (!id) throw new RepoError('Cette page n’existe pas ou plus.', 'not_found');
      return id;
    },
    async config() {
      const c = await rpc<Row>('app_config');
      const fees = (c.delivery_fees as Row) ?? {};
      const ref = (c.referral as Row) ?? {};
      const cfg: AppConfig = {
        commissionRate: Number(c.commission_rate ?? 0.1),
        minPhotos: Number(c.min_photos ?? 2),
        maxPhotos: Number(c.max_photos ?? 8),
        escrowHours: Number(c.escrow_hours ?? 72),
        reservationHours: Number(c.reservation_hours ?? 2),
        deliveryFees: {
          main_propre: Number(fees.main_propre ?? 0),
          relais: Number(fees.relais ?? 1000),
          yango: Number(fees.yango ?? 2500),
        },
        buyerFeeRate: Number(c.buyer_fee_rate ?? 0),
        buyerFeeMin: Number(c.buyer_fee_min ?? 0),
        referral: {
          enabled: !!ref.enabled,
          sellerSales: Number(ref.seller_sales ?? 0),
          perkDays: Number(ref.perk_days ?? 0),
          minOrder: Number(ref.min_order ?? 0),
          monthlyCap: Number(ref.monthly_cap ?? 0),
        },
        paymentNetworkChoice: c.payment_network_choice === true,
      };
      return cfg;
    },

    async feed(filters, page = { limit: 40, offset: 0 }) {
      const rows = await rpc<Row[]>('search_listings', {
        ...searchParams(filters), p_sort: filters.sort, p_limit: page.limit, p_offset: page.offset,
      });
      return (rows ?? []).map(mapListing);
    },

    async facets(filters) {
      const j = await rpc<Row>('search_facets', searchParams(filters));
      const out: FilterFacets = {
        total: Number(j?.total ?? 0),
        itemTypes: counts(j?.item_types),
        sizes: counts(j?.sizes),
        districts: counts(j?.districts),
        conditions: counts(j?.conditions),
      };
      return out;
    },

    async listing(id) {
      const me = await currentUid();
      const { data, error } = await sb().from('listings_public').select(LISTING_PUBLIC_COLUMNS).eq('id', id).limit(1);
      throwIf(error);
      const pub = (data as Row[] | null)?.[0];
      if (pub && pub.seller_id !== me) return mapListing(pub);
      if (me) {
        // My own listing: the table row carries min_offer (RLS: seller only).
        const own = await sb().from('listings').select(LISTING_OWN_COLUMNS).eq('id', id).eq('seller_id', me).limit(1);
        throwIf(own.error);
        const row = (own.data as Row[] | null)?.[0];
        if (row) return mapListing(row);
      }
      if (pub) return mapListing(pub);
      throw new RepoError('Cette annonce n’est plus disponible.', 'not_found');
    },

    async listingsBySeller(sellerId) {
      const me = await currentUid();
      const query = sellerId === me
        ? sb().from('listings').select(LISTING_OWN_COLUMNS).eq('seller_id', sellerId).neq('status', 'removed')
        : sb().from('listings_public').select(LISTING_PUBLIC_COLUMNS).eq('seller_id', sellerId);
      const { data, error } = await query.order('created_at', { ascending: false });
      throwIf(error);
      return ((data as Row[] | null) ?? []).map(mapListing);
    },

    async profile(id) {
      const { data, error } = await sb().from('profiles').select(PROFILE_COLUMNS).eq('id', id).limit(1);
      throwIf(error);
      const row = (data as Row[] | null)?.[0];
      if (!row) throw new RepoError('Ce membre n’existe plus.', 'not_found');
      return mapProfile(row);
    },

    async profiles(ids) {
      const unique = [...new Set(ids)].filter(Boolean);
      if (!unique.length) return {};
      const { data, error } = await sb().from('profiles').select(PROFILE_COLUMNS).in('id', unique);
      throwIf(error);
      return Object.fromEntries(((data as Row[] | null) ?? []).map((r) => [r.id as string, mapProfile(r)]));
    },

    async recordView(listingId) {
      // Best effort, like the Swift app: a failed view never blocks the page.
      // Signed out (shared link opened in a browser): nothing to record.
      if (!(await currentUid())) return;
      try { await rpc('record_view', { p_listing_id: listingId }); } catch { /* ignore */ }
    },

    async favoriteIds() {
      const me = await uid();
      const { data, error } = await sb().from('wishlist').select('listing_id').eq('user_id', me);
      throwIf(error);
      return ((data as Row[] | null) ?? []).map((r) => r.listing_id as string);
    },

    async setFavorite(listingId, on) {
      const me = await uid();
      if (on) {
        const { error } = await sb().from('wishlist')
          .upsert({ user_id: me, listing_id: listingId }, { onConflict: 'user_id,listing_id', ignoreDuplicates: true });
        throwIf(error);
      } else {
        const { error } = await sb().from('wishlist').delete().eq('user_id', me).eq('listing_id', listingId);
        throwIf(error);
      }
    },

    async favorites() {
      const me = await uid();
      const { data, error } = await sb().from('wishlist').select('listing_id,created_at')
        .eq('user_id', me).order('created_at', { ascending: false });
      throwIf(error);
      const order = ((data as Row[] | null) ?? []).map((r) => r.listing_id as UUID);
      if (!order.length) return [];
      const res = await sb().from('listings_public').select(LISTING_PUBLIC_COLUMNS).in('id', order).neq('status', 'removed');
      throwIf(res.error);
      const byId = new Map(((res.data as Row[] | null) ?? []).map((r) => [r.id as string, mapListing(r)]));
      return order.map((id) => byId.get(id)).filter((l): l is Listing => !!l);
    },

    async reviews(userId) {
      const { data, error } = await sb().from('reviews')
        .select('id,order_id,reviewer_id,reviewee_id,rating,comment,created_at')
        .eq('reviewee_id', userId).order('created_at', { ascending: false }).limit(100);
      throwIf(error);
      return ((data as Row[] | null) ?? []).map(mapReview);
    },
  };
}
