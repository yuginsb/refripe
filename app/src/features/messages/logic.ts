// Fil d'une conversation : message d'ouverture prérempli et traces d'achat/vente (logique pure, testée sans écran).
import type { Listing, OfferThread, Order, OrderStatus } from '@/api/types';
import { fcfa } from '@/lib/money';
import { orderRef } from '@/lib/ref';

/** Premier message proposé à l'acheteur : prérempli dans le champ (modifiable), jamais envoyé tout seul. */
export const OPENER = 'Bonjour, votre article m’intéresse. Est-il encore disponible ?';

/** Libellé d'une étape de commande dans le fil (null : étape non affichée). */
const EVENT_LABEL: Record<OrderStatus, string | null> = {
  PAYMENT_PENDING: null, // remplacé par « Commande passée » à la date de création
  PAID: 'Paiement confirmé', AWAITING_SHIPMENT: 'Paiement confirmé',
  SHIPPED: 'Article confié au coursier', DELIVERED: 'Article remis', BUYER_VALIDATION: 'Article remis',
  COMPLETED: 'Commande terminée', CANCELLED: 'Commande annulée', DISPUTED: 'Litige ouvert',
  RETURN_PENDING: 'Retour en cours', REFUNDED: 'Commande remboursée',
};

/** Traces d'achat et de vente d'une commande, pour le fil de la conversation (étapes identiques consécutives fusionnées). */
export function orderEvents(o: Order): { at: string; label: string; status: OrderStatus | 'CREATED' }[] {
  const out: { at: string; label: string; status: OrderStatus | 'CREATED' }[] = [
    { at: o.createdAt, label: `Commande passée : ${orderRef(o.id)}, ${fcfa(o.itemPrice)}`, status: 'CREATED' },
  ];
  for (const h of o.history) {
    const label = EVENT_LABEL[h.status];
    if (!label || out[out.length - 1].label === label) continue;
    out.push({ at: h.at, label, status: h.status });
  }
  return out;
}

/** Message d'ouverture prérempli seulement pour l'acheteur, sur un fil vierge (aucun message, aucune offre, aucune commande de sa part). */
export function shouldPrefillOpener(p: {
  me: string | null; otherUserId: string; listing: Listing | null; messageCount: number; thread: OfferThread | null; orders: Order[];
}): boolean {
  const { me, otherUserId, listing, messageCount, thread, orders } = p;
  if (!me || !listing || listing.sellerId === me || listing.sellerId !== otherUserId) return false;
  if (messageCount > 0 || (thread?.rounds.length ?? 0) > 0) return false;
  return !orders.some((o) => o.buyerId === me);
}
