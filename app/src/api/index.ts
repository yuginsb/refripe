// The one entry point screens use: `import { repo } from '@/api'`.
import { DEMO } from '@/lib/config';

import { createDemoRepo } from './demo';
import type { DemoDB } from './demo/store';
import type { Repository } from './repository';
import { createSupabaseRepo } from './supabase';

let demoDb: DemoDB | null = null;

function build(): Repository {
  if (DEMO) {
    const { repo, db } = createDemoRepo();
    demoDb = db;
    return repo;
  }
  return createSupabaseRepo();
}

export const repo: Repository = build();
/** Demo database (demo mode only) — used by the demo auth adapter. */
export const getDemoDb = () => demoDb;

export * from './repository';
export * from './types';
