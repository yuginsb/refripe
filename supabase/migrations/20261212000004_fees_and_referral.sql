-- ReFripe — frais de protection acheteur, commission vendeur à 5 % et parrainage.
-- Spec : docs/PARRAINAGE.md.
--
-- Modèle de frais (tous les montants restent réglables dans app_settings) :
--   - vendeur  : commission_rate = 5 % du prix de l'article (déduite au versement) ;
--   - acheteur : frais de protection = max(prix × buyer_fee_rate, buyer_fee_min), ajoutés au total payé.
--     La livraison n'entre ni dans la commission ni dans les frais de protection.
--
-- Parrainage (jamais d'argent versé, seulement des frais retirés) :
--   - le filleul saisit le code d'un parrain avant son premier achat → son premier achat est sans frais de protection ;
--   - quand ce premier achat est terminé (COMPLETED), le parrain gagne :
--       * vendeur (au moins une annonce en ligne ou une vente) : 0 % de commission sur ses N prochaines ventes,
--       * sinon : un achat sans frais de protection ;
--   - un seul avantage par côté et par commande, jamais sur une vente entre parrain et filleul ;
--   - un filleul par numéro de paiement, récompenses plafonnées par parrain sur 30 jours, avantages valables N jours.
--
-- Conventions du dépôt : security definer + search_path = '', erreurs
-- `raise exception '<message FR>' using hint = '<code>'`, montants en FCFA entiers.

-- ===========================================================================
-- 1. Réglages
-- ===========================================================================
insert into public.app_settings (key, value, description) values
  ('buyer_fee_rate',                 '0.03', 'Frais de protection payés par l’acheteur, en part du prix de l’article (0.03 = 3 %)'),
  ('buyer_fee_min',                  '150',  'Frais de protection minimum par commande (FCFA)'),
  ('referral_enabled',               '1',    'Parrainage ouvert (1) ou fermé (0) : saisie des codes et nouvelles récompenses'),
  ('referral_seller_sales',          '3',    'Parrain vendeur : nombre de ventes sans commission gagnées par filleul'),
  ('referral_max_rewards_per_month', '10',   'Nombre maximum de filleuls récompensés par parrain sur 30 jours glissants'),
  ('referral_perk_days',             '60',   'Durée de validité d’un avantage de parrainage (jours)'),
  ('referral_min_order',             '2000', 'Prix d’article minimum pour que le premier achat du filleul récompense le parrain (FCFA)')
on conflict (key) do nothing;

update public.app_settings
   set value = '0.05',
       description = 'Commission ReFripe prélevée sur le prix de l’article (0.05 = 5 %), figée sur chaque commande à sa création',
       updated_at = now()
 where key = 'commission_rate';

-- Lecture publique des réglages (écran « Comment ça marche », paiement, parrainage).
create or replace function public.app_config()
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
    ),
    'buyer_fee_rate',    private.setting_num('buyer_fee_rate'),
    'buyer_fee_min',     private.setting_num('buyer_fee_min')::int,
    'referral', jsonb_build_object(
      'enabled',        private.setting_num('referral_enabled') <> 0,
      'seller_sales',   private.setting_num('referral_seller_sales')::int,
      'perk_days',      private.setting_num('referral_perk_days')::int,
      'min_order',      private.setting_num('referral_min_order')::int,
      'monthly_cap',    private.setting_num('referral_max_rewards_per_month')::int
    )
  );
$$;

-- Frais de protection d'un prix d'article (même règle d'arrondi que la commission).
create function private.buyer_fee(p_item_price integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    floor(p_item_price * private.setting_num('buyer_fee_rate') + 0.5)::integer,
    private.setting_num('buyer_fee_min')::integer
  );
$$;

-- ===========================================================================
-- 2. Parrainage : tables
-- Aucun accès direct côté client : tout passe par my_referral / apply_referral_code.
-- ===========================================================================
create type public.referral_status as enum ('pending', 'qualified');
create type public.referral_perk_kind as enum ('buyer_fee_waiver', 'seller_commission_waiver');

create table public.referral_codes (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  code       text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  created_at timestamptz not null default now()
);

-- Une ligne par filleul. Les comptes supprimés laissent la ligne (ids à null) : le numéro
-- de paiement reste « consommé » et ne peut pas resservir avec un nouveau compte.
create table public.referrals (
  id                  uuid primary key default gen_random_uuid(),
  referrer_id         uuid references public.profiles (id) on delete set null,
  referee_id          uuid unique references public.profiles (id) on delete set null,
  code                text not null,
  referee_phone_hash  text not null unique,
  status              public.referral_status not null default 'pending',
  rewarded            boolean not null default false,
  qualifying_order_id uuid references public.orders (id) on delete set null,
  created_at          timestamptz not null default now(),
  qualified_at        timestamptz,
  constraint referrals_not_self check (referrer_id is distinct from referee_id or referrer_id is null)
);
create index referrals_referrer_idx on public.referrals (referrer_id, qualified_at);

create table public.referral_perks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        public.referral_perk_kind not null,
  referral_id uuid references public.referrals (id) on delete set null,
  granted_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  order_id    uuid references public.orders (id) on delete set null,
  used_at     timestamptz
);
create index referral_perks_available_idx on public.referral_perks (user_id, kind, expires_at) where order_id is null;
create index referral_perks_order_idx on public.referral_perks (order_id) where order_id is not null;

alter table public.referral_codes enable row level security;
alter table public.referrals      enable row level security;
alter table public.referral_perks enable row level security;
revoke all on public.referral_codes, public.referrals, public.referral_perks from anon, authenticated;
grant all on public.referral_codes, public.referrals, public.referral_perks to service_role;

-- ===========================================================================
-- 3. Helpers
-- ===========================================================================
-- Empreinte d'un numéro de paiement : chiffres seuls, indicatif sans « 00 ».
create function private.phone_hash(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '') is null then null
    else encode(sha256(convert_to(regexp_replace(regexp_replace(p_phone, '\D', '', 'g'), '^00', ''), 'UTF8')), 'hex')
  end;
$$;

-- Code de 6 caractères sans caractères ambigus (0/O, 1/I/L).
create function private.new_referral_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  for attempt in 1..20 loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    if not exists (select 1 from public.referral_codes where code = v_code) then
      return v_code;
    end if;
  end loop;
  raise exception 'Impossible de générer un code de parrainage.' using hint = 'referral_code_failed';
end;
$$;

-- Code du membre (créé au premier besoin).
create function private.ensure_referral_code(p_user uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  select code into v_code from public.referral_codes where user_id = p_user;
  if v_code is null then
    insert into public.referral_codes (user_id, code) values (p_user, private.new_referral_code())
    on conflict (user_id) do nothing;
    select code into v_code from public.referral_codes where user_id = p_user;
  end if;
  return v_code;
end;
$$;

-- Vrai si a et b sont parrain et filleul (dans un sens ou dans l'autre).
create function private.referral_pair(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.referrals r
     where (r.referrer_id = p_a and r.referee_id = p_b)
        or (r.referrer_id = p_b and r.referee_id = p_a)
  );
$$;

-- Prochain avantage disponible (le plus proche de l'expiration), verrouillé pour cette commande.
create function private.take_perk(p_user uuid, p_kind public.referral_perk_kind)
returns uuid
language sql
volatile
security definer
set search_path = ''
as $$
  select p.id
    from public.referral_perks p
   where p.user_id = p_user and p.kind = p_kind
     and p.order_id is null and p.expires_at > now()
   order by p.expires_at, p.granted_at
   limit 1
   for update skip locked;
$$;

-- ===========================================================================
-- 4. Commandes : frais de protection et avantages figés à la création
-- ===========================================================================
alter table public.orders
  add column buyer_fee         integer not null default 0 check (buyer_fee >= 0),
  add column buyer_fee_waived  boolean not null default false,
  add column commission_waived boolean not null default false,
  add column buyer_perk_id     uuid references public.referral_perks (id) on delete set null,
  add column seller_perk_id    uuid references public.referral_perks (id) on delete set null;

comment on column public.orders.buyer_fee is 'Frais de protection payés par l’acheteur, inclus dans le montant payé (item_price + delivery_fee + buyer_fee).';
comment on column public.orders.buyer_fee_waived is 'Frais de protection offerts par un avantage de parrainage.';
comment on column public.orders.commission_waived is 'Commission offerte au vendeur par un avantage de parrainage.';

-- Les parties voient les montants et les drapeaux, pas les identifiants d'avantages.
grant select (buyer_fee, buyer_fee_waived, commission_waived) on public.orders to authenticated;

-- Remplace la fonction v4 (même trigger orders_set_commission, before insert).
create or replace function private.orders_set_commission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pair boolean := private.referral_pair(new.buyer_id, new.seller_id);
  v_perk uuid;
begin
  -- Vendeur : commission du moment, ou 0 % avec un avantage de parrainage.
  new.commission_rate := private.setting_num('commission_rate')::numeric(5,4);
  new.commission_waived := false;
  new.seller_perk_id := null;
  if not v_pair then
    v_perk := private.take_perk(new.seller_id, 'seller_commission_waiver');
    if v_perk is not null then
      new.commission_rate := 0;
      new.commission_waived := true;
      new.seller_perk_id := v_perk;
    end if;
  end if;
  new.commission_amount := floor(new.item_price * new.commission_rate + 0.5)::integer;
  new.seller_net := new.item_price - new.commission_amount;

  -- Acheteur : frais de protection, ou 0 avec un avantage de parrainage.
  new.buyer_fee := private.buyer_fee(new.item_price);
  new.buyer_fee_waived := false;
  new.buyer_perk_id := null;
  if not v_pair and new.buyer_fee > 0 then
    v_perk := private.take_perk(new.buyer_id, 'buyer_fee_waiver');
    if v_perk is not null then
      new.buyer_fee := 0;
      new.buyer_fee_waived := true;
      new.buyer_perk_id := v_perk;
    end if;
  end if;
  return new;
end;
$$;

-- Après l'insertion : les avantages choisis sont rattachés à la commande.
create function private.orders_attach_perks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.buyer_perk_id is not null or new.seller_perk_id is not null then
    update public.referral_perks
       set order_id = new.id, used_at = now()
     where id in (new.buyer_perk_id, new.seller_perk_id)
       and order_id is null;
  end if;
  return null;
end;
$$;

create trigger orders_attach_perks after insert on public.orders
  for each row execute function private.orders_attach_perks();

-- Les frais et avantages ne bougent plus après la création.
create function private.orders_freeze_buyer_fee()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.buyer_fee := old.buyer_fee;
  new.buyer_fee_waived := old.buyer_fee_waived;
  new.commission_waived := old.commission_waived;
  new.buyer_perk_id := old.buyer_perk_id;
  new.seller_perk_id := old.seller_perk_id;
  return new;
end;
$$;

create trigger orders_freeze_buyer_fee
  before update of buyer_fee, buyer_fee_waived, commission_waived, buyer_perk_id, seller_perk_id
  on public.orders
  for each row execute function private.orders_freeze_buyer_fee();

-- ===========================================================================
-- 5. Montant payé = article + livraison + frais de protection
-- ===========================================================================
do $mig$
declare
  d text;
begin
  -- Contrôle du montant reçu du prestataire.
  d := pg_get_functiondef('public.confirm_payment(uuid, integer, text, text)'::regprocedure);
  d := replace(d, 'o.item_price + o.delivery_fee', 'o.item_price + o.delivery_fee + o.buyer_fee');
  if d !~ 'o\.delivery_fee \+ o\.buyer_fee' then
    raise exception 'confirm_payment : motif introuvable';
  end if;
  execute d;

  -- Montant affiché dans les notifications (paiement confirmé, remboursement).
  d := pg_get_functiondef('private.orders_after_status_change()'::regprocedure);
  d := replace(d, 'private.fcfa(new.item_price + new.delivery_fee)', 'private.fcfa(new.item_price + new.delivery_fee + new.buyer_fee)');
  if d !~ 'new\.delivery_fee \+ new\.buyer_fee' then
    raise exception 'orders_after_status_change : motif introuvable';
  end if;
  execute d;
end
$mig$;

-- ===========================================================================
-- 6. Parrainage : qualification et restitution des avantages
-- ===========================================================================
create function private.referral_qualify(p_order public.orders)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.referrals;
  v_cap integer;
  v_recent integer;
  v_is_seller boolean;
  v_days integer;
  v_sales integer;
  v_referee text;
begin
  select * into r from public.referrals
   where referee_id = p_order.buyer_id and status = 'pending'
   for update;
  if not found then
    return;
  end if;
  -- Une vente entre parrain et filleul ne compte pas ; un trop petit achat non plus.
  if p_order.seller_id is not distinct from r.referrer_id then
    return;
  end if;
  if p_order.item_price < private.setting_num('referral_min_order') then
    return;
  end if;

  update public.referrals
     set status = 'qualified', qualified_at = now(), qualifying_order_id = p_order.id
   where id = r.id;

  if r.referrer_id is null or private.setting_num('referral_enabled') = 0 then
    return;
  end if;

  select coalesce(nullif(p.first_name, ''), p.username) into v_referee
    from public.profiles p where p.id = p_order.buyer_id;

  v_cap := private.setting_num('referral_max_rewards_per_month')::integer;
  select count(*) into v_recent from public.referrals
   where referrer_id = r.referrer_id and rewarded and qualified_at > now() - interval '30 days';
  if v_recent >= v_cap then
    perform private.notify(r.referrer_id, 'referral', 'Plafond de parrainage atteint',
      coalesce(v_referee, 'Ton filleul') || ' a fait son premier achat. Tu as déjà ' || v_cap
        || ' récompenses ce mois-ci : celle-ci n’est pas ajoutée.');
    return;
  end if;

  v_days := private.setting_num('referral_perk_days')::integer;
  v_is_seller := exists (select 1 from public.listings l where l.seller_id = r.referrer_id and l.status <> 'removed')
              or exists (select 1 from public.profiles p where p.id = r.referrer_id and p.sales_count > 0);

  if v_is_seller then
    v_sales := private.setting_num('referral_seller_sales')::integer;
    insert into public.referral_perks (user_id, kind, referral_id, expires_at)
    select r.referrer_id, 'seller_commission_waiver', r.id, now() + v_days * interval '1 day'
      from generate_series(1, v_sales);
    perform private.notify(r.referrer_id, 'referral', 'Parrainage récompensé',
      coalesce(v_referee, 'Ton filleul') || ' a reçu son premier achat. Tes ' || v_sales
        || ' prochaines ventes sont sans commission (valable ' || v_days || ' jours).');
  else
    insert into public.referral_perks (user_id, kind, referral_id, expires_at)
    values (r.referrer_id, 'buyer_fee_waiver', r.id, now() + v_days * interval '1 day');
    perform private.notify(r.referrer_id, 'referral', 'Parrainage récompensé',
      coalesce(v_referee, 'Ton filleul') || ' a reçu son premier achat. Ton prochain achat est sans frais de protection (valable '
        || v_days || ' jours).');
  end if;

  update public.referrals set rewarded = true where id = r.id;
end;
$$;

create function private.orders_referral_on_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = old.status then
    return null;
  end if;
  if new.status in ('CANCELLED', 'REFUNDED') then
    -- Commande annulée ou remboursée : les avantages redeviennent disponibles.
    update public.referral_perks set order_id = null, used_at = null where order_id = new.id;
  elsif new.status = 'COMPLETED' then
    perform private.referral_qualify(new);
  end if;
  return null;
end;
$$;

create trigger orders_referral_on_status after update of status on public.orders
  for each row execute function private.orders_referral_on_status();

-- ===========================================================================
-- 7. RPC
-- ===========================================================================
-- État du parrainage du membre connecté.
create function public.my_referral()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_code text;
  v_enabled boolean := private.setting_num('referral_enabled') <> 0;
  v_parent text;
  v_has_orders boolean;
begin
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Complète ton profil pour parrainer.' using hint = 'profile_required';
  end if;
  v_code := private.ensure_referral_code(v_uid);

  select coalesce(c.code, r.code) into v_parent
    from public.referrals r
    left join public.referral_codes c on c.user_id = r.referrer_id
   where r.referee_id = v_uid;

  v_has_orders := exists (select 1 from public.orders o where o.buyer_id = v_uid and o.status <> 'CANCELLED');

  return jsonb_build_object(
    'code', v_code,
    'enabled', v_enabled,
    'referred_by', v_parent,
    'can_apply_code', v_enabled and v_parent is null and not v_has_orders,
    'invited', (select count(*) from public.referrals where referrer_id = v_uid),
    'qualified', (select count(*) from public.referrals where referrer_id = v_uid and status = 'qualified'),
    'rewarded_last_30_days', (select count(*) from public.referrals
                                where referrer_id = v_uid and rewarded and qualified_at > now() - interval '30 days'),
    'monthly_cap', private.setting_num('referral_max_rewards_per_month')::int,
    'seller_sales', private.setting_num('referral_seller_sales')::int,
    'perk_days', private.setting_num('referral_perk_days')::int,
    'min_order', private.setting_num('referral_min_order')::int,
    'perks', coalesce((
      select jsonb_agg(jsonb_build_object('kind', k.kind, 'count', k.n, 'next_expiry', k.next_expiry) order by k.kind)
        from (select p.kind, count(*) as n, min(p.expires_at) as next_expiry
                from public.referral_perks p
               where p.user_id = v_uid and p.order_id is null and p.expires_at > now()
               group by p.kind) k
    ), '[]'::jsonb)
  );
end;
$$;

-- Le filleul saisit le code de son parrain (avant son premier achat).
create function public.apply_referral_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_referrer uuid;
  v_phone text;
  v_hash text;
  v_name text;
  v_days integer;
begin
  if private.setting_num('referral_enabled') = 0 then
    raise exception 'Le parrainage est fermé pour le moment.' using hint = 'referral_closed';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Complète ton profil pour utiliser un code.' using hint = 'profile_required';
  end if;

  -- Un seul passage à la fois pour ce membre.
  perform 1 from public.profiles where id = v_uid for update;

  select user_id into v_referrer from public.referral_codes where code = v_code;
  if v_referrer is null then
    raise exception 'Code de parrainage inconnu.' using hint = 'referral_code_unknown';
  end if;
  if v_referrer = v_uid then
    raise exception 'Tu ne peux pas utiliser ton propre code.' using hint = 'referral_self';
  end if;
  if exists (select 1 from public.referrals where referee_id = v_uid) then
    raise exception 'Tu as déjà un parrain.' using hint = 'referral_already';
  end if;
  if exists (select 1 from public.orders o where o.buyer_id = v_uid and o.status <> 'CANCELLED') then
    raise exception 'Le code de parrainage s’ajoute avant ton premier achat.' using hint = 'referral_too_late';
  end if;
  if exists (select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = v_referrer)
                 or (b.blocker_id = v_referrer and b.blocked_id = v_uid)) then
    raise exception 'Code de parrainage inconnu.' using hint = 'referral_code_unknown';
  end if;

  select nullif(btrim(p.phone), '') into v_phone from public.profiles p where p.id = v_uid;
  v_hash := private.phone_hash(v_phone);
  if v_hash is null then
    raise exception 'Ajoute ton numéro de paiement pour utiliser un code.' using hint = 'payment_phone_required';
  end if;
  if v_hash = (select private.phone_hash(p.phone) from public.profiles p where p.id = v_referrer)
     or exists (select 1 from public.referrals where referee_phone_hash = v_hash) then
    raise exception 'Ce numéro a déjà profité du parrainage.' using hint = 'referral_phone_used';
  end if;

  v_days := private.setting_num('referral_perk_days')::integer;
  insert into public.referrals (referrer_id, referee_id, code, referee_phone_hash)
  values (v_referrer, v_uid, v_code, v_hash);
  insert into public.referral_perks (user_id, kind, referral_id, expires_at)
  values (v_uid, 'buyer_fee_waiver', (select id from public.referrals where referee_id = v_uid),
          now() + v_days * interval '1 day');

  select coalesce(nullif(p.first_name, ''), p.username) into v_name from public.profiles p where p.id = v_uid;
  perform private.notify(v_referrer, 'referral', 'Nouveau filleul',
    coalesce(v_name, 'Quelqu’un') || ' a utilisé ton code. Tu seras récompensé quand son premier achat sera reçu.');

  return public.my_referral();
end;
$$;

-- Aperçu des frais de protection avant de commander (écran de paiement) : même règle que
-- orders_set_commission, sans réserver l'avantage.
create function public.quote_buyer_fee(p_seller_id uuid, p_item_price integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_fee integer;
begin
  if p_item_price is null or p_item_price <= 0 then
    raise exception 'Prix invalide.' using hint = 'invalid_price';
  end if;
  v_fee := private.buyer_fee(p_item_price);
  if v_fee > 0 and not private.referral_pair(v_uid, p_seller_id)
     and exists (select 1 from public.referral_perks p
                  where p.user_id = v_uid and p.kind = 'buyer_fee_waiver'
                    and p.order_id is null and p.expires_at > now()) then
    return jsonb_build_object('buyer_fee', 0, 'waived', true);
  end if;
  return jsonb_build_object('buyer_fee', v_fee, 'waived', false);
end;
$$;

revoke all on function public.quote_buyer_fee(uuid, integer) from public, anon;
grant execute on function public.quote_buyer_fee(uuid, integer) to authenticated, service_role;

revoke all on function public.my_referral() from public, anon;
revoke all on function public.apply_referral_code(text) from public, anon;
grant execute on function public.my_referral() to authenticated, service_role;
grant execute on function public.apply_referral_code(text) to authenticated, service_role;

-- Helpers internes : jamais appelables par les clients.
revoke all on function private.buyer_fee(integer), private.phone_hash(text), private.new_referral_code(),
  private.ensure_referral_code(uuid), private.referral_pair(uuid, uuid),
  private.take_perk(uuid, public.referral_perk_kind), private.referral_qualify(public.orders)
  from public, anon, authenticated;
