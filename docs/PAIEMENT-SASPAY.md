# Paiement par SasPay

SasPay (https://docs.saspay.me) encaisse pour ReFripe : l'acheteur est envoyé sur la page SasPay, choisit
son réseau (Wave, Orange Money, MTN, Moov…), paie, puis revient sur sa commande. Jèko passe en premier quand ses clés sont configurées ;
SasPay prend le relais si Jèko refuse d'ouvrir la session (clés refusées, API coupée).

## Mise en service

1. Tableau de bord https://app.saspay.me, application ReFripe :
   - mode **Sandbox** pour les tests, section Développeur : clé secrète `sk_test_…` ;
   - Développeur > Webhooks : URL `https://<projet>.supabase.co/functions/v1/payment-webhook?provider=saspay`,
     copier le secret de signature (affiché une seule fois).
2. GitHub > Settings > Secrets and variables > Actions > Secrets : `SASPAY_SECRET_KEY`, `SASPAY_WEBHOOK_SECRET`.
3. Relancer le workflow **Backend** (étape « Set SasPay secrets »), puis **Diagnose backend** (job saspay).
4. Frais SasPay : régler le mode de frais sur **DEDUCTED** (frais retirés du solde ReFripe) dans le
   tableau de bord, ou autoriser l'override client. Sinon (ADD_ON) l'acheteur paie plus que le total affiché.
5. Passage en réel : remplacer la clé par la `sk_live_…` (après validation du compte par SasPay) et le
   secret par celui du webhook du mode réel, puis relancer Backend.

**Tant que la clé est une clé de test, les paiements du site sont fictifs** (numéros de test SasPay) :
ne pas ouvrir les achats au public dans cet état.

## Fonctionnement (code)

- `supabase/functions/_shared/payments.ts`, `SasPayProvider` :
  - `POST /checkout-sessions/` (montant en chaîne « 5150.00 », XOF, pays CI, `return_url` vers
    `/commande/<ref>?payment=success`, `metadata.order_id`) ;
  - l'adresse suit la clé : `sk_test_` → `sandbox-api.saspay.me`, `sk_live_` → `api.saspay.me`
    (l'adresse réelle débite pour de vrai, même avec une clé de test) ;
  - statut : `GET /checkout-sessions/{id}/status/` (revérifié côté opérateur par SasPay) ;
  - webhook signé : `X-Webhook-Signature` = HMAC-SHA256 hexadécimal de `${X-Webhook-Timestamp}.${corps}`,
    horodatage à moins de 5 minutes.
- Le webhook SasPay (`transaction.*`) ne désigne pas la session : `payment-webhook` revérifie alors les
  sessions SasPay en attente (`_shared/reconcile.ts`) et confirme celles qui sont payées.
- Au retour sur la commande, l'app redemande l'état à `payment-init`, qui interroge SasPay.
- Après un paiement échoué, SasPay ne renvoie pas vers le site (bouton « Réessayer » sur sa page) :
  l'acheteur revient lui-même ; sans paiement, l'annulation automatique libère l'article.

## Versements aux vendeurs (pas encore branchés)

L'API `POST /payouts/initialize/` exige une **IP fixe déclarée** chez SasPay ; les Edge Functions Supabase
n'en ont pas. En attendant : versements depuis le tableau de bord SasPay, suivis dans l'espace équipe.
