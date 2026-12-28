// Helpers shared by every src/api/supabase/* file: column lists, row → model mapping, RPC wrapper.
import type { PostgrestError } from '@supabase/supabase-js';

import { publicUrl, supabase } from '@/lib/supabase';
import { RepoError } from '../repository';
import type { Listing, ListingModeration, Photo, Profile } from '../types';

type Row = Record<string, unknown>;

export const PROFILE_COLUMNS = 'id,username,first_name,country,sex,city,district,avatar_url,verified,rating,sales_count,response_time_minutes,created_at,review_count';
/** Columns of the public catalogue view `listings_public` (v4 adds defect_level). */
export const LISTING_PUBLIC_COLUMNS = 'id,seller_id,title,description,price,old_price,item_type,size_type,size_value,size_label,gender,condition,defect_level,defect_comment,brand,color,city,district,photos,views_count,favorites_count,negotiable,delivery_methods,status,created_at,reserved_until,reserved_for,home_delivery,home_delivery_fee';
/** Same on the `listings` table, readable by the seller only. */
export const LISTING_OWN_COLUMNS = `${LISTING_PUBLIC_COLUMNS},min_offer,moderation_state,moderation_reason`;

export const BUCKETS = { listings: 'listing-photos', chat: 'chat-photos', disputes: 'dispute-photos', avatars: 'avatars' } as const;

/** Maps Postgres / PostgREST errors to short French messages; known server messages pass through. */
export function throwIf(error: PostgrestError | Error | null | undefined): void {
  if (!error) return;
  const msg = (error as PostgrestError).message ?? String(error);
  if (/JWT|not authenticated|auth/i.test(msg) && /expired|missing|invalid|not authenticated/i.test(msg)) {
    throw new RepoError('Connectez-vous pour continuer.', 'auth');
  }
  if (/Failed to fetch|Network request failed|network/i.test(msg)) {
    throw new RepoError('Connexion au serveur impossible. Vérifiez votre réseau.', 'network');
  }
  // Server-side checks raise "code: message" (e.g. "photos_count: 2 photos minimum"): show the message part.
  const m = /^([a-z_]+): (.+)$/.exec(msg);
  if (m) throw new RepoError(m[2], m[1]);
  throw new RepoError(msg, (error as PostgrestError).code ?? 'error');
}

export async function rpc<T = unknown>(fn: string, args?: Row): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args ?? {});
  throwIf(error);
  return data as T;
}

/** Signed-in user id or a RepoError. */
export async function uid(): Promise<string> {
  const { data } = await supabase().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new RepoError('Connectez-vous pour continuer.', 'auth');
  return id;
}

export function toPhoto(path: unknown, bucket: string = BUCKETS.listings): Photo | null {
  if (typeof path !== 'string' || !path) return null;
  return { url: publicUrl(bucket, path) };
}

export function mapProfile(r: Row): Profile {
  return {
    id: r.id as string,
    username: (r.username as string) ?? '',
    firstName: (r.first_name as string) ?? '',
    country: typeof r.country === 'string' && r.country ? r.country : 'CI',
    sex: r.sex === 'f' || r.sex === 'm' ? r.sex : null,
    city: (r.city as string) ?? '',
    district: (r.district as string) ?? '',
    avatarUrl: (r.avatar_url as string) ?? null,
    verified: !!r.verified,
    rating: Number(r.rating ?? 0),
    reviewCount: Number(r.review_count ?? 0),
    salesCount: Number(r.sales_count ?? 0),
    responseTimeMinutes: (r.response_time_minutes as number) ?? null,
    memberSince: (r.created_at as string) ?? new Date().toISOString(),
  };
}

const MODERATED = new Set(['pending', 'hidden', 'owner_banned']);

export function mapListing(r: Row): Listing {
  return {
    id: r.id as string,
    sellerId: r.seller_id as string,
    title: r.title as string,
    description: (r.description as string) ?? '',
    price: Number(r.price),
    oldPrice: (r.old_price as number) ?? null,
    itemType: (r.item_type as Listing['itemType']) ?? 'autre',
    sizeType: r.size_type as Listing['sizeType'],
    sizeValue: (r.size_value as string) ?? '',
    sizeLabel: r.size_label === 'Taille unique' ? '' : ((r.size_label as string) ?? ''),
    gender: r.gender as Listing['gender'],
    condition: r.condition as Listing['condition'],
    defectLevel: (r.defect_level as Listing['defectLevel']) ?? 'none',
    defectComment: (r.defect_comment as string) ?? null,
    brand: (r.brand as string) ?? '',
    color: (r.color as string) ?? '',
    city: (r.city as string) ?? '',
    district: (r.district as string) ?? '',
    photos: ((r.photos as string[]) ?? []).map((p) => toPhoto(p)).filter((p): p is Photo => !!p),
    views: Number(r.views_count ?? 0),
    favoritesCount: Number(r.favorites_count ?? 0),
    negotiable: !!r.negotiable,
    minOffer: (r.min_offer as number) ?? null,
    deliveryMethods: (r.delivery_methods as Listing['deliveryMethods']) ?? [],
    homeDelivery: (r.home_delivery as Listing['homeDelivery']) ?? 'fixe',
    homeDeliveryFee: (r.home_delivery_fee as number | null) ?? null,
    status: r.status as Listing['status'],
    createdAt: r.created_at as string,
    reservedUntil: (r.reserved_until as string) ?? null,
    reservedFor: (r.reserved_for as string) ?? null,
    moderation: MODERATED.has(r.moderation_state as string)
      ? { state: r.moderation_state as ListingModeration['state'], reason: (r.moderation_reason as string) ?? '' }
      : null,
  };
}

/** Uploads a local image (file:// or blob: URI) to a bucket path; returns the stored path. */
export async function uploadImage(bucket: string, path: string, uri: string): Promise<string> {
  const res = await fetch(uri);
  const body = await res.arrayBuffer();
  const { error } = await supabase().storage.from(bucket).upload(path, body, { contentType: 'image/jpeg', upsert: true });
  throwIf(error);
  return path;
}
