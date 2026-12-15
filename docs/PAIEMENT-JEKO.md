# Paiement par Jèko

Jèko (https://developer.jeko.africa) encaisse pour ReFripe : l'acheteur est envoyé sur la page Jèko, paie avec
Wave (ou Orange Money), revient sur sa commande, et Jèko prévient le serveur par webhook.

## Mise en service

1. **Dashboard Jèko** (https://business.jeko.africa), Paramètres > API & Webhooks :
   - créer une clé API : on obtient la clé et son identifiant ;
   - noter l'identifiant du magasin (store) ;
   - déclarer l'URL de webhook
     `https://<projet>.supabase.co/functions/v1/payment-webhook?provider=jeko`
     (l'adresse du projet Supabase, celle du secret `SUPABASE_URL`), puis copier le secret de webhook.
2. **GitHub**, Settings > Secrets and variables > Actions > Secrets : ajouter
   `JEKO_API_KEY`, `JEKO_API_KEY_ID`, `JEKO_STORE_ID`, `JEKO_WEBHOOK_SECRET`.
3. Relancer le workflow **Backend** (Actions > Backend > Run workflow). L'étape « Set Jèko secrets » doit
   afficher « Jèko configuré. ».
4. Faire un vrai paiement d'un petit montant (Jèko n'a pas de bac à sable), vérifier que la commande passe
   « Payé », puis la rembourser depuis le Dashboard Jèko si besoin.

Il n'y a plus de mode test en production : sans prestataire configuré, le paiement échoue
(« Le paiement en ligne n'est pas disponible pour l'instant ») et la commande est annulée.

## Fonctionnement (code)

- `supabase/functions/_shared/payments.ts`, `JekoProvider` :
  - `POST /partner_api/payment_requests` (type `redirect`, montant en centimes, une référence
    `RF-<COMMANDE>-<4 caractères>` par tentative : Jèko refuse les références en double) ;
  - retour sur `https://refripe.expo.app/commande/<ref>?payment=success|error` ;
  - webhook `TRANSACTION_COMPLETED` signé (`Jeko-Signature`, HMAC-SHA256 hexadécimal du corps brut).
- `payment-webhook` retrouve la commande par l'id de la demande ou la référence, **revérifie le statut
  auprès de Jèko** (`GET /partner_api/payment_requests/{id}`) avant de confirmer, puis applique le montant
  enregistré à la création.
- Un paiement échoué n'envoie pas de webhook : au retour sur la commande, l'app redemande l'état à
  `payment-init`, qui interroge Jèko (payé : confirmé ; échoué : nouvelle session au prochain essai).
  Sans retour, l'annulation automatique des commandes impayées libère l'article.
- Sans les quatre secrets Jèko, le mode réel garde Wave / Orange Money en direct.
