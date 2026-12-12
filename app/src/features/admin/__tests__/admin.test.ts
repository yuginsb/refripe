// Back-office on the demo repository: same rules as supabase/tests/admin_scenario.sql for what the screens use.
import { beforeEach, describe, expect, it } from '@jest/globals';

import { demoAdmin } from '@/api/demo/admin';
import { createDemoRepo } from '@/api/demo';
import { ids, type DemoDB } from '@/api/demo/store';
import type { AdminRepo } from '@/api/adminTypes';

let db: DemoDB;
let admin: AdminRepo;

beforeEach(() => {
  ({ db } = createDemoRepo(() => new Date('2026-12-12T10:00:00Z')));
  admin = demoAdmin(db);
  db.me = ids.awa;
});

describe('demo back-office', () => {
  it('is closed to members', async () => {
    db.me = ids.karim;
    expect(await admin.myStaffRole()).toBeNull();
    await expect(admin.stats()).rejects.toThrow('équipe');
  });

  it('publishes or removes a listing en vérification, with a reason to remove', async () => {
    const l = db.listings.find((x) => x.sellerId === ids.karim && x.status === 'active')!;
    l.status = 'removed';
    l.moderation = { state: 'pending', reason: 'Nouvelle vendeuse' };
    expect((await admin.pendingListings()).map((x) => x.id)).toContain(l.id);
    await expect(admin.reviewListing(l.id, false, '')).rejects.toThrow('motif');
    await admin.reviewListing(l.id, true, '');
    expect(l.status).toBe('active');
    expect(await admin.pendingListings()).toHaveLength(0);
  });

  it('bans then reopens a seller, and the member can contest a sanction once', async () => {
    await admin.sanction(ids.karim, 'ban', 'Contrefaçons répétées');
    expect(db.listings.filter((x) => x.sellerId === ids.karim && x.status === 'active')).toHaveLength(0);
    db.me = ids.karim;
    const [s] = await admin.mySanctions();
    await expect(admin.appealSanction(s.id, 'non')).rejects.toThrow('Explique');
    await admin.appealSanction(s.id, 'Ce ne sont pas des contrefaçons, j’ai les factures.');
    await expect(admin.appealSanction(s.id, 'Encore une fois svp')).rejects.toThrow('plus être contestée');
    db.me = ids.awa;
    await admin.decideAppeal(s.id, true, '');
    expect(db.listings.some((x) => x.sellerId === ids.karim && x.status === 'active')).toBe(true);
    expect((await admin.log()).map((e) => e.action)).toEqual(['appeal_accepted', 'sanction_ban']);
  });
});
