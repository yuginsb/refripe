// OWNER: TRANSACTIONS (docs/APP-AGENTS.md). Implements OffersRepo against Supabase (contract: docs/API-v4.md).
// Reads offer_threads + offer_rounds (RLS: both parties); writes through make_offer / respond_offer.
import { supabase } from '@/lib/supabase';
import { RepoError, type OffersRepo } from '../repository';
import type { OfferThread } from '../types';
import { rpc, throwIf, uid } from './shared';

type Row = Record<string, unknown>;
const THREAD_COLUMNS = 'id,listing_id,buyer_id,seller_id,status,updated_at,offer_rounds(id,party,amount,action,created_at)';

export function mapThread(r: Row): OfferThread {
  const rounds = ((r.offer_rounds as Row[]) ?? [])
    .map((x) => ({ by: x.party as OfferThread['rounds'][number]['by'], amount: Number(x.amount), action: x.action as OfferThread['rounds'][number]['action'], at: x.created_at as string }))
    .sort((a, b) => a.at.localeCompare(b.at));
  return {
    id: r.id as string, listingId: r.listing_id as string, buyerId: r.buyer_id as string, sellerId: r.seller_id as string,
    rounds, status: r.status as OfferThread['status'], updatedAt: r.updated_at as string,
  };
}

async function fetchThread(id: string): Promise<OfferThread> {
  const { data, error } = await supabase().from('offer_threads').select(THREAD_COLUMNS).eq('id', id).maybeSingle();
  throwIf(error);
  if (!data) throw new RepoError('Offre introuvable.', 'not_found');
  return mapThread(data as Row);
}

export function supabaseOffers(): OffersRepo {
  return {
    async offerThread(listingId) {
      const me = await uid();
      const { data, error } = await supabase().from('offer_threads').select(THREAD_COLUMNS)
        .eq('listing_id', listingId).eq('buyer_id', me).order('updated_at', { ascending: false }).limit(1);
      throwIf(error);
      return data?.[0] ? mapThread(data[0] as Row) : null;
    },
    async offerThreads(role) {
      const me = await uid();
      const { data, error } = await supabase().from('offer_threads').select(THREAD_COLUMNS)
        .eq(role === 'buyer' ? 'buyer_id' : 'seller_id', me).order('updated_at', { ascending: false });
      throwIf(error);
      return (data ?? []).map((r) => mapThread(r as Row));
    },
    async makeOffer(listingId, amount) {
      const id = await rpc<string>('make_offer', { p_listing_id: listingId, p_amount: amount });
      return fetchThread(id);
    },
    async respondToOffer(threadId, action, amount) {
      const me = await uid();
      const t = await fetchThread(threadId);
      if (t.buyerId === me) {
        // Buyer: accepting the seller's counter = make_offer at the counter amount (server rule).
        const last = t.rounds[t.rounds.length - 1];
        if (action !== 'accept' || !last || last.by !== 'seller' || last.action !== 'counter') {
          throw new RepoError('Aucune contre-offre à accepter.', 'invalid_action');
        }
        const id = await rpc<string>('make_offer', { p_listing_id: t.listingId, p_amount: last.amount });
        return fetchThread(id);
      }
      const id = await rpc<string>('respond_offer', { p_thread_id: threadId, p_action: action, p_amount: action === 'counter' ? amount ?? null : null });
      return fetchThread(id);
    },
  };
}
