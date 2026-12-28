// Reçu imprimable (site) : ouvre une page propre avec le détail de la commande, prête à imprimer ou
// à enregistrer en PDF depuis le navigateur. Même contenu que l'e-mail de reçu.
import { Platform } from 'react-native';

import type { Order } from '@/api/types';
import { paymentLabel } from '@/lib/catalog';
import { fcfa } from '@/lib/money';
import { orderRef } from '@/lib/ref';

import { orderTotal, percent } from './logic';

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export const canPrintReceipt = (o: Order) => Platform.OS === 'web' && !['PAYMENT_PENDING', 'CANCELLED'].includes(o.status);

export function printReceipt(o: Order, asBuyer: boolean) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const rows: [string, string, boolean?][] = asBuyer
    ? [
        ['Article', o.listingTitle], ['Prix de l’article', fcfa(o.itemPrice)],
        ['Livraison', o.deliveryPayOnArrival ? 'À régler au coursier' : o.deliveryFee === 0 ? 'Gratuite' : fcfa(o.deliveryFee)],
        ['Frais de protection', o.buyerFeeWaived ? 'Offerts' : fcfa(o.buyerFee)],
        ['Total payé', fcfa(orderTotal(o)), true], ['Payé avec', paymentLabel(o.payment)],
      ]
    : [
        ['Article', o.listingTitle], ['Prix de vente', fcfa(o.itemPrice)],
        ['Commission ReFripe', o.commissionWaived ? 'Offerte' : `${percent(o.commissionRate)} : − ${fcfa(o.commissionAmount)}`],
        ['Vous recevez', fcfa(o.sellerNet), true],
      ];
  const date = new Date(o.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  const title = asBuyer ? 'Reçu de paiement' : 'Relevé de vente';
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${title} ${orderRef(o.id)}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;color:#1d211c;max-width:560px;margin:40px auto;padding:0 20px}
h1{font-size:22px;margin:0}.brand{font-size:24px;font-weight:700;margin-bottom:24px}.brand span{color:#7fa384}
.muted{color:#5b6159;font-size:14px}table{width:100%;border-collapse:collapse;margin-top:20px;font-size:15px}
td{padding:9px 0;border-bottom:1px solid #e7e5dd}td:last-child{text-align:right}tr.total td{font-weight:700}
.foot{margin-top:28px;font-size:12px;color:#8a8f88}@media print{button{display:none}}</style></head><body>
<div class="brand"><span>Re</span>Fripe</div><h1>${title}</h1>
<p class="muted">Commande ${orderRef(o.id)}, du ${esc(date)}</p>
<table>${rows.map(([k, v, t]) => `<tr${t ? ' class="total"' : ''}><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
<p class="foot">${asBuyer ? 'Ce reçu confirme votre paiement sur ReFripe.' : 'Ce relevé récapitule votre vente sur ReFripe.'} Il ne vaut pas facture.<br>
ReFripe, refripe.ci. Une question : support@refripe.ci</p>
<button onclick="window.print()" style="margin-top:20px;padding:10px 16px">Imprimer ou enregistrer en PDF</button>
</body></html>`;
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.open(); w.document.write(html); w.document.close();
}
