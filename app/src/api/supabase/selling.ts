// OWNER: see docs/APP-AGENTS.md. Implements SellingRepo against Supabase (contract: docs/API-v4.md).
import type { SellingRepo } from '../repository';
import { notImplemented } from '../stub';

export function supabaseSelling(): SellingRepo {
  return notImplemented<SellingRepo>('selling');
}
