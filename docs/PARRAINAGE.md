# ReFripe : frais et parrainage (spec)

Version 1, décembre 2026. Migration : `supabase/migrations/20261212000004_fees_and_referral.sql`.
Tous les chiffres ci-dessous sont des réglages de `public.app_settings`, modifiables sans nouvelle version de l'app.

> **Pré-lancement (24 décembre 2026)** : commission vendeur à **0 %** et parrainage **fermé**
> (`20261224000001_prelaunch_fees.sql`). Les frais de protection de l'acheteur (3 %, 150 FCFA minimum) restent, pour
> couvrir les frais SasPay. Les valeurs ci-dessous sont celles d'origine. Pour changer la commission, les frais,
> l'ouverture ou les modalités du parrainage : site > Réglages > Espace équipe > Réglages (rôle admin).

## 1. Principe

Le parrainage ne verse jamais d'argent. Il **retire des frais** :

- au filleul, sur son premier achat ;
- au parrain, sur ses prochaines ventes ou son prochain achat.

ReFripe ne sort donc aucun cash, et une fraude ne permet de récupérer aucun argent.

## 2. Modèle de frais

| Qui | Frais | Réglage | Valeur par défaut |
|---|---|---|---|
| Vendeur | Commission sur le prix de l'article, déduite au versement | `commission_rate` | 5 % |
| Acheteur | Frais de protection, ajoutés au prix payé | `buyer_fee_rate` | 3 % |
| Acheteur | Minimum des frais de protection | `buyer_fee_min` | 150 FCFA |

- Frais de protection = `max(arrondi(prix × 3 %), 150)`. Arrondi au FCFA le plus proche (comme la commission).
- La livraison n'entre ni dans la commission ni dans les frais de protection.
- Montant payé par l'acheteur = article + livraison + frais de protection.
- Les frais sont figés à la création de la commande (un changement de réglage ne touche pas les commandes en cours).
- Annulation ou remboursement : l'acheteur récupère tout ce qu'il a payé, frais de protection compris.

Exemple, article à 5 000 FCFA en main propre : l'acheteur paie 5 150, le vendeur reçoit 4 750, ReFripe garde 400 avant frais de paiement.

## 3. Parcours

### Parrain
1. Profil > Parrainage : son code (6 caractères, sans 0/O ni 1/I/L), créé à la première ouverture.
2. Partage sur WhatsApp (message + lien `…/parrainage?code=XXXXXX`) ou copie du code.
3. Reçoit une notification quand un filleul utilise son code, puis quand il est récompensé.

### Filleul
1. Profil > Parrainage > « On t'a donné un code ? ». Le lien partagé pré-remplit le code.
2. Doit avoir un numéro de paiement (demandé sur le même écran s'il manque).
3. Son premier achat chez un autre vendeur que son parrain est **sans frais de protection**.

## 4. Récompense du parrain

Déclenchée quand une commande du filleul passe à **COMPLETED** (bouton « J'ai reçu l'article » ou fin des 72 h), si :

- c'est la première commande qualifiante du filleul ;
- le vendeur n'est pas le parrain ;
- le prix de l'article atteint `referral_min_order` (2 000 FCFA).

Récompense :

| Profil du parrain | Avantage | Réglage |
|---|---|---|
| Vendeur (au moins une annonce non retirée ou une vente) | 0 % de commission sur ses N prochaines ventes | `referral_seller_sales` = 3 |
| Sinon | Un achat sans frais de protection | — |

## 5. Règles et anti-fraude

| Règle | Où c'est vérifié |
|---|---|
| Code à saisir avant le premier achat (commandes annulées exceptées) | `apply_referral_code` |
| Un seul parrain par compte, pas son propre code | `apply_referral_code` |
| Numéro de paiement obligatoire ; un filleul par numéro (empreinte SHA-256 conservée même si le compte est supprimé) ; pas le même numéro que le parrain | `apply_referral_code` |
| Membres bloqués entre eux : code refusé (« inconnu ») | `apply_referral_code` |
| Aucun avantage sur une vente entre parrain et filleul, dans un sens ou dans l'autre | trigger `orders_set_commission` |
| Un seul avantage par côté et par commande (non cumulables) | trigger `orders_set_commission` |
| Avantage valable `referral_perk_days` jours (60) | `take_perk` |
| Commande annulée ou remboursée : l'avantage redevient disponible | trigger `orders_referral_on_status` |
| Au plus `referral_max_rewards_per_month` filleuls récompensés par parrain sur 30 jours glissants (10). Au-delà, le filleul est compté mais le parrain n'est pas récompensé (notification « Plafond atteint ») | `referral_qualify` |
| Parrainage fermé (`referral_enabled = 0`) : plus de saisie de code ni de nouvelle récompense ; les avantages déjà gagnés restent valables | `apply_referral_code`, `referral_qualify` |
| Tables `referral_codes`, `referrals`, `referral_perks` fermées aux clients (RLS + aucun privilège) | migration |

## 6. Données

- `referral_codes (user_id, code)`.
- `referrals (referrer_id, referee_id unique, code, referee_phone_hash unique, status pending|qualified, rewarded, qualifying_order_id, qualified_at)`.
- `referral_perks (user_id, kind buyer_fee_waiver|seller_commission_waiver, referral_id, expires_at, order_id, used_at)`. Un avantage est utilisé quand `order_id` est rempli.
- `orders` : `buyer_fee`, `buyer_fee_waived`, `commission_waived` (lisibles par les deux parties), `buyer_perk_id`, `seller_perk_id` (internes).

## 7. API

| RPC | Rôle | Retour |
|---|---|---|
| `app_config()` | + `buyer_fee_rate`, `buyer_fee_min`, `referral {enabled, seller_sales, perk_days, min_order, monthly_cap}` | jsonb |
| `my_referral()` | Mon code, `referred_by`, `can_apply_code`, compteurs (`invited`, `qualified`, `rewarded_last_30_days`, `monthly_cap`), avantages disponibles (`perks: [{kind, count, next_expiry}]`) | jsonb |
| `apply_referral_code(p_code)` | Saisie du code (majuscules, espaces et tirets tolérés). Erreurs (`hint`) : `referral_closed`, `referral_code_unknown`, `referral_self`, `referral_already`, `referral_too_late`, `payment_phone_required`, `referral_phone_used` | même jsonb que `my_referral` |
| `quote_buyer_fee(p_seller_id, p_item_price)` | Aperçu des frais sur l'écran de paiement, sans réserver l'avantage | `{buyer_fee, waived}` |

`confirm_payment` et l'Edge Function `payment-init` utilisent maintenant `item_price + delivery_fee + buyer_fee`.

## 8. App

- Profil > Parrainage (`/parrainage`) : code, partage WhatsApp, avantages, compteurs, saisie du code.
- Paiement : ligne « Frais de protection » (ou « Offerts (parrainage) ») dans le récapitulatif, total à jour.
- Commande : la même ligne côté acheteur ; « Commission : Offerte (parrainage) » côté vendeur.
- « Comment ça marche » : commission et frais de protection lus dans les réglages.
- Notifications : type `referral` (icône cadeau).

## 9. Tests

- SQL : `supabase/tests/referral_scenario.sql` (lancé par `run_local.sh`).
- App (dépôt démo) : `app/src/features/profile/__tests__/referral.test.ts`.

## 10. Limites connues et suites

- Un visiteur non connecté qui ouvre le lien de parrainage passe par la connexion : le code n'est pas encore conservé pendant l'inscription, il doit le retaper (il figure dans le message WhatsApp).
- Pas d'écran d'administration : les réglages se changent dans le Table Editor de Supabase.
- L'app Swift (gelée) ne connaît pas les frais de protection.
- À ajouter aux CGU : conditions du parrainage, durée de validité, droit de suspendre en cas d'abus.
