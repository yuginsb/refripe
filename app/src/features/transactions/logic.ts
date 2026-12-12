// Pure helpers for offers, orders and payment screens (no React).
import type { DeliveryMethod, FCFA, ItemType, OfferRound, OfferThread, Order, OrderStatus } from '@/api/types';

export const MAX_OFFERS = 3;

export const buyerOfferCount = (t: OfferThread | null | undefined) => (t ? t.rounds.filter((r) => r.by === 'buyer').length : 0);
export const lastRound = (t: OfferThread | null | undefined): OfferRound | null => (t?.rounds.length ? t.rounds[t.rounds.length - 1] : null);

/** Agreed price of an accepted thread, else null. */
export function acceptedAmount(t: OfferThread | null | undefined): FCFA | null {
  if (!t || t.status !== 'accepted') return null;
  return [...t.rounds].reverse().find((r) => r.action === 'accept')?.amount ?? null;
}

/** Can the buyer send a new offer on this thread? */
export function canMakeOffer(t: OfferThread | null | undefined): boolean {
  if (!t) return true;
  if (t.status !== 'pending') return false;
  return buyerOfferCount(t) < MAX_OFFERS && lastRound(t)?.by === 'seller';
}

/** Seller is expected to answer (last round is the buyer's offer). */
export const awaitingSeller = (t: OfferThread) => t.status === 'pending' && lastRound(t)?.by === 'buyer';
/** Buyer is expected to answer a counter-offer. */
export const awaitingBuyer = (t: OfferThread) => t.status === 'pending' && lastRound(t)?.action === 'counter';

/** −10 %, −20 %, −30 %, rounded to 100 FCFA. */
export function quickAmounts(price: FCFA): { label: string; amount: FCFA }[] {
  return [10, 20, 30].map((p) => ({ label: `−${p} %`, amount: Math.round((price * (100 - p)) / 100 / 100) * 100 }));
}

/** Cheapest delivery first. */
export function sortedDelivery(methods: DeliveryMethod[], fees: Record<DeliveryMethod, FCFA>): DeliveryMethod[] {
  // No relay points for now: only hand to hand and home delivery.
  return methods.filter((m) => m !== 'relais').sort((a, b) => (fees[a] ?? 0) - (fees[b] ?? 0));
}

/** "Robe réservée", "Chaussures réservées", "Sac réservé". */
export function reservedLabel(type: ItemType, label: string): string {
  if (type === 'chaussures') return `${label} réservées`;
  if (['robe', 'chemise', 'jupe'].includes(type)) return `${label} réservée`;
  return `${label} réservé`;
}

/** What the buyer pays: article + delivery + frais de protection (same as the server). */
export const orderTotal = (o: Pick<Order, 'itemPrice' | 'deliveryFee' | 'buyerFee'>) => o.itemPrice + o.deliveryFee + (o.buyerFee ?? 0);

/** "10 %" */
export const percent = (rate: number) => `${Math.round(rate * 1000) / 10} %`.replace('.', ',');

/** Statuses after which the buyer's money is protected and waiting (banner). */
export const ESCROW_STATUSES: OrderStatus[] = ['PAID', 'AWAITING_SHIPMENT', 'SHIPPED', 'DELIVERED', 'BUYER_VALIDATION'];

/** Phone typed at first payment → E.164, or null if it doesn't look like a CI / SN mobile. */
export function normalizePhone(raw: string, city: string): string | null {
  let d = raw.replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = `+${d.slice(2)}`;
  if (!d.startsWith('+')) d = (city === 'Dakar' ? '+221' : '+225') + d;
  if (/^\+225\d{10}$/.test(d) || /^\+221\d{9}$/.test(d)) return d;
  return null;
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Day separator in a conversation: "Aujourd'hui", "Hier", "12 juil.". */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (sameDay(d, now)) return "Aujourd'hui";
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (sameDay(d, y)) return 'Hier';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ''}`;
}

/** "12 juil. · 14:05" */
export function dateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} à ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
