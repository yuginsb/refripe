-- ReFripe — v4 : réglages (app_settings), commission vendeuse, état/défauts et photos,
-- recherche (unaccent + synonymes) et facettes, litiges, statistiques vendeuse,
-- comptes sans téléphone (e-mail, Google, Apple) + numéro de paiement.
-- Contrat : docs/API-v4.md. Résumé : docs/BACKEND.md § 10.
--
-- Conventions inchangées : fonctions security definer + search_path = '' (tout est
-- qualifié par son schéma), erreurs `raise exception '<message FR>' using hint = '<code>'`.
-- Les nouvelles valeurs d'enum de cette migration (defect_level, dispute_reason) sont des
-- types créés ici : aucun `alter type ... add value`.

-- ===========================================================================
-- 1. Extensions et types
-- ===========================================================================
create extension if not exists unaccent with schema extensions;

create type public.defect_level as enum ('none', 'minor', 'visible');
create type public.dispute_reason as enum ('not_received', 'not_as_described', 'damaged', 'other');

-- ===========================================================================
-- 2. Réglages : public.app_settings
-- Lecture publique (anon + authenticated), aucune écriture côté client :
-- on modifie les valeurs depuis le Table Editor (postgres) ou avec service_role.
-- ===========================================================================
create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  description text not null default '',
  updated_at  timestamptz not null default now()
);

insert into public.app_settings (key, value, description) values
  ('commission_rate',      '0.10', 'Commission ReFripe prélevée sur le prix de l’article (0.10 = 10 %), figée sur chaque commande à sa création'),
  ('min_photos',           '2',    'Nombre minimum de photos pour publier une annonce'),
  ('max_photos',           '8',    'Nombre maximum de photos par annonce (8 au plus : contrainte de la table listings)'),
  ('escrow_hours',         '72',   'Délai de libération automatique du séquestre après la remise (heures)'),
  ('reservation_hours',    '2',    'Durée de réservation d’un article après une offre acceptée (heures)'),
  ('delivery_fee_hand',    '0',    'Frais de livraison en main propre (FCFA)'),
  ('delivery_fee_relay',   '1000', 'Frais de livraison en point relais (FCFA)'),
  ('delivery_fee_courier', '2500', 'Frais de livraison par coursier Yango (FCFA)')
on conflict (key) do nothing;

alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
create policy app_settings_select_all on public.app_settings
  for select to anon, authenticated using (true);

create trigger app_settings_touch before update on public.app_settings
  for each row execute function private.touch_updated_at();

-- Lecture typée d'un réglage numérique (erreur si la clé est absente ou non numérique).
create function private.setting_num(p_key text)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  select s.value into v from public.app_settings s where s.key = p_key;
  if v is null then
    raise exception 'Réglage manquant : %', p_key using hint = 'setting_missing';
  end if;
  return (v #>> '{}')::numeric;
end;
$$;

-- "72", "2.5" (pour les textes de notification)
create function private.hours_text(p_hours numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(trim_scale(p_hours)::text, '.', ',');
$$;

create function public.app_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'commission_rate',   private.setting_num('commission_rate'),
    'min_photos',        private.setting_num('min_photos')::int,
    'max_photos',        private.setting_num('max_photos')::int,
    'escrow_hours',      private.setting_num('escrow_hours'),
    'reservation_hours', private.setting_num('reservation_hours'),
    'delivery_fees', jsonb_build_object(
      'main_propre', private.setting_num('delivery_fee_hand')::int,
      'relais',      private.setting_num('delivery_fee_relay')::int,
      'yango',       private.setting_num('delivery_fee_courier')::int
    )
  );
$$;

-- Frais de livraison : lus dans les réglages (remplace les valeurs en dur de la v1).
create or replace function private.delivery_fee(p_method public.delivery_method)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case p_method
    when 'main_propre' then private.setting_num('delivery_fee_hand')
    when 'relais'      then private.setting_num('delivery_fee_relay')
    when 'yango'       then private.setting_num('delivery_fee_courier')
  end::integer;
$$;

-- ===========================================================================
-- 3. Commission vendeuse (figée sur la commande)
-- commission = floor(item_price × rate + 0.5) ; seller_net = item_price − commission.
-- La livraison n'entre pas dans la commission ; l'acheteuse paie item_price + delivery_fee.
-- ===========================================================================
alter table public.orders
  add column commission_rate   numeric(5,4),
  add column commission_amount integer,
  add column seller_net        integer;

-- Commandes existantes : taux historique 10 %.
update public.orders
   set commission_rate = 0.10,
       commission_amount = floor(item_price * 0.10 + 0.5)::integer,
       seller_net = item_price - floor(item_price * 0.10 + 0.5)::integer;

alter table public.orders
  alter column commission_rate   set not null,
  alter column commission_amount set not null,
  alter column seller_net        set not null,
  add constraint orders_commission_rate check (commission_rate >= 0 and commission_rate < 1),
  add constraint orders_commission_split check (
    commission_amount >= 0 and seller_net >= 0 and commission_amount + seller_net = item_price
  );

create function private.orders_set_commission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.commission_rate := private.setting_num('commission_rate')::numeric(5,4);
  new.commission_amount := floor(new.item_price * new.commission_rate + 0.5)::integer;
  new.seller_net := new.item_price - new.commission_amount;
  return new;
end;
$$;

create trigger orders_set_commission before insert on public.orders
  for each row execute function private.orders_set_commission();

-- Le taux et le partage ne bougent plus après la création.
create function private.orders_freeze_commission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.commission_rate := old.commission_rate;
  new.commission_amount := old.commission_amount;
  new.seller_net := old.seller_net;
  return new;
end;
$$;

create trigger orders_freeze_commission before update of commission_rate, commission_amount, seller_net
  on public.orders
  for each row execute function private.orders_freeze_commission();

-- Lecture par les deux parties (privilèges par colonne depuis la v3 : handoff_code reste exclu).
grant select (commission_rate, commission_amount, seller_net) on public.orders to authenticated;

-- ===========================================================================
-- 4. Annonces : niveau de défaut, nombre de photos
-- ===========================================================================
alter table public.listings
  add column defect_level public.defect_level not null default 'none';
alter table public.listings
  add constraint listings_defect_comment_required check (
    defect_level = 'none' or char_length(btrim(coalesce(defect_comment, ''))) >= 3
  );

grant insert (defect_level) on public.listings to authenticated;
grant update (defect_level) on public.listings to authenticated;

-- Photos (min_photos..max_photos) et commentaire de défaut, avec des messages lisibles.
-- Contrôle à l'insertion d'une annonce active, quand les photos changent, ou quand une
-- annonce vendue / retirée redevient active. Le retour reserved → active (commande annulée)
-- n'est PAS bloqué : les annonces publiées avant la v4 avec une seule photo doivent pouvoir
-- redevenir disponibles.
create function private.listings_check_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_min integer;
  v_max integer;
  v_n integer := coalesce(cardinality(new.photos), 0);
begin
  if new.defect_level <> 'none' and char_length(btrim(coalesce(new.defect_comment, ''))) < 3 then
    raise exception 'defect_comment: décris le défaut (3 caractères minimum).' using hint = 'defect_comment_required';
  end if;

  if new.status <> 'active' then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.photos is not distinct from old.photos
     and old.status in ('active', 'reserved') then
    return new;
  end if;

  v_min := private.setting_num('min_photos')::integer;
  v_max := private.setting_num('max_photos')::integer;
  if v_n < v_min then
    raise exception 'photos_count: % photos minimum', v_min using hint = 'photos_count';
  end if;
  if v_n > v_max then
    raise exception 'photos_count: % photos maximum', v_max using hint = 'photos_count';
  end if;
  return new;
end;
$$;

create trigger listings_check_content
  before insert or update of photos, status, defect_level, defect_comment on public.listings
  for each row execute function private.listings_check_content();

-- Catalogue public : + defect_level (en fin de liste, exigence de create or replace view).
-- Mêmes options que la v3 (security_barrier, vue « definer » propriétaire postgres) ;
-- create or replace conserve les privilèges (select pour anon, authenticated).
create or replace view public.listings_public
with (security_barrier = true) as
select
  l.id, l.seller_id, l.title, l.description, l.price, l.old_price,
  l.size_type, l.size_value, l.size_label, l.gender, l.condition, l.brand, l.color,
  l.tags, l.city, l.district, l.photos, l.defect_comment, l.views_count,
  l.favorites_count, l.is_last_piece, l.negotiable, l.delivery_methods,
  l.status, l.created_at,
  l.item_type,
  case when l.reserved_until > now() then l.reserved_until end as reserved_until,
  case when l.reserved_until > now() then l.reserved_for end as reserved_for,
  l.defect_level
from public.listings l
where l.status <> 'removed'
  and not exists (
    select 1 from public.blocks b
     where (b.blocker_id = (select auth.uid()) and b.blocked_id = l.seller_id)
        or (b.blocker_id = l.seller_id and b.blocked_id = (select auth.uid()))
  );
grant select on public.listings_public to anon, authenticated;

-- ===========================================================================
-- 5. Durées lues dans les réglages (séquestre, réservation) + montants vendeuse nets
-- ===========================================================================

-- Machine à états (v3) : escrow_release_at = now() + escrow_hours.
create or replace function private.transition_order(
  p_order_id uuid,
  p_to public.order_status,
  p_actor text
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_from public.order_status;
  v_allowed boolean;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Commande introuvable.' using hint = 'not_found';
  end if;

  v_from := o.status;
  if v_from = p_to then
    return o; -- idempotent
  end if;

  v_allowed := case
    when v_from = 'PAYMENT_PENDING'  and p_to = 'PAID'              then p_actor = 'system'
    when v_from = 'PAYMENT_PENDING'  and p_to = 'CANCELLED'         then true
    when v_from = 'PAID'             and p_to = 'AWAITING_SHIPMENT' then p_actor = 'system'
    when v_from in ('PAID', 'AWAITING_SHIPMENT') and p_to = 'CANCELLED' then p_actor in ('buyer', 'seller', 'system')
    when v_from = 'AWAITING_SHIPMENT' and p_to = 'SHIPPED'          then p_actor in ('seller', 'system')
    when v_from = 'SHIPPED'          and p_to = 'DELIVERED'         then p_actor in ('buyer', 'system')
    when v_from = 'SHIPPED'          and p_to = 'DISPUTED'          then p_actor in ('buyer', 'system')
    when v_from = 'DELIVERED'        and p_to = 'BUYER_VALIDATION'  then p_actor = 'system'
    when v_from in ('DELIVERED', 'BUYER_VALIDATION') and p_to in ('COMPLETED', 'DISPUTED', 'RETURN_PENDING')
                                                                    then p_actor in ('buyer', 'system')
    when v_from = 'RETURN_PENDING'   and p_to = 'REFUNDED'          then p_actor in ('seller', 'system')
    when v_from = 'RETURN_PENDING'   and p_to = 'DISPUTED'          then true
    when v_from = 'DISPUTED'         and p_to in ('COMPLETED', 'REFUNDED') then p_actor = 'system'
    else false
  end;

  if not v_allowed then
    if v_from = 'SHIPPED' and p_to = 'DELIVERED' and p_actor = 'seller' then
      raise exception 'Saisis le code de remise de l’acheteuse pour confirmer la remise.' using hint = 'handoff_code_required';
    end if;
    raise exception 'Action impossible : la commande est « % ».', private.order_status_label(v_from)
      using hint = 'invalid_transition';
  end if;

  perform set_config('refripe.actor', p_actor, true);

  update public.orders
     set status = p_to,
         status_changed_at = now(),
         delivered_at = case when p_to = 'DELIVERED' then now() else delivered_at end,
         handoff_code = case when p_to = 'SHIPPED' then private.new_handoff_code() else handoff_code end,
         handoff_attempts = case when p_to = 'SHIPPED' then 0 else handoff_attempts end,
         escrow_release_at = case when p_to = 'DELIVERED' then now() + private.setting_num('escrow_hours') * interval '1 hour' else escrow_release_at end
   where id = p_order_id
  returning * into o;

  -- Effets de bord sur l'annonce et la vendeuse
  if p_to = 'COMPLETED' then
    update public.listings set status = 'sold', updated_at = now() where id = o.listing_id;
    update public.profiles set sales_count = sales_count + 1, updated_at = now() where id = o.seller_id;
  elsif p_to = 'CANCELLED' or (p_to = 'REFUNDED' and v_from = 'RETURN_PENDING') then
    update public.listings set status = 'active', updated_at = now()
     where id = o.listing_id and status = 'reserved';
  elsif p_to = 'REFUNDED' then
    update public.listings set status = 'removed', updated_at = now()
     where id = o.listing_id and status = 'reserved';
  end if;

  -- Enchaînements automatiques
  if p_to = 'PAID' then
    o := private.transition_order(p_order_id, 'AWAITING_SHIPMENT', 'system');
  elsif p_to = 'DELIVERED' then
    o := private.transition_order(p_order_id, 'BUYER_VALIDATION', 'system');
  end if;

  return o;
end;
$$;

-- Réservation après offre acceptée : reservation_hours.
create or replace function private.offer_threads_reserve()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.listings;
begin
  select * into l from public.listings where id = new.listing_id for update;
  if l.reserved_for is not null and l.reserved_for <> new.buyer_id and l.reserved_until > now() then
    raise exception 'Article déjà réservé pour une autre acheteuse jusqu’à %.', private.hhmm(l.reserved_until)
      using hint = 'listing_reserved';
  end if;
  update public.listings
     set reserved_until = now() + private.setting_num('reservation_hours') * interval '1 hour', reserved_for = new.buyer_id
   where id = new.listing_id;
  return null;
end;
$$;

-- Notifications de négociation : durée de réservation lue dans les réglages.
create or replace function private.offer_rounds_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.offer_threads;
  v_title text;
  v_seller text;
  v_buyer text;
begin
  select * into t from public.offer_threads where id = new.thread_id;
  select title into v_title from public.listings where id = t.listing_id;
  select username into v_seller from public.profiles where id = t.seller_id;
  select username into v_buyer from public.profiles where id = t.buyer_id;

  if new.party = 'seller' then
    if new.action = 'counter' then
      perform private.notify(t.buyer_id, 'counter_offer', 'Contre-offre reçue',
        v_seller || ' te propose ' || private.fcfa(new.amount) || ' pour « ' || v_title || ' »', t.listing_id);
    elsif new.action = 'accept' then
      perform private.notify(t.buyer_id, 'offer_accepted', 'Offre acceptée',
        v_seller || ' accepte ' || private.fcfa(new.amount) || ' pour « ' || v_title
          || ' ». Article réservé pour toi '
          || private.hours_text(private.setting_num('reservation_hours')) || ' h.', t.listing_id);
    else
      perform private.notify(t.buyer_id, 'offer_refused', 'Offre refusée',
        v_seller || ' a refusé ton offre pour « ' || v_title || ' »', t.listing_id);
    end if;
  else
    if new.action = 'accept' then
      perform private.notify(t.seller_id, 'offer_accepted', 'Contre-offre acceptée',
        v_buyer || ' accepte ' || private.fcfa(new.amount) || ' pour « ' || v_title || ' »', t.listing_id);
    else
      perform private.notify(t.seller_id, 'offer_received', 'Nouvelle offre',
        v_buyer || ' propose ' || private.fcfa(new.amount) || ' pour « ' || v_title || ' »', t.listing_id);
    end if;
  end if;
  return null;
end;
$$;

-- Notifications de commande : délai de séquestre lu dans les réglages, montants vendeuse
-- = seller_net (prix − commission).
create or replace function private.orders_after_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor text := coalesce(nullif(current_setting('refripe.actor', true), ''), 'system');
  v_me uuid := auth.uid();
  v_total text := private.fcfa(new.item_price + new.delivery_fee);
  v_item text := '« ' || new.listing_title || ' »';
  v_buyer_title text;
  v_buyer_body text;
  v_seller_title text;
  v_seller_body text;
  v_seller_kind public.notification_kind := 'order_update';
  v_escrow text := private.hours_text(private.setting_num('escrow_hours'));
begin
  if v_actor not in ('buyer', 'seller', 'system') then
    v_actor := 'system';
  end if;
  insert into public.order_events (order_id, status, actor) values (new.id, new.status, v_actor);

  case new.status
    when 'AWAITING_SHIPMENT' then
      v_buyer_title := 'Paiement confirmé';
      v_buyer_body := 'Tes ' || v_total || ' pour ' || v_item || ' sont sécurisés en séquestre.';
      v_seller_title := 'Nouvelle vente';
      v_seller_body := v_item || ' a été payé. Tu recevras ' || private.fcfa(new.seller_net)
                       || ' (frais ReFripe déduits). Prépare la remise.';
      v_seller_kind := 'new_sale';
    when 'SHIPPED' then
      v_buyer_title := 'Colis expédié';
      v_buyer_body := v_item || ' est en route. Montre ton code de remise à la réception.';
    when 'BUYER_VALIDATION' then
      v_buyer_title := 'Confirme la réception';
      v_buyer_body := v_item || ' t’a été remis. Sans réponse sous ' || v_escrow || ' h, les fonds seront libérés à la vendeuse.';
      v_seller_title := 'Remise confirmée';
      v_seller_body := v_item || ' a été remis. Les fonds seront libérés après confirmation (' || v_escrow || ' h max).';
    when 'COMPLETED' then
      v_buyer_title := 'Commande terminée';
      v_buyer_body := 'Merci ! ' || v_item || ' est à toi. Tu peux noter la vendeuse.';
      v_seller_title := 'Fonds libérés';
      v_seller_body := private.fcfa(new.seller_net) || ' pour ' || v_item || ' sont libérés sur ton compte.';
    when 'CANCELLED' then
      v_buyer_title := 'Commande annulée';
      v_buyer_body := 'La commande de ' || v_item || ' a été annulée. Tout paiement prélevé est remboursé.';
      v_seller_title := 'Commande annulée';
      v_seller_body := 'La commande de ' || v_item || ' a été annulée. L’article est de nouveau en vente.';
    when 'DISPUTED' then
      v_buyer_title := 'Litige ouvert';
      v_buyer_body := 'Notre équipe médiation examine la commande de ' || v_item || ' (réponse sous 48 h).';
      v_seller_title := 'Litige ouvert';
      v_seller_body := 'Un litige a été signalé sur ' || v_item || '. Les fonds restent en séquestre.';
    when 'RETURN_PENDING' then
      v_seller_title := 'Demande de retour';
      v_seller_body := 'L’acheteuse souhaite retourner ' || v_item || '.';
      v_buyer_title := 'Retour en cours';
      v_buyer_body := 'Ton retour de ' || v_item || ' est enregistré.';
    when 'REFUNDED' then
      v_buyer_title := 'Remboursement effectué';
      v_buyer_body := v_total || ' recrédités sur ton compte ' || case new.payment when 'wave' then 'Wave' else 'Orange Money' end || '.';
    else
      null; -- PAID, DELIVERED : états intermédiaires enchaînés automatiquement
  end case;

  if v_buyer_title is not null and new.buyer_id is distinct from v_me then
    perform private.notify(new.buyer_id, 'order_update', v_buyer_title, v_buyer_body, new.listing_id, new.id);
  end if;
  if v_seller_title is not null and new.seller_id is distinct from v_me then
    perform private.notify(new.seller_id, v_seller_kind, v_seller_title, v_seller_body, new.listing_id, new.id);
  end if;
  return null;
end;
$$;

-- Tableau de bord vendeuse (v1) : chiffre d'affaires = somme des seller_net.
create or replace function public.seller_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  m0 timestamptz := date_trunc('month', now(), 'UTC');
  m1 timestamptz := date_trunc('month', now(), 'UTC') - interval '1 month';
  w0 timestamptz := date_trunc('week', now(), 'UTC');
  v_sales integer; v_sales_prev integer;
  v_rev integer; v_rev_prev integer;
  v_views integer; v_views_prev integer;
  v_fav integer; v_fav_prev integer;
  v_week integer[];
  v_goal integer;
  v_tier text; v_next text; v_needed integer;
  v_views_delta text;
begin
  select count(*) filter (where o.created_at >= m0),
         count(*) filter (where o.created_at < m0),
         coalesce(sum(o.seller_net) filter (where o.created_at >= m0), 0),
         coalesce(sum(o.seller_net) filter (where o.created_at < m0), 0)
    into v_sales, v_sales_prev, v_rev, v_rev_prev
    from public.orders o
   where o.seller_id = v_uid
     and o.created_at >= m1
     and o.status not in ('PAYMENT_PENDING', 'CANCELLED', 'REFUNDED');

  select count(*) filter (where v.viewed_at >= m0),
         count(*) filter (where v.viewed_at < m0)
    into v_views, v_views_prev
    from public.listing_views v
    join public.listings l on l.id = v.listing_id
   where l.seller_id = v_uid and v.viewed_at >= m1;

  select count(*) filter (where w.created_at >= m0),
         count(*) filter (where w.created_at < m0)
    into v_fav, v_fav_prev
    from public.wishlist w
    join public.listings l on l.id = w.listing_id
   where l.seller_id = v_uid and w.created_at >= m1;

  select array_agg(coalesce(c.n, 0) order by d.i)
    into v_week
    from generate_series(0, 6) as d(i)
    left join (
      select (extract(isodow from v.viewed_at at time zone 'UTC'))::int - 1 as i, count(*)::int as n
        from public.listing_views v
        join public.listings l on l.id = v.listing_id
       where l.seller_id = v_uid and v.viewed_at >= w0
       group by 1
    ) c on c.i = d.i;

  -- Objectif : +20 % sur le mois dernier, arrondi à 5 000, minimum 50 000 FCFA.
  v_goal := greatest(50000, (ceil(v_rev_prev * 1.2 / 5000.0) * 5000)::int);

  -- Paliers mensuels (ventes du mois)
  if v_sales >= 15 then v_tier := 'Platine'; v_next := 'Platine'; v_needed := v_sales;
  elsif v_sales >= 7 then v_tier := 'Or'; v_next := 'Platine'; v_needed := 15;
  elsif v_sales >= 3 then v_tier := 'Argent'; v_next := 'Or'; v_needed := 7;
  else v_tier := 'Bronze'; v_next := 'Argent'; v_needed := 3;
  end if;

  if v_views_prev = 0 then
    v_views_delta := case when v_views > 0 then 'Nouveau ce mois-ci' else 'Pas encore de vues' end;
  else
    v_views_delta := case when v_views >= v_views_prev then '+' else '−' end
      || abs(round((v_views - v_views_prev) * 100.0 / v_views_prev))::int || ' % vs mois dernier';
  end if;

  return jsonb_build_object(
    'sales', v_sales,
    'salesDelta', case when v_sales >= v_sales_prev then '+' else '−' end
                  || abs(v_sales - v_sales_prev) || ' vs mois dernier',
    'revenue', v_rev,
    'revenueDelta', case when v_rev >= v_rev_prev then '+' else '−' end
                    || private.fcfa(abs(v_rev - v_rev_prev)) || ' vs mois dernier',
    'views', v_views,
    'viewsDelta', v_views_delta,
    'favorites', v_fav,
    'favoritesDelta', case when v_fav >= v_fav_prev then '+' else '−' end
                      || abs(v_fav - v_fav_prev) || ' vs mois dernier',
    'monthlyGoal', v_goal,
    'tier', v_tier,
    'nextTier', v_next,
    'tierSalesNow', v_sales,
    'tierSalesNeeded', v_needed,
    'weekViews', to_jsonb(v_week)
  );
end;
$$;

-- ===========================================================================
-- 6. Recherche et facettes
-- ===========================================================================

-- Minuscules sans accents ("Bazín" → "bazin"). unaccent appelé avec son dictionnaire
-- qualifié : la fonction reste utilisable avec search_path = ''.
create function private.normalize_text(p_text text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_text, '')));
$$;

create table private.search_synonyms (
  word      text not null,
  item_type public.item_type not null,
  primary key (word, item_type)
);
revoke all on private.search_synonyms from public, anon, authenticated;

insert into private.search_synonyms (word, item_type) values
  ('wax', 'pagne'), ('wax', 'robe'), ('wax', 'ensemble'),
  ('pagne', 'pagne'),
  ('bazin', 'robe'), ('bazin', 'ensemble'),
  ('boubou', 'robe'), ('boubou', 'ensemble'),
  ('tissu', 'pagne'),
  ('basket', 'chaussures'), ('baskets', 'chaussures'),
  ('sandale', 'chaussures')
on conflict do nothing;

-- Annonces actives / réservées correspondant à tous les filtres, SAUF la dimension
-- p_skip ('item_types' | 'sizes' | 'districts' | 'conditions') : sert aux facettes.
-- Exclut mes annonces ; les membres bloqués (dans les deux sens) sont déjà exclus par
-- listings_public. Appelante anonyme : rien n'est exclu.
-- Tableau vide = pas de filtre (comme null).
create function private.search_base(
  p_query text,
  p_gender public.gender,
  p_item_types public.item_type[],
  p_sizes text[],
  p_districts text[],
  p_price_max integer,
  p_conditions public.item_condition[],
  p_negotiable_only boolean,
  p_skip text default null
)
returns setof public.listings_public
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select array(
      select distinct t
        from unnest(regexp_split_to_array(private.normalize_text(p_query), '[^a-z0-9]+')) as t
       where char_length(t) >= 2
    ) as tokens
  )
  select lp.*
    from public.listings_public lp, q
   where lp.status in ('active', 'reserved')
     and lp.seller_id is distinct from (select auth.uid())
     and (p_gender is null or lp.gender = p_gender)
     and (p_price_max is null or lp.price <= p_price_max)
     and (not coalesce(p_negotiable_only, false) or lp.negotiable)
     and (p_skip = 'item_types' or coalesce(cardinality(p_item_types), 0) = 0
          or lp.item_type = any (p_item_types))
     and (p_skip = 'sizes' or coalesce(cardinality(p_sizes), 0) = 0
          or lower(btrim(lp.size_value)) in (select lower(btrim(s)) from unnest(p_sizes) as s))
     and (p_skip = 'districts' or coalesce(cardinality(p_districts), 0) = 0
          or lower(btrim(lp.district)) in (select lower(btrim(d)) from unnest(p_districts) as d))
     and (p_skip = 'conditions' or coalesce(cardinality(p_conditions), 0) = 0
          or lp.condition = any (p_conditions))
     and (
       cardinality(q.tokens) = 0
       or not exists (
         select 1 from unnest(q.tokens) as tok
          where strpos(private.normalize_text(concat_ws(' ', lp.title, lp.brand, lp.color, lp.description)), tok) = 0
            and lp.item_type::text <> tok
            and not exists (
              select 1 from private.search_synonyms s where s.word = tok and s.item_type = lp.item_type
            )
       )
     );
$$;

create function public.search_listings(
  p_query text default null,
  p_gender public.gender default null,
  p_item_types public.item_type[] default null,
  p_sizes text[] default null,
  p_districts text[] default null,
  p_price_max integer default null,
  p_conditions public.item_condition[] default null,
  p_negotiable_only boolean default null,
  p_sort text default 'recent',
  p_limit integer default 40,
  p_offset integer default 0
)
returns setof public.listings_public
language sql
stable
security definer
set search_path = ''
as $$
  select b.*
    from private.search_base(p_query, p_gender, p_item_types, p_sizes, p_districts,
                             p_price_max, p_conditions, p_negotiable_only) as b
   order by
     case when p_sort = 'price_asc'  then b.price end asc,
     case when p_sort = 'price_desc' then b.price end desc,
     case when p_sort = 'popular'    then b.favorites_count * 3 + b.views_count end desc,
     b.created_at desc,
     b.id
   limit greatest(1, least(coalesce(p_limit, 40), 100))
  offset greatest(0, coalesce(p_offset, 0));
$$;

create function public.search_facets(
  p_query text default null,
  p_gender public.gender default null,
  p_item_types public.item_type[] default null,
  p_sizes text[] default null,
  p_districts text[] default null,
  p_price_max integer default null,
  p_conditions public.item_condition[] default null,
  p_negotiable_only boolean default null
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'total', (
      select count(*) from private.search_base(p_query, p_gender, p_item_types, p_sizes, p_districts,
                                               p_price_max, p_conditions, p_negotiable_only)
    ),
    'item_types', coalesce((
      select jsonb_object_agg(k, n) from (
        select b.item_type::text as k, count(*) as n
          from private.search_base(p_query, p_gender, p_item_types, p_sizes, p_districts,
                                   p_price_max, p_conditions, p_negotiable_only, 'item_types') as b
         group by 1
      ) as x
    ), '{}'::jsonb),
    'sizes', coalesce((
      select jsonb_object_agg(k, n) from (
        select b.size_value as k, count(*) as n
          from private.search_base(p_query, p_gender, p_item_types, p_sizes, p_districts,
                                   p_price_max, p_conditions, p_negotiable_only, 'sizes') as b
         where btrim(b.size_value) <> ''
         group by 1
      ) as x
    ), '{}'::jsonb),
    'districts', coalesce((
      select jsonb_object_agg(k, n) from (
        select b.district as k, count(*) as n
          from private.search_base(p_query, p_gender, p_item_types, p_sizes, p_districts,
                                   p_price_max, p_conditions, p_negotiable_only, 'districts') as b
         where btrim(b.district) <> ''
         group by 1
      ) as x
    ), '{}'::jsonb),
    'conditions', coalesce((
      select jsonb_object_agg(k, n) from (
        select b.condition::text as k, count(*) as n
          from private.search_base(p_query, p_gender, p_item_types, p_sizes, p_districts,
                                   p_price_max, p_conditions, p_negotiable_only, 'conditions') as b
         group by 1
      ) as x
    ), '{}'::jsonb)
  );
$$;

-- ===========================================================================
-- 7. Litiges
-- ===========================================================================
create table public.disputes (
  order_id    uuid primary key references public.orders (id) on delete cascade,
  reason      public.dispute_reason not null,
  details     text not null default '' check (char_length(details) <= 2000),
  photos      text[] not null default '{}' check (cardinality(photos) <= 3),
  opened_by   uuid not null references public.profiles (id) on delete restrict,
  opened_at   timestamptz not null default now(),
  resolved_at timestamptz,
  resolution  text
);

alter table public.disputes enable row level security;
revoke all on public.disputes from anon, authenticated;
grant select on public.disputes to authenticated;
-- Écriture : open_dispute (acheteuse) ; résolution : médiation (service_role / Table Editor).
create policy disputes_parties on public.disputes
  for select to authenticated
  using (exists (
    select 1 from public.orders o
     where o.id = disputes.order_id and (select auth.uid()) in (o.buyer_id, o.seller_id)
  ));

-- Bucket privé : <uid acheteuse>/<order id>/<n>.jpg ; lecture par les deux parties (URL signées).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dispute-photos', 'dispute-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "dispute-photos: upload par l'acheteuse"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'dispute-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.orders o
       where o.id::text = (storage.foldername(name))[2]
         and o.buyer_id = (select auth.uid())
    )
  );

create policy "dispute-photos: lecture par les parties"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'dispute-photos'
    and exists (
      select 1 from public.orders o
       where o.id::text = (storage.foldername(name))[2]
         and o.buyer_id::text = (storage.foldername(name))[1]
         and (select auth.uid()) in (o.buyer_id, o.seller_id)
    )
  );

create policy "dispute-photos: suppression par l'acheteuse"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'dispute-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create function public.open_dispute(
  p_order_id uuid,
  p_reason public.dispute_reason,
  p_details text default '',
  p_photos text[] default '{}'
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  o public.orders;
  v_photos text[] := coalesce(p_photos, '{}');
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or v_uid not in (o.buyer_id, o.seller_id) then
    raise exception 'Commande introuvable.' using hint = 'not_found';
  end if;
  if o.buyer_id <> v_uid then
    raise exception 'Seule l’acheteuse peut ouvrir un litige.' using hint = 'forbidden';
  end if;
  if exists (select 1 from public.disputes d where d.order_id = o.id) then
    raise exception 'Un litige est déjà ouvert pour cette commande.' using hint = 'already_disputed';
  end if;
  if o.status not in ('DELIVERED', 'BUYER_VALIDATION') then
    raise exception 'Un litige ne peut être ouvert qu’après la remise (« % »).', private.order_status_label(o.status)
      using hint = 'invalid_state';
  end if;
  if o.escrow_release_at is not null and o.escrow_release_at <= now() then
    raise exception 'Le délai pour signaler un problème est dépassé.' using hint = 'dispute_window_closed';
  end if;
  if p_reason is null then
    raise exception 'Choisis le motif du litige.' using hint = 'invalid_reason';
  end if;
  if cardinality(v_photos) > 3 then
    raise exception '3 photos maximum.' using hint = 'invalid_photos';
  end if;
  if exists (
    select 1 from unnest(v_photos) as p(path)
     where p.path not like (v_uid::text || '/' || o.id::text || '/%')
  ) then
    raise exception 'Photos invalides : envoie-les dans le dossier de la commande.' using hint = 'invalid_photos';
  end if;

  insert into public.disputes (order_id, reason, details, photos, opened_by)
  values (o.id, p_reason, left(btrim(coalesce(p_details, '')), 2000), v_photos, v_uid);

  o := private.transition_order(o.id, 'DISPUTED', 'buyer');
  return o;
end;
$$;

-- Séquestre : jamais de libération automatique d'une commande en litige.
create or replace function private.release_escrow()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select o.id from public.orders o
     where o.status in ('DELIVERED', 'BUYER_VALIDATION')
       and not exists (select 1 from public.disputes d where d.order_id = o.id and d.resolved_at is null)
       and coalesce(escrow_release_at, coalesce(delivered_at, status_changed_at) + private.setting_num('escrow_hours') * interval '1 hour') < now()
     order by escrow_release_at nulls first
     limit 500
  loop
    begin
      perform private.transition_order(r.id, 'COMPLETED', 'system');
      n := n + 1;
    exception when others then
      raise warning 'release_escrow: commande % ignorée (%)', r.id, sqlerrm;
    end;
  end loop;
  return n;
end;
$$;

-- ===========================================================================
-- 8. Statistiques vendeuse
-- ===========================================================================
create function public.my_listing_stats()
returns table (
  listing_id uuid, title text, photo text, price integer, status public.listing_status,
  days_online integer, views integer, favorites integer, conversations integer, offers integer, tip text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.title, s.photo, s.price, s.status, s.days_online, s.views, s.favorites,
         s.conversations, s.offers,
         case
           when s.status <> 'active' then null
           when s.views >= 30 and s.offers = 0 and s.conversations = 0
             then 'Beaucoup de vues, aucune offre : baisse de 10 % ou ajoute des photos.'
           when s.n_photos < 3
             then 'Ajoute des photos : face, dos et détail.'
           when s.days_online >= 7 and s.views < 10
             then 'Peu de vues : change la photo principale ou le titre.'
           when s.favorites >= 5 and s.offers = 0
             then 'Des favoris mais pas d''offre : propose un petit prix aux intéressées.'
         end
    from (
      select l.id, l.title, l.photos[1] as photo, l.price, l.status, l.created_at,
             coalesce(cardinality(l.photos), 0) as n_photos,
             floor(extract(epoch from now() - l.created_at) / 86400)::integer as days_online,
             l.views_count as views,
             l.favorites_count as favorites,
             (select count(*)::integer from public.conversations c where c.listing_id = l.id) as conversations,
             (select count(*)::integer from public.offer_threads t where t.listing_id = l.id) as offers
        from public.listings l
       where l.seller_id = (select auth.uid())
         and l.status <> 'removed'
    ) as s
   order by s.created_at desc, s.id;
$$;

create function public.seller_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  m0 timestamptz := date_trunc('month', now(), 'UTC');
  v_active integer;
  v_sales integer;
  v_net integer;
  v_median numeric;
  v_published integer;
  v_sold integer;
begin
  select count(*) into v_active from public.listings where seller_id = v_uid and status = 'active';

  select count(*), coalesce(sum(o.seller_net), 0)
    into v_sales, v_net
    from public.orders o
   where o.seller_id = v_uid and o.status = 'COMPLETED' and o.status_changed_at >= m0;

  -- Délai entre la publication et la première commande payée (jours, médiane).
  select percentile_cont(0.5) within group (order by x.days)
    into v_median
    from (
      select extract(epoch from min(o.created_at) - l.created_at) / 86400.0 as days
        from public.listings l
        join public.orders o on o.listing_id = l.id
       where l.seller_id = v_uid
         and o.status not in ('PAYMENT_PENDING', 'CANCELLED', 'REFUNDED')
       group by l.id, l.created_at
    ) as x;

  -- Taux d'écoulement : annonces publiées il y a 30 jours ou plus, vendues (commande payée).
  select count(*),
         count(*) filter (where exists (
           select 1 from public.orders o
            where o.listing_id = l.id and o.status not in ('PAYMENT_PENDING', 'CANCELLED', 'REFUNDED')
         ))
    into v_published, v_sold
    from public.listings l
   where l.seller_id = v_uid and l.created_at <= now() - interval '30 days';

  return jsonb_build_object(
    'active_listings', v_active,
    'sales_this_month', v_sales,
    'net_revenue_this_month', v_net,
    'median_days_to_first_sale', round(v_median::numeric, 1),
    'sell_through_rate', case when v_published > 0 then round(v_sold::numeric / v_published, 2) end
  );
end;
$$;

-- ===========================================================================
-- 9. Comptes : e-mail / Google / Apple, téléphone de paiement facultatif
-- ===========================================================================

-- complete_signup renvoie désormais la ligne profiles (contrat v4) au lieu d'un jsonb :
-- les clés JSON v3 sont toutes présentes (+ phone, updated_at, deleted_at).
drop function if exists public.complete_signup(text, text, text, text, boolean);

create function public.complete_signup(
  p_username text,
  p_first_name text,
  p_city text,
  p_district text,
  p_is_adult boolean
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_username text := btrim(coalesce(p_username, ''));
  v_phone text;
  p public.profiles;
begin
  if not coalesce(p_is_adult, false) then
    raise exception 'Tu dois confirmer avoir au moins 18 ans.' using hint = 'adult_required';
  end if;
  if v_username !~ '^[A-Za-z0-9_.]{3,30}$' then
    raise exception 'Pseudo invalide : 3 à 30 caractères (lettres, chiffres, _ ou .).' using hint = 'invalid_username';
  end if;
  if coalesce(p_city, '') not in ('Abidjan', 'Dakar') then
    raise exception 'ReFripe est disponible à Abidjan et à Dakar.' using hint = 'invalid_city';
  end if;
  if exists (select 1 from public.profiles where lower(username) = lower(v_username) and id <> v_uid) then
    raise exception 'Ce pseudo est déjà pris.' using hint = 'username_taken';
  end if;

  -- Connexion par SMS (comptes v1–v3) : le numéro est repris ; e-mail / Google / Apple : null.
  select nullif(btrim(u.phone), '') into v_phone from auth.users u where u.id = v_uid;

  begin
    insert into public.profiles (id, username, first_name, city, district, phone)
    values (v_uid, v_username, btrim(coalesce(p_first_name, '')), p_city, btrim(coalesce(p_district, '')), v_phone)
    on conflict (id) do update
      set username = excluded.username,
          first_name = excluded.first_name,
          city = excluded.city,
          district = excluded.district,
          phone = coalesce(public.profiles.phone, excluded.phone),
          updated_at = now()
    returning * into p;
  exception when unique_violation then
    raise exception 'Ce pseudo est déjà pris.' using hint = 'username_taken';
  end;

  insert into public.preferences (user_id, is_adult_confirmed)
  values (v_uid, true)
  on conflict (user_id) do update set is_adult_confirmed = true, updated_at = now();

  return p;
end;
$$;

-- Numéro Wave / Orange Money : +225 + 10 chiffres (Côte d'Ivoire) ou +221 + 9 chiffres (Sénégal).
-- Espaces, points et tirets tolérés ; préfixe 00 accepté.
create function public.set_payment_phone(p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[\s.\-()]', '', 'g');
begin
  if v_phone like '00%' then
    v_phone := '+' || substr(v_phone, 3);
  end if;
  if v_phone !~ '^\+225[0-9]{10}$' and v_phone !~ '^\+221[0-9]{9}$' then
    raise exception 'Numéro invalide : +225 suivi de 10 chiffres, ou +221 suivi de 9 chiffres.'
      using hint = 'invalid_phone';
  end if;
  update public.profiles set phone = v_phone, updated_at = now() where id = v_uid;
  if not found then
    raise exception 'Complète ton profil avant d’ajouter un numéro.' using hint = 'profile_required';
  end if;
end;
$$;

create function public.has_payment_phone()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid()) and nullif(btrim(p.phone), '') is not null
  );
$$;

-- ===========================================================================
-- 10. Privilèges d'exécution
-- (Supabase accorde EXECUTE à anon / authenticated par défaut sur les nouvelles fonctions
-- du schéma public : on repart de zéro pour chacune.)
-- ===========================================================================
revoke all on all functions in schema private from public, anon, authenticated;
-- is_blocked : utilisée par une policy et une vue security invoker (v3).
grant execute on function private.is_blocked(uuid, uuid) to authenticated;

revoke all on function
  public.app_config(),
  public.search_listings(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text, integer, integer),
  public.search_facets(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean),
  public.open_dispute(uuid, public.dispute_reason, text, text[]),
  public.my_listing_stats(),
  public.seller_summary(),
  public.complete_signup(text, text, text, text, boolean),
  public.set_payment_phone(text),
  public.has_payment_phone()
from public, anon, authenticated;

grant execute on function
  public.app_config(),
  public.search_listings(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text, integer, integer),
  public.search_facets(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean)
to anon, authenticated;

grant execute on function
  public.open_dispute(uuid, public.dispute_reason, text, text[]),
  public.my_listing_stats(),
  public.seller_summary(),
  public.complete_signup(text, text, text, text, boolean),
  public.set_payment_phone(text),
  public.has_payment_phone()
to authenticated;
