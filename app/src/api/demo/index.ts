import type { Repository } from '../repository';
import { demoAccount } from './account';
import { demoCatalog, seedCatalog } from './catalog';
import { demoMessages, seedMessages } from './messages';
import { demoOffers, seedOffers } from './offers';
import { demoOrders, seedOrders } from './orders';
import { demoSelling, seedSelling } from './selling';
import { createDB, type DemoDB } from './store';

/** Builds a fully seeded in-memory repository. Tests pass their own clock. */
export function createDemoRepo(now?: () => Date): { repo: Repository; db: DemoDB } {
  const db = createDB(now);
  seedCatalog(db);
  seedOffers(db);
  seedOrders(db);
  seedMessages(db);
  seedSelling(db);
  const repo: Repository = {
    ...demoAccount(db), ...demoCatalog(db), ...demoOffers(db),
    ...demoOrders(db), ...demoMessages(db), ...demoSelling(db),
  };
  return { repo, db };
}
