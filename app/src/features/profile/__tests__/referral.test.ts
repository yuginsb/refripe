// Parrainage on the demo repository: same rules as supabase/tests/referral_scenario.sql.
import { beforeEach, describe, expect, it } from '@jest/globals';

import { createDemoRepo } from '@/api/demo';
import { demoSim } from '@/api/demo/messages';
import { ids, type DemoDB } from '@/api/demo/store';
import type { Repository } from '@/api/repository';

let clock: Date;
let repo: Repository;
let db: DemoDB;
const as = (user: string) => { db.me = user; };

/** Buys a listing and confirms reception (payment is instant in these tests). */
async function buy(user: string, listingN: number) {
  as(user);
  const o = await repo.createOrder(ids.listing(listingN), 'main_propre', 'wave');
  await repo.startPayment(o.id);
  return repo.confirmReceived(o.id);
}

beforeEach(() => {
  Object.assign(demoSim, { replyMs: null, paymentMs: 0, shipMs: null, sellerAnswerMs: null });
  clock = new Date('2026-12-12T10:00:00Z');
  ({ repo, db } = createDemoRepo(() => clock));
  // Fatou K. has no order in the seed: she is the referee.
  db.orders = db.orders.filter((o) => o.buyerId !== ids.fatouK);
  db.paymentPhones[ids.karim] = '+2250722222222';
});

describe('parrainage', () => {
  it('gives a 6-character code and refuses bad codes', async () => {
    as(ids.awa);
    const awa = await repo.myReferral();
    expect(awa.code).toMatch(/^[A-Z0-9]{6}$/);
    expect((await repo.myReferral()).code).toBe(awa.code);
    as(ids.fatouK);
    await expect(repo.applyReferralCode('ZZ')).rejects.toMatchObject({ code: 'referral_code_unknown' });
    await expect(repo.applyReferralCode(awa.code)).rejects.toMatchObject({ code: 'payment_phone_required' });
    await repo.setPaymentPhone('+2250711111111');
    const mine = await repo.myReferral();
    await expect(repo.applyReferralCode(mine.code)).rejects.toMatchObject({ code: 'referral_self' });
  });

  it('offers the first purchase fee, then rewards a seller referrer with sales at 0 %', async () => {
    as(ids.awa);
    const code = (await repo.myReferral()).code;
    as(ids.fatouK);
    await repo.setPaymentPhone('+2250711111111');
    const info = await repo.applyReferralCode(` ${code.toLowerCase().slice(0, 3)}-${code.slice(3)} `);
    expect(info).toMatchObject({ referredBy: code, canApplyCode: false });
    await expect(repo.applyReferralCode(code)).rejects.toMatchObject({ code: 'referral_already' });

    // Nothing between referrer and referee.
    expect(await repo.quoteBuyerFee(ids.awa, 3000)).toEqual({ buyerFee: 150, waived: false });
    expect(await repo.quoteBuyerFee(ids.karim, 2000)).toEqual({ buyerFee: 0, waived: true });

    // Cancelled order gives the perk back.
    const first = await repo.createOrder(ids.listing(2), 'main_propre', 'wave'); // Karim, 2 000
    expect(first).toMatchObject({ buyerFee: 0, buyerFeeWaived: true });
    await repo.advanceOrder(first.id, 'CANCELLED');
    expect((await repo.myReferral()).perks).toEqual([expect.objectContaining({ kind: 'buyer_fee_waiver', count: 1 })]);

    const done = await buy(ids.fatouK, 2);
    expect(done).toMatchObject({ status: 'COMPLETED', buyerFeeWaived: true });

    as(ids.awa);
    const awa = await repo.myReferral();
    expect(awa).toMatchObject({ invited: 1, qualified: 1, rewardedLast30Days: 1 });
    expect(awa.perks).toEqual([expect.objectContaining({ kind: 'seller_commission_waiver', count: 3 })]);
    expect((await repo.notifications()).some((n) => n.kind === 'referral' && n.title === 'Parrainage récompensé')).toBe(true);

    // Karim buys from Awa: 0 % for her, normal fee for him.
    as(ids.karim);
    const sale = await repo.createOrder(ids.listing(5), 'main_propre', 'wave'); // Awa, 3 000
    expect(sale).toMatchObject({ commissionWaived: true, commissionAmount: 0, sellerNet: 3000, buyerFee: 150 });
  });

  it('refuses a payment number already used and a code after the first purchase', async () => {
    as(ids.awa);
    const code = (await repo.myReferral()).code;
    as(ids.karim); // Karim already bought in the seed
    await expect(repo.applyReferralCode(code)).rejects.toMatchObject({ code: 'referral_too_late' });
    as(ids.fatouK);
    await repo.setPaymentPhone('+2250707070707'); // Awa's number
    await expect(repo.applyReferralCode(code)).rejects.toMatchObject({ code: 'referral_phone_used' });
  });

  it('does not reward under the minimum purchase', async () => {
    as(ids.awa);
    const code = (await repo.myReferral()).code;
    as(ids.fatouK);
    await repo.setPaymentPhone('+2250711111111');
    await repo.applyReferralCode(code);
    await buy(ids.fatouK, 8); // Karim, 1 500 < 2 000
    as(ids.awa);
    expect((await repo.myReferral())).toMatchObject({ qualified: 0, perks: [] });
  });
});
