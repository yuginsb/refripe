// Entry point for the back-office and member-side moderation: `import { admin } from '@/api/admin'`.
import { DEMO } from '@/lib/config';

import { demoAdmin } from './demo/admin';
import { getDemoDb } from './index';
import type { AdminRepo } from './adminTypes';
import { supabaseAdmin } from './supabase/admin';

let real: AdminRepo | null = null;

function current(): AdminRepo {
  if (DEMO) {
    const db = getDemoDb();
    if (!db) throw new Error('Demo database not ready');
    return demoAdmin(db);
  }
  real ??= supabaseAdmin();
  return real;
}

/** Same object shape as AdminRepo; resolves the demo or Supabase implementation on each call. */
export const admin = new Proxy({} as AdminRepo, {
  get: (_t, key: keyof AdminRepo) => (...args: unknown[]) => (current()[key] as (...a: unknown[]) => unknown)(...args),
});

export * from './adminTypes';
