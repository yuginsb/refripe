# ReFripe — backend Supabase

Postgres + RLS + RPC `security definer`, Storage, pg_cron et deux Edge Functions (Deno) pour le paiement en séquestre Wave / Orange Money.
L'app iOS passe exclusivement par `SupabaseRepository` (`ReFripe/Data/Supabase/`), qui implémente le protocole `Repository` du contrat. Sans clés Supabase, `makeRepository()` renvoie `DemoRepository`.

```
supabase/
  config.toml                         config locale (supabase start), OTP de test, verify_jwt des fonctions
  migrations/
    20261011000001_schema.sql         enums, tables, index, vues listings_public / my_conversations
    20261011000002_rls.sql            RLS + privilèges par table/colonne
    20261011000003_functions.sql      helpers (schéma private), machine à états, RPC
    20261011000004_triggers.sql       compteurs, baisse de prix, notifications, journal des commandes
    20261011000005_storage.sql        bucket listing-photos + policies
    20261011000006_cron.sql           pg_cron : séquestre 72 h, impayés, offres 48 h, drops, séries
    20261103000001_v3.sql             v3 : réservation, code de remise, avis, blocage, suppression (§ 9)
    20261205000001_v4.sql             v4 : réglages, commission, recherche, litiges, stats, comptes (§ 10)
    20261212000004_fees_and_referral.sql  frais de protection, commission 5 %, parrainage (docs/PARRAINAGE.md)
  functions/
    _shared/{http,payments,supabase}.ts   PaymentProvider (sandbox, Wave, Orange Money), HMAC
    payment-init/index.ts             création de la session de paiement (JWT requis)
    payment-webhook/index.ts          notifications prestataires (signature, idempotent)
    delete-account/index.ts           suppression de compte (v3)
    .env.example                      variables des fonctions
  seed.sql                            6 profils, 9 annonces, commandes/offres/messages de démo
  templates/*.html                    e-mails OTP (code à 6 chiffres, v4)
  tests/                              stubs Supabase + scénario SQL v4 + run_local.sh (§ 10)
```

Toutes les règles métier vivent en SQL. Les montants sont des `integer` en FCFA (XOF n'a pas de centimes).

---

## 1. Schéma

Les enums Postgres reprennent exactement les `rawValue` Swift : `main_propre`, `orange_money`, `new_with_tags`, `PAYMENT_PENDING`, `counter_offer`, etc.

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1"
    PROFILES ||--o| PREFERENCES : "a"
    PROFILES ||--o{ LISTINGS : "vend"
    LISTINGS ||--o{ LISTING_VIEWS : "vues"
    PROFILES ||--o{ WISHLIST : "aime"
    LISTINGS ||--o{ WISHLIST : ""
    PROFILES ||--o{ SWIPES : "swipe"
    LISTINGS ||--o{ SWIPES : ""
    LISTINGS ||--o{ OFFER_THREADS : "négociée"
    OFFER_THREADS ||--|{ OFFER_ROUNDS : "tours"
    LISTINGS ||--o{ ORDERS : "commandée"
    OFFER_THREADS |o--o{ ORDERS : "prix négocié"
    ORDERS ||--|{ ORDER_EVENTS : "historique"
    ORDERS ||--o{ PAYMENTS : "sessions"
    ORDERS |o--o{ PAYMENT_EVENTS : "webhooks"
    PROFILES ||--o{ CONVERSATIONS : "user_a / user_b"
    LISTINGS |o--o{ CONVERSATIONS : "contexte"
    CONVERSATIONS ||--o{ MESSAGES : ""
    PROFILES ||--o{ NOTIFICATIONS : "reçoit"
    PROFILES |o--o{ DROPS : "mise en avant"

    PROFILES {
        uuid id PK "= auth.users.id"
        text username UK "insensible à la casse"
        text first_name
        text city "Abidjan | Dakar"
        text district
        text avatar_url
        bool verified
        float rating
        int sales_count
        int response_time_minutes "moyenne glissante"
        text phone "service_role uniquement"
        timestamptz created_at "memberSince"
    }
    PREFERENCES {
        uuid user_id PK
        gender_arr categories
        jsonb sizes "{haut:M, pantalon:38, ...}"
        text_arr brands
        bool is_adult_confirmed
        bool onboarding_completed
        int streak_days
        timestamptz last_active_day
    }
    LISTINGS {
        uuid id PK
        uuid seller_id FK
        text title
        int price
        int old_price "posé par trigger"
        size_type size_type
        text size_value "M, 42, 4 ans"
        text size_label "Taille M"
        gender gender
        item_condition condition
        text_arr photos "chemins storage"
        int views_count
        int favorites_count
        bool negotiable
        int min_offer "PRIVÉ"
        delivery_method_arr delivery_methods
        listing_status status
    }
    OFFER_THREADS {
        uuid id PK
        uuid listing_id FK
        uuid buyer_id FK
        uuid seller_id FK
        offer_status status
    }
    OFFER_ROUNDS {
        uuid id PK
        uuid thread_id FK
        offer_party party "OfferRound.by"
        int amount
        offer_action action
    }
    ORDERS {
        uuid id PK
        uuid listing_id FK
        uuid buyer_id FK
        uuid seller_id FK
        text listing_title "instantané"
        text listing_photo
        text buyer_name
        int item_price
        int delivery_fee
        delivery_method delivery
        payment_method payment
        order_status status
        timestamptz delivered_at "départ des 72 h"
    }
    ORDER_EVENTS {
        bigint id PK
        uuid order_id FK
        order_status status
        text actor "buyer | seller | system"
    }
    PAYMENTS {
        uuid id PK
        uuid order_id FK
        text provider
        int amount
        payment_state state
        text session_id
        text checkout_url
        text notif_token
    }
    CONVERSATIONS {
        uuid id PK
        uuid listing_id FK
        uuid user_a "user_a < user_b"
        uuid user_b
        text last_message
        int unread_a
        int unread_b
    }
    MESSAGES {
        uuid id PK
        uuid conversation_id FK
        uuid sender_id FK
        text text
    }
    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        notification_kind kind
        text title
        text body
        bool read
    }
    DROPS {
        uuid id PK
        timestamptz starts_at UK
        text title
    }
```

Vues :

| Vue | Rôle |
|---|---|
| `listings_public` | Catalogue : toutes les colonnes de `listings` **sauf `min_offer`**, annonces non retirées. Vue « definer » (propriétaire `postgres`) : c'est la seule porte d'entrée publique sur les annonces. Le linter Supabase la signale (`security_definer_view`) : c'est voulu. |
| `my_conversations` | `security_invoker` : conversations de l'utilisatrice avec `other_user_id` et `unread_count` calculés depuis `auth.uid()`. |

---

## 2. Machine à états des commandes

```mermaid
stateDiagram-v2
    [*] --> PAYMENT_PENDING : create_order (acheteuse)
    PAYMENT_PENDING --> PAID : webhook / sandbox (system)
    PAID --> AWAITING_SHIPMENT : automatique
    PAYMENT_PENDING --> CANCELLED : acheteuse, vendeuse, cron 30 min, paiement échoué
    PAID --> CANCELLED : acheteuse, vendeuse, system
    AWAITING_SHIPMENT --> CANCELLED : acheteuse, vendeuse, system
    AWAITING_SHIPMENT --> SHIPPED : vendeuse
    SHIPPED --> DELIVERED : vendeuse ou acheteuse
    SHIPPED --> DISPUTED : acheteuse
    DELIVERED --> BUYER_VALIDATION : automatique
    BUYER_VALIDATION --> COMPLETED : acheteuse, ou cron après 72 h
    DELIVERED --> COMPLETED : acheteuse, cron
    BUYER_VALIDATION --> DISPUTED : acheteuse
    BUYER_VALIDATION --> RETURN_PENDING : acheteuse
    DELIVERED --> DISPUTED : acheteuse
    DELIVERED --> RETURN_PENDING : acheteuse
    RETURN_PENDING --> REFUNDED : vendeuse (retour reçu), system
    RETURN_PENDING --> DISPUTED : l'une ou l'autre
    DISPUTED --> COMPLETED : médiation (system)
    DISPUTED --> REFUNDED : médiation (system)
    COMPLETED --> [*]
    CANCELLED --> [*]
    REFUNDED --> [*]
```

- Une seule fonction fait les transitions : `private.transition_order(order, status, actor)`. Le rôle est déduit de `auth.uid()` dans `advance_order`. `system` est réservé au webhook, aux crons et à la médiation (service_role).
- Le trigger `orders_after_status_change` écrit `order_events` (avec l'acteur) et notifie l'autre partie (`order_update`). Les états enchaînés automatiquement (`PAID`, `DELIVERED`) ne notifient pas.
- Effets de bord :
  - `create_order` passe l'annonce en `reserved` ;
  - `COMPLETED` la passe en `sold` et fait `sales_count + 1` chez la vendeuse ;
  - `CANCELLED`, ou `REFUNDED` après un retour, la remet en `active` ;
  - `REFUNDED` après un litige la passe en `removed`.
- `create_order` : prix = montant accepté du fil d'offre de l'acheteuse s'il existe (plafonné au prix), frais = `private.delivery_fee()` (miroir de `DeliveryMethod.fee` : relais 1 000, main propre 0, Yango 2 500), mode de livraison obligatoirement proposé par l'annonce. Un index unique interdit deux commandes « vivantes » sur la même annonce.

### Négociation

- `make_offer` (acheteuse) vérifie : annonce active et négociable, pas la sienne, `0 < montant < prix`, 3 offres max (`offer_limit_reached` → `RepositoryError.offerLimitReached`), une offre à la fois, et chaque offre doit dépasser la précédente. Une offre supérieure ou égale à la contre-offre en cours vaut acceptation de cette contre-offre. Un refus de la vendeuse (ou une expiration) clôt le fil (`offer_refused`) ; l'article reste achetable au prix affiché.
- `respond_offer` (vendeuse uniquement) : `accept`, `refuse`, ou `counter` avec un montant strictement compris entre la dernière offre et le prix. Pas de contre-offre après la 3e offre.
- L'article reste achetable au prix affiché par n'importe qui pendant la négociation. Les fils sans réponse depuis 48 h expirent (cron).
- `min_offer` reste un repère privé pour la vendeuse : le serveur ne refuse pas automatiquement les offres en dessous, pour ne pas révéler le plancher par tâtonnement.

---

## 3. Sécurité : RLS et privilèges

RLS est activée sur **toutes** les tables. Les privilèges Supabase par défaut sont révoqués, puis accordés au plus juste (par colonne quand c'est utile).

| Table | Lecture | Écriture directe |
|---|---|---|
| `profiles` | tout le monde, **sans `phone`** (privilèges par colonne) | sa ligne : `username, first_name, city, district, avatar_url`. Création via `complete_signup` |
| `preferences` | les siennes | les siennes |
| `listings` | **la vendeuse seulement** (avec `min_offer`) | insertion par la vendeuse avec des photos de son propre dossier storage. Mise à jour des colonnes éditoriales et du prix, seulement si l'annonce est `active`. `status`, `views_count`, `favorites_count` et `old_price` ne sont jamais modifiables par le client |
| `listings_public` | tout le monde (sans `min_offer`) | — |
| `listing_views` | — | via `record_view` |
| `wishlist`, `swipes` | les siennes | les siennes |
| `offer_threads`, `offer_rounds` | acheteuse et vendeuse du fil | via `make_offer` / `respond_offer` |
| `orders`, `order_events` | acheteuse et vendeuse | via `create_order` / `advance_order` |
| `payments`, `payment_events` | service_role | service_role |
| `conversations` / `my_conversations` | participantes | via `get_or_create_conversation` |
| `messages` | participantes | insertion par une participante, `sender_id = auth.uid()` |
| `notifications` | les siennes | colonne `read` uniquement |
| `drops` | tout le monde | — |
| `storage.objects` (`listing-photos`) | public | dossier `<auth.uid()>/…` uniquement |

RPC : toutes en `security definer`, avec `set search_path = ''` et noms qualifiés. Elles commencent par `private.require_uid()`. `EXECUTE` est révoqué de `PUBLIC` et `anon`, puis accordé à `authenticated` fonction par fonction. `confirm_payment` et `fail_payment` sont réservées à `service_role`. Les helpers internes vivent dans le schéma `private`, non exposé par PostgREST.

Erreurs : `raise exception '<message FR>' using hint = '<code>'`. `SupabaseRepository` traduit `hint`/`code` en `RepositoryError` (`offer_limit_reached`, `not_authenticated`, `not_found`) et affiche sinon le message tel quel.

---

## 4. RPC exposées

| RPC | Appelée par |
|---|---|
| `complete_signup(p_username, p_first_name, p_city, p_district, p_is_adult)` → profil | `completeSignup` |
| `record_view(p_listing_id)` (dédoublonnée 30 min, jamais la vendeuse) | `recordView` |
| `swipe_deck(p_limit)` → lignes `listings_public` non swipées, catégories préférées d'abord | `swipeDeck` |
| `next_drop()` → `timestamptz` | `nextDropDate` |
| `make_offer(p_listing_id, p_amount)` → thread id | `makeOffer` |
| `respond_offer(p_thread_id, p_action, p_amount)` → thread id | `respondToOffer` |
| `create_order(p_listing_id, p_delivery, p_payment)` → order id | `createOrder` (puis Edge Function `payment-init`) |
| `advance_order(p_order_id, p_status)` | `advanceOrder` |
| `get_or_create_conversation(p_other_user, p_listing_id)` | `conversation(withUser:listingId:)` |
| `mark_conversation_read(p_conversation_id)` (remet aussi les notifications `message` à lu) | `markConversationRead` |
| `seller_stats()` → objet aux clés de `SellerStats` | `sellerStats` |
| `seller_recommendations()` → tableau de `SellerRecommendation` (max 4) | `recommendations` |

`seller_stats` compare le mois en cours (à date) au mois précédent (UTC = heure d'Abidjan et de Dakar). Les vues de la semaine vont du lundi au dimanche. Objectif mensuel = +20 % sur le CA du mois dernier, arrondi à 5 000 FCFA, minimum 50 000. Paliers mensuels : Bronze < 3 ventes, Argent 3–6, Or 7–14, Platine ≥ 15.

`seller_recommendations` applique des règles inspirées de la maquette :
1. commande payée à expédier ;
2. ≥ 50 vues et aucune vente après 14 jours → baisse de prix suggérée (−10 %, arrondie au pas d'offre) ;
3. moins de 4 photos ;
4. article le plus vu → partage WhatsApp ;
5. temps de réponse (≤ 15 min : bravo, > 1 h : conseil) ;
6. aucune annonce active.

## 5. Triggers et tâches planifiées

| Événement | Effet |
|---|---|
| Baisse de `listings.price` | `old_price` = prix précédent (cumulé), `min_offer` annulé s'il dépasse le nouveau prix, notification `price_drop` à chaque personne qui a l'article en envie |
| Nouvelle annonce | ville/quartier copiés du profil, notification `new_in_size` aux personnes dont `preferences.categories` contient le genre **et** `sizes[size_type] = size_value` |
| Nouveau tour d'offre | notification `counter_offer` à l'autre partie (contre-offre, acceptation, refus, nouvelle offre) |
| Nouveau message | `last_message`, `unread_*` +1 pour la destinataire, notification `message` (une seule non lue par conversation, rafraîchie), temps de réponse moyen de l'expéditrice |
| Changement de statut de commande | `order_events` + notification `order_update` |
| Wishlist | `favorites_count` ± 1 |

| Job pg_cron | Fréquence |
|---|---|
| `refripe-release-escrow` : DELIVERED/BUYER_VALIDATION depuis 72 h → COMPLETED | 15 min |
| `refripe-cancel-unpaid-orders` : PAYMENT_PENDING depuis 30 min → CANCELLED | 5 min |
| `refripe-expire-offers` : fils `pending` sans réponse depuis 48 h, ou article plus en vente → `expired` | 30 min |
| `refripe-rotate-drop` : garantit un prochain drop (12:00 et 19:00 UTC) et met en avant la vendeuse la plus active de la semaine | 10 min |
| `refripe-streak-reminders` : rappel « Série de N jours » | 17:00 UTC |

---

## 6. Paiement (Edge Functions)

```
App ──create_order (RPC)──▶ Postgres : commande PAYMENT_PENDING, annonce reserved
App ──payment-init {order_id} + JWT──▶ Edge Function
        ├─ sandbox : confirm_payment() immédiat → PAID → AWAITING_SHIPMENT
        └─ live    : session Wave / Orange Money → checkout_url (ouverte par l'app)
Wave / OM ──POST payment-webhook?provider=…──▶ vérification signature → payment_events (idempotence)
        └─ confirm_payment() / fail_payment() (service_role)
```

- `PaymentProvider` (`_shared/payments.ts`) a trois implémentations :
  - `SandboxProvider` : confirmation automatique, webhook signé `x-refripe-signature: t=…,v1=HMAC` ;
  - `WaveProvider` : API Checkout, webhook `Wave-Signature: t=…,v1=…` en HMAC-SHA256 ;
  - `OrangeMoneyProvider` : Web Pay, vérification du `notif_token`.
- Les `TODO(Wave)` et `TODO(Orange Money)` marquent ce qui doit être validé avec les contrats marchands : champs exacts, signature des requêtes, Orange Money Sénégal (API Sonatel), IP sources.
- `confirm_payment` est idempotent. Elle vérifie que le montant est égal à `item_price + delivery_fee`. Un paiement reçu après l'annulation automatique (30 min) est journalisé pour remboursement manuel.
- Si `payment-init` échoue, l'app annule la commande, ce qui libère l'annonce.

Tester le webhook sandbox à la main (avec `SANDBOX_AUTO_CONFIRM=false`) :

```bash
BODY='{"id":"evt_test_1","order_id":"<uuid>","status":"succeeded","amount":5500}'
T=$(date +%s)
SIG=$(printf '%s%s' "$T" "$BODY" | openssl dgst -sha256 -hmac "$SANDBOX_WEBHOOK_SECRET" | sed 's/^.* //')
curl -X POST "$SUPABASE_URL/functions/v1/payment-webhook?provider=sandbox" \
  -H "x-refripe-signature: t=$T,v1=$SIG" -H 'Content-Type: application/json' -d "$BODY"
```

---

## 7. Déploiement

Prérequis : Supabase CLI ≥ 2.x, Docker pour le local.

### En local

```bash
supabase start                      # applique migrations + seed.sql
cp supabase/functions/.env.example supabase/functions/.env
supabase functions serve --env-file supabase/functions/.env
```

Connexion locale par SMS sans fournisseur : numéros du seed et code `123456` (voir `[auth.sms.test_otp]`). Par exemple `+2250700000001` pour Awa_Style225.

### Projet hébergé

```bash
supabase login
supabase link --project-ref <ref>   # Settings → General → Reference ID
supabase db push                    # applique supabase/migrations (pas le seed)

supabase secrets set PAYMENT_MODE=sandbox SANDBOX_WEBHOOK_SECRET=$(openssl rand -hex 32)
# en live :
supabase secrets set PAYMENT_MODE=live WAVE_API_KEY=… WAVE_WEBHOOK_SECRET=… \
  OM_CLIENT_ID=… OM_CLIENT_SECRET=… OM_MERCHANT_KEY=… OM_COUNTRY=ci

supabase functions deploy payment-init
supabase functions deploy payment-webhook --no-verify-jwt
```

- `major_version` dans `config.toml` doit correspondre à la version Postgres du projet (17 par défaut). Les fonctions utilisent `date_trunc(…, 'UTC')`, qui demande Postgres ≥ 14.
- pg_cron : si `create extension pg_cron` est refusé, active l'extension dans Database → Extensions, puis relance `supabase db push`. Vérifie les jobs avec `select * from cron.job;`.
- URL des webhooks à déclarer chez les prestataires : `https://<ref>.supabase.co/functions/v1/payment-webhook?provider=wave` (Wave Business → Développeurs → Webhooks). Pour Orange Money, l'URL est transmise automatiquement dans `notif_url`.
- Après la mise en production, garde `seed.sql` pour le local uniquement.

### Authentification (dashboard Supabase)

**OTP par SMS** : Authentication → Sign In / Providers → **Phone**.
1. Active « Enable Phone provider » et « Enable phone confirmations ».
2. Choisis un fournisseur : Twilio (ou Twilio Verify), MessageBird, Vonage ou Textlocal. Twilio et Vonage couvrent la Côte d'Ivoire (+225) et le Sénégal (+221). Pense à un Sender ID alphanumérique « ReFripe » s'il est autorisé dans le pays.
3. Renseigne les identifiants (ex. Twilio : Account SID, Auth Token, Message Service SID).
4. Modèle du message : `Ton code ReFripe : {{ .Code }}`. Longueur d'OTP : 6, expiration : 300 s.
5. Authentication → Rate Limits : ajuste les envois de SMS par heure.

L'app envoie les numéros au format E.164 (`+2250700000001`).

**Sign in with Apple** (natif, `signInWithIdToken`) :
1. Apple Developer → Identifiers → l'App ID `dev.eugenebessan.refripe` : coche « Sign In with Apple ». L'entitlement est déjà dans `project.yml`.
2. Supabase → Authentication → Sign In / Providers → **Apple** → Enable.
3. Dans « Client IDs », ajoute le Bundle ID `dev.eugenebessan.refripe`. Pour le flux natif iOS, pas besoin de Services ID ni de clé secrète. Ils ne servent qu'au flux web OAuth.
4. Côté app, la vue d'onboarding transmet l'`idToken` et le **nonce brut** à `signInWithApple(idToken:nonce:)`. Apple reçoit le SHA-256 du nonce.

### Clés côté app : `Config/Secrets.local.xcconfig`

Ce fichier est ignoré par git et inclus par `Config/Secrets.xcconfig`. Crée-le avec :

```
SUPABASE_URL = https:/$()/<ref>.supabase.co
SUPABASE_ANON_KEY = eyJhbGciOi…   // Settings → API → anon public (ou clé « publishable »)
```

Le `/$()/` est nécessaire car `//` commence un commentaire dans un xcconfig. En local : `SUPABASE_URL = http:/$()/127.0.0.1:54321` et la clé `anon` affichée par `supabase start` (sur un appareil physique, remplace 127.0.0.1 par l'IP du Mac et autorise HTTP via ATS).

Ensuite : `xcodegen generate`, puis build. `AppConfig` lit ces valeurs dans Info.plist. Vides ou absentes, l'app démarre en mode démo.

**Ne mets jamais la clé `service_role` dans l'app.**

---

## 8. Correspondance avec le contrat Swift

- `OfferRound.by` est stocké dans la colonne `offer_rounds.party`, car `by` est un mot réservé gênant en PL/pgSQL.
- `Listing.views` correspond à `views_count`. `ListingDraft.sizeValue` est stocké dans `size_value` (sert à l'alerte `new_in_size`) et `sizeLabel` est calculé via `SizeType.displayLabel(for:)`.
- `ListingPhoto` : `photos` contient des chemins storage (`<uid>/<listing>/<n>.jpg`), convertis en URL publiques. Les URL absolues, utilisées par le seed, sont acceptées telles quelles.
- `UserPreferences.sizes` (`[SizeType: String]`) est stocké en `jsonb` avec des clés texte. JSONEncoder encoderait sinon le dictionnaire en tableau.
- `swipeDeck(preferences:)` ignore le paramètre : les préférences sont lues côté serveur.
- `UserProfile.rating` n'est alimenté par aucune RPC (il n'y a pas d'avis dans le protocole). La valeur vient du seed ou d'une mise à jour admin.

## 9. v3 (migration `20261103000001_v3.sql`)

Règles : `docs/DESIGN-v3.md`. Validée sur PostgreSQL 16 (schémas `auth` / `storage` simulés) : migrations 1→7 appliquées, scénario complet offre → réservation → paiement → expédition → code → avis → blocage → suppression de compte.

### Schéma

| Objet | Ajout |
|---|---|
| `item_type` (enum) | `robe, pagne, ensemble, haut, chemise, pantalon, jean, jupe, chaussures, sac, accessoire, autre` = `ItemType` |
| `listings` | `item_type` (défaut `autre`, index partiel), `reserved_until`, `reserved_for` (réservation 2 h) |
| `listings_public` | + `item_type`, `reserved_until`/`reserved_for` (nuls une fois expirés) ; masque les annonces des membres bloqués (dans les deux sens). Toujours sans `min_offer`. |
| `profiles` | `review_count` (lisible par tous), `deleted_at` ; la FK vers `auth.users` est supprimée (profil « pierre tombale » après suppression) |
| `orders` | `handoff_code` (4 chiffres, **jamais lisible via la table** : SELECT par colonnes sans elle), `handoff_attempts`, `escrow_release_at`, `payment_reference` |
| `messages` | `photo_url` (bucket `chat-photos`), texte vide autorisé si photo |
| `reviews` | 1 par commande ; lecture publique ; écriture via `submit_review` ; trigger → `profiles.rating` (moyenne) et `review_count` |
| `reports` | `report_reason` (enum = `ReportReason`) ; insert/lecture de ses propres signalements ; modération via service_role |
| `blocks` | `(blocker_id, blocked_id)` ; RLS personnelle ; `private.is_blocked(a, b)` (exécutable par authenticated) filtre `my_conversations` et refuse l'insert de messages |
| `notification_kind` | + `offer_received`, `offer_accepted`, `offer_refused`, `new_sale` |
| Storage | bucket public `chat-photos` (`<uid>/<conversation>/<uuid>.jpg`, écriture dans son dossier) |

### Règles côté base

- **Réservation 2 h** : trigger sur `offer_threads` (passage à `accepted`, par `respond_offer` ou par l'acceptation d'une contre-offre dans `make_offer`) → `reserved_until = now() + 2 h`, `reserved_for = buyer`. Refusé si déjà réservé pour une autre (`listing_reserved`). Trigger BEFORE INSERT sur `orders` : `create_order` refusé aux autres (« Réservé pour une autre acheteuse jusqu'à HH:MM ») et entre membres bloqués. La réservation n'est pas consommée par la commande : si l'acheteuse annule (changement de moyen de paiement) elle peut recommander jusqu'à l'échéance.
- **Code de remise** : `private.transition_order` (remplacée) génère `handoff_code` au passage `SHIPPED` (pgcrypto) et fixe `escrow_release_at = +72 h` à `DELIVERED`. `SHIPPED → DELIVERED` n'est plus permis à la vendeuse (`handoff_code_required`) : acheteuse ou `system` uniquement.
- `release_escrow` (cron) utilise `escrow_release_at`.
- `confirm_payment` renseigne `payment_reference` (référence prestataire).
- Notifications : `offer_received` (vendeuse, nouvelle offre), `offer_accepted` / `offer_refused` (acheteuse ; `offer_accepted` aussi pour la vendeuse quand sa contre-offre est acceptée), `new_sale` (vendeuse, commande payée). Aperçu « Photo » pour un message photo.

### RPC

| RPC | Rôle |
|---|---|
| `my_handoff_codes(p_order_id uuid default null)` → `(order_id, handoff_code)` | codes de **mes achats** uniquement (acheteuse) |
| `confirm_handoff(p_order_id, p_code)` → `'ok' \| 'wrong_code' \| 'locked'` | vendeuse (ou service_role pour relais / coursier) ; 5 essais max ; pas d'exception sur mauvais code (le compteur doit persister) |
| `submit_review(p_order_id, p_rating, p_comment)` → ligne `reviews` (jsonb) | acheteuse, commande `COMPLETED`, une fois |
| `delete_account()` | refusée si de l'argent est en séquestre ; annule les commandes non payées, supprime/retire les annonces, efface préférences/envies/swipes/blocages/notifications, anonymise le profil (`supprime_xxxx`) et `buyer_name` des commandes |

### Edge Functions

- `payment-init` renvoie en plus `amount`, `method`, `masked_phone` (« 07 07 •• •• 07 », depuis `profiles.phone`) et `ussd_code` (Orange Money, secret optionnel `OM_USSD_CODE`). L'app ne l'appelle plus dans `createOrder` mais dans `startPayment`, puis interroge `order(id:)` toutes les 3 s.
- `delete-account` (nouvelle, `verify_jwt = true`) : RPC `delete_account` avec le JWT de l'utilisatrice → suppression de ses fichiers `listing-photos/<uid>` et `chat-photos/<uid>` → `auth.admin.deleteUser` (service_role, impossible depuis SQL). Déployer : `supabase functions deploy delete-account`.

### Côté Swift (`SupabaseRepository`)

`feed` exclut mes annonces (`seller_id <> moi`) et filtre `item_type`, `size_value` (valeur brute = `ListingFilters.sizes`), `district` ; `orders`/`order` complètent `handoffCode` via `my_handoff_codes` quand je suis l'acheteuse ; `sendPhoto` envoie dans `chat-photos` puis insère le message ; `report`, `block`/`unblock`/`blockedUserIds` passent par les tables (RLS) ; `deleteAccount` appelle `delete-account` puis se déconnecte.

### Mode démo (`DemoRepository`)

Mêmes règles, avec horloge injectable (`DemoRepository(clock:paymentDelay:shipDelay:)`) : paiement `PAID` ~4 s après `startPayment` (plus de paiement automatique à `createOrder`), vendeuse simulée qui expédie un achat ~8 s après paiement (code visible par l'acheteuse), `minOffer` retiré des annonces des autres. Seule différence : la suppression de compte n'y est jamais refusée.

## 10. v4 (migration `20261205000001_v4.sql`)

Contrat exact : `docs/API-v4.md` (app Expo iOS / Android / web). Les règles v3 restent valables.

### Réglages (`public.app_settings`)

| Clé | Défaut | Utilisée par |
|---|---|---|
| `commission_rate` | 0.10 | trigger `orders_set_commission` (taux figé sur chaque commande) |
| `min_photos` / `max_photos` | 2 / 8 | trigger `listings_check_content` (`max_photos` ne peut pas dépasser 8 : contrainte de table) |
| `escrow_hours` | 72 | `transition_order` (`escrow_release_at`), `release_escrow`, textes de notification |
| `reservation_hours` | 2 | trigger `offer_threads_reserve`, notification « Article réservé pour toi N h. » |
| `delivery_fee_hand` / `_relay` / `_courier` | 0 / 1000 / 2500 | `private.delivery_fee` (`main_propre` / `relais` / `yango`) |

Lecture : `select` pour anon + authenticated, aucune écriture côté client (Table Editor ou service_role). `private.setting_num(key)` lève `Réglage manquant : <key>` (hint `setting_missing`). `public.app_config()` (anon) renvoie l'objet du contrat, avec `delivery_fees` indexé par `delivery_method`. Une modification s'applique aux commandes, réservations et remises **suivantes**.

### Commission vendeuse

`orders.commission_rate numeric(5,4)`, `commission_amount`, `seller_net` (lisibles par les deux parties ; `handoff_code` toujours exclu). `commission = floor(item_price × rate + 0.5)`, `seller_net = item_price − commission` (4 500 → 450 / 4 050 ; 4 505 → 451 / 4 054). La livraison n'entre pas dans la commission ; `confirm_payment` attend toujours `item_price + delivery_fee`. Les commandes existantes ont été recalculées à 10 %. Les trois colonnes sont figées après l'insertion (trigger). Montants nets utilisés dans : notification `new_sale` (« Tu recevras X FCFA (frais ReFripe déduits) »), « Fonds libérés » (`seller_net`), `seller_stats.revenue`, `seller_summary.net_revenue_this_month`.

### Annonces

- `defect_level` (`none | minor | visible`, défaut `none`) ; si ≠ `none`, `defect_comment` ≥ 3 caractères (check + message `defect_comment: …`, hint `defect_comment_required`).
- Photos : `photos_count: 2 photos minimum` / `photos_count: 8 photos maximum` (hint `photos_count`, nombres tirés des réglages). Contrôle à l'insertion d'une annonce active, quand `photos` change, ou quand une annonce `sold` / `removed` redevient `active`. Le retour `reserved → active` après une commande annulée n'est pas bloqué (annonces publiées avant la v4 avec une seule photo).
- `listings_public` : + `defect_level` (en fin de liste) ; `item_type` et `size_value` y étaient déjà.
- `seed.sql` : chaque annonce a désormais 2 photos et la remise passe par `confirm_handoff` (le seed v3 appelait encore `advance_order(…, 'DELIVERED')`, refusé depuis la v3).

### Recherche et facettes

- Extension `unaccent` (schéma `extensions`) ; `private.normalize_text(t)` = minuscules sans accents.
- `private.search_synonyms(word, item_type)` : wax → pagne, robe, ensemble ; pagne → pagne ; bazin, boubou → robe, ensemble ; tissu → pagne ; basket(s), sandale → chaussures.
- `search_listings(...)` / `search_facets(...)` (anon + authenticated, security definer) : annonces `active` et `reserved`, sans les miennes ni celles des membres bloqués (via `listings_public`). `p_query` est découpé en mots (≥ 2 caractères) ; **chaque** mot doit apparaître dans titre + marque + couleur + description, ou correspondre au type (nom du type ou synonyme). `null` ou tableau vide = pas de filtre ; tailles et quartiers comparés sans tenir compte de la casse. Tri `recent` (défaut), `price_asc`, `price_desc`, `popular` (`favorites_count × 3 + views_count`), puis `created_at desc`, `id`. `p_limit` borné à 1..100.
- Facettes : chaque dimension est comptée avec tous les autres filtres ; seules les valeurs présentes (> 0) apparaissent, `{}` sinon.

### Litiges

`dispute_reason`, table `disputes` (1 par commande, lecture par l'acheteuse et la vendeuse, écriture uniquement via `open_dispute`, résolution par la médiation : `resolved_at`, `resolution`). `open_dispute(order, reason, details, photos)` : acheteuse, statut `DELIVERED` / `BUYER_VALIDATION`, avant `escrow_release_at`, ≤ 3 photos sous `<uid>/<order_id>/` → commande `DISPUTED` (notifications v3 « Litige ouvert »). Bucket **privé** `dispute-photos` : upload par l'acheteuse dans `<uid>/<order_id>/…` (commande dont elle est l'acheteuse), lecture par les deux parties (URL signées). `release_escrow` ignore toute commande `DISPUTED` ou ayant un litige non résolu.

### Statistiques vendeuse

- `my_listing_stats()` : mes annonces non retirées, les plus récentes d'abord ; `offers` = nombre d'acheteuses ayant fait une offre (`offer_threads`), `conversations` = conversations liées à l'annonce. `tip` (le premier qui s'applique, annonces `active` seulement) selon les 4 règles du contrat.
- `seller_summary()` : ventes et revenus nets = commandes `COMPLETED` dont la clôture (`status_changed_at`) tombe dans le mois en cours (UTC) ; médiane = jours entre la publication et la première commande payée (1 décimale) ; taux d'écoulement = annonces publiées il y a ≥ 30 jours ayant une commande payée / toutes ces annonces (2 décimales) ; `null` sans données.

### Comptes

- `complete_signup` renvoie maintenant la ligne `profiles` (mêmes clés que le jsonb v3, + `phone`, `updated_at`, `deleted_at`) ; aucun téléphone requis (repris de `auth.users.phone` pour les comptes SMS).
- `set_payment_phone(p_phone)` : espaces / points / tirets tolérés, préfixe `00` accepté ; stocké `+225XXXXXXXXXX` ou `+221XXXXXXXXX`, sinon `invalid_phone`. `has_payment_phone()`.
- `create_order` n'a jamais exigé de téléphone ; `payment-init` renvoie `masked_phone: null` sans numéro.
- `config.toml` (local) : e-mail OTP 6 chiffres (gabarits `supabase/templates/*.html` avec `{{ .Token }}`), `site_url = https://refripe.expo.app`, redirections `https://refripe.expo.app/**` et `refripe://**`, Google (`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `_SECRET` dans `supabase/.env`), Apple (`dev.eugenebessan.refripe`). SMS conservé pour l'app Swift et le seed. Projet hébergé : mêmes réglages dans le dashboard (Authentication → Providers / URL Configuration / Email Templates).

### Workflow `Backend` (`.github/workflows/backend.yml`)

Sur push `main` touchant `supabase/**` ou le workflow, et à la demande. Secrets requis : `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `SANDBOX_WEBHOOK_SECRET` (sinon `::error::Missing secrets: …`). Étapes : `supabase/setup-cli@v3.2.0` avec la CLI **2.122.1** (la CLI 3 vise la base locale par défaut) → `supabase link` → `supabase db push --linked --include-all --yes` → `supabase functions deploy payment-init payment-webhook delete-account --use-api` (`verify_jwt` lu dans `config.toml`) → `supabase secrets set PAYMENT_MODE=sandbox SANDBOX_WEBHOOK_SECRET=… APP_URL_SCHEME=refripe`. Pas de `supabase config push` : l'authentification se règle dans le dashboard.

### Tests SQL sans Docker

`supabase/tests/stubs.sql` simule les rôles et les schémas `auth` / `storage` de Supabase ; `supabase/tests/v4_scenario.sql` vérifie la v4 (réglages, commission, photos, recherche, facettes, blocages, litiges, séquestre, stats, comptes) dans une transaction annulée. PostgreSQL 16 avec `pgcrypto`, `unaccent` et `pg_cron` (`shared_preload_libraries = 'pg_cron'`, `cron.database_name = 'refripe'`) :

```bash
PGHOST=/tmp/pg PGPORT=55432 PGUSER=postgres supabase/tests/run_local.sh   # stubs → migrations → seed → scénarios v4, sécurité, parrainage
```
