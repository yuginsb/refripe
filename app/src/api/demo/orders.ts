// OWNER: see docs/APP-AGENTS.md. Implements OrdersRepo on the in-memory DemoDB.
import type { OrdersRepo } from '../repository';
import { notImplemented } from '../stub';
import type { DemoDB } from './store';

export function demoOrders(_db: DemoDB): OrdersRepo {
  return notImplemented<OrdersRepo>('orders');
}

/** Adds this domain's demo data (called once at startup). */
export function seedOrders(_db: DemoDB): void {}
