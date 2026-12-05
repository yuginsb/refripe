// OWNER: see docs/APP-AGENTS.md. Implements OrdersRepo against Supabase (contract: docs/API-v4.md).
import type { OrdersRepo } from '../repository';
import { notImplemented } from '../stub';

export function supabaseOrders(): OrdersRepo {
  return notImplemented<OrdersRepo>('orders');
}
