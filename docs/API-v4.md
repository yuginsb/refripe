# ReFripe v4 — contrat backend ↔ app Expo

Ce fichier fixe ce que la migration `supabase/migrations/20261205000001_v4.sql` ajoute, et ce que les
fichiers `app/src/api/supabase/*.ts` appellent. Les deux côtés suivent ce contrat à la lettre ; tout
écart se corrige ici d'abord.

Les règles v3 (`docs/BACKEND.md` §9) restent valables : réservation, code de remise, séquestre, avis,
blocage, signalement, suppression de compte, paiement en mode `sandbox`.

## Réglages : `public.app_settings`

```sql
create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  description text not null default '',
  updated_at  timestamptz not null default now()
);
```

- RLS : `select` pour `anon` et `authenticated` ; aucune policy d'écriture (Table Editor / service_role).
- Valeurs de départ : `commission_rate` 0.10, `min_photos` 2, `max_photos` 8, `escrow_hours` 72,
  `reservation_hours` 2, `delivery_fee_hand` 0, `delivery_fee_relay` 1000, `delivery_fee_courier` 2500.
- `private.setting_num(key text) returns numeric` : lecture typée (erreur si clé absente).
- `public.app_config() returns jsonb` (stable, security definer, `anon` + `authenticated`) :
  `{ "commission_rate": 0.1, "min_photos": 2, "max_photos": 8, "escrow_hours": 72, "reservation_hours": 2,
     "delivery_fees": { "main_propre": 0, "relais": 1000, "yango": 2500 } }`
- `private.delivery_fee(method)` lit désormais les réglages. Les durées de séquestre et de réservation
  aussi (là où v1–v3 avaient 72 h / 2 h en dur).

## Commission (frais vendeur)

- Colonnes ajoutées à `orders` : `commission_rate numeric(5,4) not null`, `commission_amount integer not null`,
  `seller_net integer not null`. Remplies par un trigger `before insert` à partir de `commission_rate`.
- Règle (identique côté app, `app/src/lib/money.ts`) : `commission = floor(item_price × rate + 0.5)`,
  `seller_net = item_price − commission`. Calculée sur le prix final (offre acceptée comprise).
- La livraison n'entre pas dans la commission ; l'acheteuse paie `item_price + delivery_fee`.
- Les versements (`payouts` / montants affichés à la vendeuse) utilisent `seller_net`.

> Décembre 2026 : commission à 5 % et frais de protection acheteur (3 %, 150 FCFA minimum) ; l'acheteuse paie
> `item_price + delivery_fee + buyer_fee`. Parrainage et nouvelles RPC : voir `docs/PARRAINAGE.md`.

## Annonces

- `listings.defect_level public.defect_level not null default 'none'`,
  type `create type public.defect_level as enum ('none', 'minor', 'visible')`.
  Si `defect_level <> 'none'`, `defect_comment` est obligatoire (≥ 3 caractères).
- Photos : trigger `before insert or update of photos, status` sur `listings` : si `status = 'active'`,
  `cardinality(photos)` doit être entre `min_photos` et `max_photos` → sinon erreur
  `photos_count: 2 photos minimum`.
- `listings_public` (vue) expose aussi `defect_level`, `item_type`, `size_value`.

## Recherche et filtres

Paramètres communs (tous optionnels, `null` = pas de filtre) :
`p_query text, p_gender public.gender, p_item_types public.item_type[], p_sizes text[], p_districts text[],
 p_price_max integer, p_conditions public.item_condition[], p_negotiable_only boolean`.

- `public.search_listings(<communs>, p_sort text default 'recent', p_limit int default 40, p_offset int default 0)
  returns setof public.listings_public` — annonces `active` (et `reserved`), hors les miennes et celles des
  membres bloqués (dans les deux sens). `p_query` : insensible aux accents et à la casse (`unaccent`), sur
  titre, marque, couleur et description ; les synonymes `wax, pagne, bazin, boubou, tissu, basket(s)` élargissent
  aux types correspondants (table `private.search_synonyms(word text, item_type item_type)`).
  `p_sort` : `recent | price_asc | price_desc | popular`.
- `public.search_facets(<communs>) returns jsonb` :
  `{ "total": 12, "item_types": {"robe": 4, …}, "sizes": {"M": 3, "42": 1, …}, "districts": {"Cocody": 5, …},
     "conditions": {"very_good": 6, …} }` — chaque dimension est comptée avec tous les AUTRES filtres
  appliqués (le compteur d'une puce indique ce qu'on obtiendrait en la cochant en plus).

## Litiges

- `create type public.dispute_reason as enum ('not_received', 'not_as_described', 'damaged', 'other')`.
- Table `public.disputes (order_id uuid primary key references orders, reason dispute_reason not null,
  details text not null default '', photos text[] not null default '{}' check (cardinality(photos) <= 3),
  opened_by uuid not null, opened_at timestamptz not null default now(), resolved_at timestamptz,
  resolution text)`. RLS : lecture par l'acheteuse et la vendeuse de la commande.
- `public.open_dispute(p_order_id uuid, p_reason dispute_reason, p_details text default '', p_photos text[] default '{}')
  returns public.orders` — acheteuse seulement, statut `DELIVERED` ou `BUYER_VALIDATION`, avant
  `escrow_release_at` ; passe la commande en `DISPUTED` (le versement automatique ne part plus).
  Photos : chemins dans le bucket `dispute-photos` (`<uid>/<order>/<n>.jpg`, privé, lecture par les deux parties).
- La commande lue par l'app inclut le litige : `orders` + `disputes` (jointure côté client).

## Statistiques vendeuse

- `public.my_listing_stats() returns table (listing_id uuid, title text, photo text, price int,
  status listing_status, days_online int, views int, favorites int, conversations int, offers int, tip text)`
  — mes annonces non retirées, les plus récentes d'abord. `tip` (règles simples, une seule, ou `null`) :
  1. vues ≥ 30 et aucune offre ni conversation → « Beaucoup de vues, aucune offre : baisse de 10 % ou ajoute des photos. »
  2. moins de 3 photos → « Ajoute des photos : face, dos et détail. »
  3. en ligne depuis ≥ 7 jours et vues < 10 → « Peu de vues : change la photo principale ou le titre. »
  4. favoris ≥ 5 et aucune offre → « Des favoris mais pas d'offre : propose un petit prix aux intéressées. »
- `public.seller_summary() returns jsonb` :
  `{ "active_listings": 4, "sales_this_month": 2, "net_revenue_this_month": 8100,
     "median_days_to_first_sale": 3.5, "sell_through_rate": 0.4 }` (taux sur les annonces publiées
  il y a 30 jours ou plus ; `null` si pas assez de données). Revenus nets = somme des `seller_net` des
  commandes `COMPLETED` du mois.

## Comptes (connexion e-mail, Google, Apple)

- `public.complete_signup(p_username text, p_first_name text, p_city text, p_district text, p_is_adult boolean)
  returns public.profiles` fonctionne pour tout utilisateur authentifié (e-mail, Google, Apple), téléphone
  non requis. `profiles.phone` reste nullable.
- `public.set_payment_phone(p_phone text) returns void` : numéro Wave / Orange Money (format
  `+225XXXXXXXXXX` ou `+221XXXXXXXXX`), demandé au premier paiement. `public.has_payment_phone() returns boolean`.
- `create_order` ne demande plus le téléphone ; `payment-init` renvoie `masked_phone = null` s'il manque
  (mode sandbox : accepté).
- `supabase/config.toml` : `[auth.email] enable_signup = true`, OTP à 6 chiffres, `site_url = "https://refripe.expo.app"`,
  `additional_redirect_urls = ["https://refripe.expo.app/**", "refripe://**"]`, Google activé
  (`env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)` / `…_SECRET`), Apple activé (client id du bundle).

## Ce que l'app lit directement (RLS)

- `listings_public`, `profiles` (vue publique existante), `wishlist`, `offer_threads` + `offer_rounds`,
  `orders` (+ `disputes`), `order_events`, `conversations` + `messages` (realtime sur `messages`),
  `notifications`, `reviews`, `blocks`.
- Écrit directement : `listings` (insert / update de mes annonces), `wishlist`, `messages`, `preferences`,
  `reports`, `blocks`. Tout le reste passe par les RPC (`make_offer`, `respond_offer`, `create_order`,
  `advance_order`, `confirm_handoff`, `open_dispute`, `submit_review`, `record_view`, `delete_account`, …)
  et par les fonctions `payment-init` / `delete-account`.
