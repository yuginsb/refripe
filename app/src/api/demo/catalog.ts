// OWNER: see docs/APP-AGENTS.md. Implements CatalogRepo on the in-memory DemoDB.
import type { CatalogRepo } from '../repository';
import { notImplemented } from '../stub';
import type { DemoDB } from './store';

export function demoCatalog(_db: DemoDB): CatalogRepo {
  return notImplemented<CatalogRepo>('catalog');
}

/** Adds this domain's demo data (called once at startup). */
export function seedCatalog(_db: DemoDB): void {}
