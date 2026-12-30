// OWNER: TRANSACTIONS (docs/APP-AGENTS.md). Implements OrdersRepo against Supabase (contract: docs/API-v4.md).
// Reads orders (+ order_events, + disputes joined client-side);
// writes through create_order / advance_order / confirm_received / mark_handed_over / open_dispute / submit_review and the
// payment-init Edge Function.
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { RepoError, type OrdersRepo } from '../repository';
import type { Order, OrderStatus, PaymentMethod, Photo, Review } from '../types';
import { isUuid } from '@/lib/ref';
import { BUCKETS, rpc, throwIf, toPhoto, uid, uploadImage } from './shared';

type Row = Record<string, unknown>;
const ORDER_COLUMNS = 'id,listing_id,seller_id,buyer_id,listing_title,listing_photo,buyer_name,item_price,delivery_fee,delivery,delivery_address,delivery_pay_on_arrival,payment,status,created_at,escrow_release_at,payment_reference,commission_rate,commission_amount,seller_net,buyer_fee,buyer_fee_waived,commission_waived,order_events(id,status,created_at)';

function mapOrder(r: Row, dispute: Order['dispute']): Order {
  const events = ((r.order_events as Row[]) ?? []).slice().sort((a, b) => Number(a.id) - Number(b.id));
  return {
    id: r.id as string,
    listingId: r.listing_id as string,
    listingTitle: (r.listing_title as string) ?? '',
    listingPhoto: toPhoto(r.listing_photo),
    sellerId: r.seller_id as string,
    buyerId: r.buyer_id as string,
    buyerName: (r.buyer_name as string) ?? '',
    itemPrice: Number(r.item_price),
    deliveryFee: Number(r.delivery_fee ?? 0),
    delivery: r.delivery as Order['delivery'],
    deliveryAddress: (r.delivery_address as string) ?? null,
    deliveryPayOnArrival: !!r.delivery_pay_on_arrival,
    payment: r.payment as PaymentMethod,
    status: r.status as OrderStatus,
    history: events.map((e) => ({ status: e.status as OrderStatus, at: e.created_at as string })),
    createdAt: r.created_at as string,
    commissionRate: Number(r.commission_rate ?? 0),
    commissionAmount: Number(r.commission_amount ?? 0),
    sellerNet: Number(r.seller_net ?? r.item_price),
    buyerFee: Number(r.buyer_fee ?? 0),
    buyerFeeWaived: !!r.buyer_fee_waived,
    commissionWaived: !!r.commission_waived,
    escrowReleaseAt: (r.escrow_release_at as string) ?? null,
    paymentReference: (r.payment_reference as string) ?? null,
    dispute,
  };
}

/** Disputes of these orders, photos as signed URLs (private bucket). */
async function disputesFor(orderIds: string[]): Promise<Record<string, NonNullable<Order['dispute']>>> {
  if (!orderIds.length) return {};
  const { data, error } = await supabase().from('disputes').select('order_id,reason,details,photos,opened_at').in('order_id', orderIds);
  if (error || !data?.length) return {};
  const out: Record<string, NonNullable<Order['dispute']>> = {};
  for (const d of data as Row[]) {
    const paths = ((d.photos as string[]) ?? []).filter(Boolean);
    let photos: Photo[] = [];
    if (paths.length) {
      const { data: signed } = await supabase().storage.from(BUCKETS.disputes).createSignedUrls(paths, 3600);
      photos = (signed ?? []).filter((x) => !!x.signedUrl).map((x) => ({ url: x.signedUrl as string }));
    }
    out[d.order_id as string] = {
      reason: d.reason as NonNullable<Order['dispute']>['reason'], details: (d.details as string) ?? '', photos, openedAt: d.opened_at as string,
    };
  }
  return out;
}

async function complete(rows: Row[], me: string | null): Promise<Order[]> {
  const withDispute = rows.filter((r) => ['DISPUTED', 'RETURN_PENDING', 'REFUNDED', 'COMPLETED'].includes(r.status as string)).map((r) => r.id as string);
  const disputes = await disputesFor(withDispute);
  return rows.map((r) => mapOrder(r, disputes[r.id as string] ?? null));
}

async function fetchOrder(id: string): Promise<Order> {
  const { data, error } = await supabase().from('orders').select(ORDER_COLUMNS).eq('id', id).maybeSingle();
  throwIf(error);
  if (!data) throw new RepoError('Commande introuvable.', 'not_found');
  const me = await uid().catch(() => null);
  return (await complete([data as Row], me))[0];
}

/** Edge Function errors come back as { error, code } in the response body. */
async function functionError(error: unknown): Promise<never> {
  const ctx = (error as { context?: Response }).context;
  if (ctx && typeof ctx.json === 'function') {
    const body = await ctx.json().catch(() => null) as { error?: string; code?: string } | null;
    if (body?.error) throw new RepoError(body.error, body.code ?? 'payment');
  }
  throw new RepoError('Le paiement n’a pas pu démarrer. Réessayez dans un instant.', 'payment');
}

export function supabaseOrders(): OrdersRepo {
  return {
    async createOrder(listingId, delivery, payment, address) {
      const id = await rpc<string>('create_order', { p_listing_id: listingId, p_delivery: delivery, p_payment: payment, p_address: address?.trim() || null });
      return fetchOrder(id);
    },
    async startPayment(orderId) {
      const { data, error } = await supabase().functions.invoke('payment-init', { body: { order_id: orderId, client: Platform.OS === 'web' ? 'web' : 'app' } });
      if (error) await functionError(error);
      const r = (data ?? {}) as Row;
      const order = await fetchOrder(orderId);
      return {
        orderId,
        method: (r.method as PaymentMethod) ?? order.payment,
        amount: Number(r.amount ?? order.itemPrice + order.deliveryFee + order.buyerFee),
        checkoutUrl: (r.checkout_url as string) ?? null,
        ussdCode: (r.ussd_code as string) ?? null,
        maskedPhone: (r.masked_phone as string) ?? null,
        sandbox: r.provider === 'sandbox',
      };
    },
    async orders(role) {
      const me = await uid();
      const { data, error } = await supabase().from('orders').select(ORDER_COLUMNS)
        .eq(role === 'buyer' ? 'buyer_id' : 'seller_id', me).order('created_at', { ascending: false });
      throwIf(error);
      return complete((data ?? []) as Row[], me);
    },
    order: fetchOrder,
    async conversationOrders(listingId, otherUserId) {
      if (!isUuid(otherUserId) || !isUuid(listingId)) return [];
      const me = await uid();
      // RLS (orders_parties, order_events_parties) : seules les commandes où je suis partie sont lisibles.
      const { data, error } = await supabase().from('orders').select(ORDER_COLUMNS)
        .eq('listing_id', listingId)
        .or(`and(buyer_id.eq.${me},seller_id.eq.${otherUserId}),and(seller_id.eq.${me},buyer_id.eq.${otherUserId})`)
        .order('created_at', { ascending: true });
      throwIf(error);
      return complete((data ?? []) as Row[], me);
    },
    async advanceOrder(id, to) {
      await rpc('advance_order', { p_order_id: id, p_status: to });
      return fetchOrder(id);
    },
    async cancelUnavailable(id) {
      await rpc('cancel_unavailable', { p_order_id: id });
      return fetchOrder(id);
    },
    async confirmReceived(orderId) {
      await rpc('confirm_received', { p_order_id: orderId });
      return fetchOrder(orderId);
    },
    async markHandedOver(orderId) {
      await rpc('mark_handed_over', { p_order_id: orderId });
      return fetchOrder(orderId);
    },
    async openDispute(orderId, reason, details, photoUris) {
      if (photoUris.length > 3) throw new RepoError('3 photos maximum.', 'invalid_photos');
      const me = await uid();
      const paths: string[] = [];
      for (const [i, uri] of photoUris.entries()) {
        paths.push(await uploadImage(BUCKETS.disputes, `${me}/${orderId}/${i + 1}.jpg`, uri));
      }
      await rpc('open_dispute', { p_order_id: orderId, p_reason: reason, p_details: details.trim(), p_photos: paths });
      return fetchOrder(orderId);
    },
    async submitReview(orderId, rating, comment): Promise<Review> {
      const r = await rpc<Row>('submit_review', { p_order_id: orderId, p_rating: rating, p_comment: comment.trim() });
      return {
        id: r.id as string, orderId: r.order_id as string, reviewerId: r.reviewer_id as string, revieweeId: r.reviewee_id as string,
        rating: Number(r.rating), comment: (r.comment as string) ?? '', createdAt: r.created_at as string,
      };
    },
  };
}
