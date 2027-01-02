// OWNER: COMPTE (docs/APP-AGENTS.md). Implements SellingRepo against Supabase (contract: docs/API-v4.md).
import * as Crypto from 'expo-crypto';

import { validateDraft } from '@/features/selling/rules';
import { parseSuggestion } from '@/features/selling/suggest';
import { supabase } from '@/lib/supabase';

import { RepoError, type SellingRepo } from '../repository';
import type { ListingStats, ListingStatus, SellerSummary } from '../types';
import { BUCKETS, LISTING_OWN_COLUMNS, mapListing, rpc, throwIf, toPhoto, uid, uploadImage } from './shared';

type Row = Record<string, unknown>;
/** Délai côté app (la fonction abandonne OpenAI après 8 s). */
const SUGGEST_TIMEOUT_MS = 12_000;
const num = (v: unknown): number | null => (v == null ? null : Number(v));

export function supabaseSelling(): SellingRepo {
  return {
    async publish(draft) {
      const me = await uid();
      // Photo limits come from app_settings (server-editable); the server trigger enforces them too.
      const cfg = await rpc<Row>('app_config').catch(() => null);
      const v = validateDraft(draft, {
        minPhotos: Number(cfg?.min_photos ?? 1), maxPhotos: Number(cfg?.max_photos ?? 8),
      });
      // Storage RLS: first folder = auth.uid() in lowercase (as Postgres prints UUIDs).
      const listingId = Crypto.randomUUID().toLowerCase();
      const folder = `${me.toLowerCase()}/${listingId}`;
      const uploaded: string[] = [];
      try {
        for (const [i, p] of draft.photos.entries()) {
          uploaded.push(await uploadImage(BUCKETS.listings, `${folder}/${i}.jpg`, p.uri));
        }
        // city / district / old_price / counters are set by the insert trigger from my profile
        // (they are not in the column-level insert grant).
        const { error } = await supabase().from('listings').insert({
          id: listingId,
          seller_id: me,
          title: v.title,
          description: v.description,
          price: v.price,
          item_type: v.itemType,
          size_type: v.sizeType,
          size_value: v.sizeValue,
          size_label: v.sizeLabel,
          gender: v.gender,
          condition: v.condition,
          defect_level: v.defectLevel,
          defect_comment: v.defectComment,
          brand: v.brand,
          color: v.color,
          tags: [v.brand, v.color].filter(Boolean),
          photos: uploaded,
          negotiable: v.negotiable,
          min_offer: v.negotiable ? v.minOffer : null,
          delivery_methods: v.deliveryMethods,
          home_delivery: v.homeDelivery,
          home_delivery_fee: v.homeDeliveryFee,
        });
        throwIf(error);
        // Read back after the insert: the moderation trigger may have put it « en vérification ».
        const { data, error: readError } = await supabase().from('listings')
          .select(LISTING_OWN_COLUMNS).eq('id', listingId).single();
        throwIf(readError);
        // Automatic photo check (nudity, violence) in the background: a flagged photo puts the listing
        // « en vérification ». Not awaited; a missed call is caught by the scheduled scan.
        void supabase().functions.invoke('scan-photos', { body: { listing_id: listingId } }).catch(() => {});
        return mapListing(data as Row);
      } catch (e) {
        if (uploaded.length) await supabase().storage.from(BUCKETS.listings).remove(uploaded).catch(() => {});
        throw e;
      }
    },

    async suggestListing(imageDataUrl) {
      // Proposition à partir de la première photo : tout échec (réseau, délai, quota) vaut « pas de proposition ».
      try {
        const call = supabase().functions.invoke('suggest-listing', { body: { image: imageDataUrl } });
        const timeout = new Promise<null>((r) => setTimeout(() => r(null), SUGGEST_TIMEOUT_MS));
        const res = await Promise.race([call, timeout]);
        if (!res || res.error) return null;
        return parseSuggestion((res.data as { suggestion?: unknown } | null)?.suggestion);
      } catch {
        return null;
      }
    },

    async priceHints(itemType) {
      try {
        const r = await rpc<{ n?: number; low?: number; median?: number; high?: number } | null>('listing_price_hints', { p_item_type: itemType });
        if (!r || r.low == null || r.median == null || r.high == null) return null;
        return { low: Number(r.low), median: Number(r.median), high: Number(r.high) };
      } catch {
        return null;
      }
    },

    async updatePrice(listingId, price) {
      if (!Number.isInteger(price) || price < 100) throw new RepoError('Prix minimum : 100 FCFA.', 'price');
      // old_price is maintained by private.listings_before_update() when the price drops (same as v3).
      const { data, error } = await supabase().from('listings')
        .update({ price }).eq('id', listingId).select(LISTING_OWN_COLUMNS);
      throwIf(error);
      const row = (data as Row[] | null)?.[0];
      if (!row) throw new RepoError('Seules vos annonces en vente peuvent changer de prix.', 'not_active');
      return mapListing(row);
    },

    async removeListing(listingId) {
      // status isn't writable by the app: the remove_listing RPC checks seller + active.
      const { error } = await supabase().rpc('remove_listing', { p_listing_id: listingId });
      throwIf(error);
    },

    async deleteListing(listingId) {
      const { error } = await supabase().rpc('delete_listing', { p_listing_id: listingId });
      throwIf(error);
    },

    async myListings() {
      const me = await uid();
      const { data, error } = await supabase().from('listings').select(LISTING_OWN_COLUMNS)
        .eq('seller_id', me).is('deleted_at', null).or('status.neq.removed,moderation_state.in.(pending,hidden,owner_banned)').order('created_at', { ascending: false });
      throwIf(error);
      return ((data as Row[] | null) ?? []).map(mapListing);
    },

    async listingStats() {
      const rows = await rpc<Row[]>('my_listing_stats');
      return (rows ?? []).map((r): ListingStats => ({
        listingId: r.listing_id as string,
        title: (r.title as string) ?? '',
        photo: toPhoto(r.photo),
        price: Number(r.price ?? 0),
        status: r.status as ListingStatus,
        daysOnline: Number(r.days_online ?? 0),
        views: Number(r.views ?? 0),
        favorites: Number(r.favorites ?? 0),
        conversations: Number(r.conversations ?? 0),
        offers: Number(r.offers ?? 0),
        tip: (r.tip as string) ?? null,
      }));
    },

    async sellerSummary(): Promise<SellerSummary> {
      const r = (await rpc<Row>('seller_summary')) ?? {};
      return {
        activeListings: Number(r.active_listings ?? 0),
        salesThisMonth: Number(r.sales_this_month ?? 0),
        netRevenueThisMonth: Number(r.net_revenue_this_month ?? 0),
        medianDaysToFirstSale: num(r.median_days_to_first_sale),
        sellThroughRate: num(r.sell_through_rate),
      };
    },
  };
}
