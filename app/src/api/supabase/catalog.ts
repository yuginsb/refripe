// OWNER: see docs/APP-AGENTS.md. Implements CatalogRepo against Supabase (contract: docs/API-v4.md).
import type { CatalogRepo } from '../repository';
import { notImplemented } from '../stub';

export function supabaseCatalog(): CatalogRepo {
  return notImplemented<CatalogRepo>('catalog');
}
