// OWNER: see docs/APP-AGENTS.md. Implements SellingRepo on the in-memory DemoDB.
import type { SellingRepo } from '../repository';
import { notImplemented } from '../stub';
import type { DemoDB } from './store';

export function demoSelling(_db: DemoDB): SellingRepo {
  return notImplemented<SellingRepo>('selling');
}

/** Adds this domain's demo data (called once at startup). */
export function seedSelling(_db: DemoDB): void {}
