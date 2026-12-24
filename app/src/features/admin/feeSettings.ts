// Réglages « Frais et parrainage » de l'espace équipe : les clés du serveur (app_settings) en langage clair.
// Les parts (0.05) se saisissent en pourcentage (5). Toute autre clé reste dans la liste « Autres réglages ».
export type FeeKind = 'percent' | 'fcfa' | 'count' | 'switch';
export interface FeeField { key: string; label: string; kind: FeeKind; max: number; suffix?: string; hint?: string }

export const FEE_FIELDS: FeeField[] = [
  { key: 'commission_rate', label: 'Commission vendeur', kind: 'percent', max: 50, suffix: '%', hint: '0 = aucune commission. Les commandes déjà passées gardent leur taux.' },
  { key: 'buyer_fee_rate', label: 'Frais de protection acheteur', kind: 'percent', max: 50, suffix: '%', hint: 'Ils servent à couvrir les frais du prestataire de paiement.' },
  { key: 'buyer_fee_min', label: 'Frais de protection minimum', kind: 'fcfa', max: 10000, suffix: 'FCFA' },
];
export const REFERRAL_FIELDS: FeeField[] = [
  { key: 'referral_seller_sales', label: 'Ventes sans commission gagnées par filleul', kind: 'count', max: 50 },
  { key: 'referral_perk_days', label: 'Durée d’un avantage', kind: 'count', max: 365, suffix: 'jours' },
  { key: 'referral_min_order', label: 'Premier achat minimum du filleul', kind: 'fcfa', max: 1000000, suffix: 'FCFA' },
  { key: 'referral_max_rewards_per_month', label: 'Filleuls récompensés par parrain, sur 30 jours', kind: 'count', max: 1000 },
];
export const REFERRAL_SWITCH = 'referral_enabled';
export const FEE_KEYS = new Set([...FEE_FIELDS, ...REFERRAL_FIELDS].map((f) => f.key).concat(REFERRAL_SWITCH));

/** Valeur du serveur → texte du champ (0.05 → « 5 »). */
export function toText(f: FeeField, value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return String(f.kind === 'percent' ? Math.round(n * 10000) / 100 : n).replace('.', ',');
}

/** Texte du champ → valeur du serveur, ou null si la saisie n'est pas valable. */
export function fromText(f: FeeField, text: string): number | null {
  const t = text.trim().replace(/\s/g, '').replace(',', '.');
  if (!(f.kind === 'percent' ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(t)) return null;
  const n = Number(t);
  if (n > f.max) return null;
  return f.kind === 'percent' ? Math.round(n * 100) / 10000 : n;
}
