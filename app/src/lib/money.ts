import type { FCFA } from '@/api/types';

/** "4 500 FCFA" — narrow no-break space as thousands separator, like the rest of the app. */
export function fcfa(amount: FCFA, withUnit = true): string {
  const n = Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return withUnit ? `${n} FCFA` : n;
}

/**
 * Commission and seller net — SAME rule as the server (private.order_commission in supabase/migrations):
 * commission = round(price × rate), half up, in whole FCFA; net = price − commission.
 */
export function sellerNet(price: FCFA, rate: number): { commission: FCFA; net: FCFA } {
  const commission = Math.floor(price * rate + 0.5);
  return { commission, net: price - commission };
}

/**
 * Frais de protection paid by the buyer — SAME rule as the server (private.buyer_fee):
 * max(round(price × rate), min), half up, in whole FCFA.
 */
export function buyerFee(price: FCFA, rate: number, min: FCFA): FCFA {
  return Math.max(Math.floor(price * rate + 0.5), min);
}

/** Parses what the user typed ("4 500", "4500 F") into an integer, or null. */
export function parseFcfa(text: string): FCFA | null {
  const digits = text.replace(/\D/g, '');
  if (!digits) return null;
  const n = parseInt(digits, 10);
  return Number.isFinite(n) ? n : null;
}
