// OWNER: see docs/APP-AGENTS.md. Implements OffersRepo on the in-memory DemoDB.
import type { OffersRepo } from '../repository';
import { notImplemented } from '../stub';
import type { DemoDB } from './store';

export function demoOffers(_db: DemoDB): OffersRepo {
  return notImplemented<OffersRepo>('offers');
}

/** Adds this domain's demo data (called once at startup). */
export function seedOffers(_db: DemoDB): void {}
