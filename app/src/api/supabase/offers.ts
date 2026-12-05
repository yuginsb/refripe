// OWNER: see docs/APP-AGENTS.md. Implements OffersRepo against Supabase (contract: docs/API-v4.md).
import type { OffersRepo } from '../repository';
import { notImplemented } from '../stub';

export function supabaseOffers(): OffersRepo {
  return notImplemented<OffersRepo>('offers');
}
