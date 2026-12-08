-- ReFripe v4.5
-- 1. Toute l'Afrique : pays (code ISO à 2 lettres), ville et commune libres (listes dans l'app).
-- 2. Nom de famille et date de naissance : table privée profile_details (visible par la seule personne).
-- 3. Nouveaux types d'articles (t-shirt, pull, veste, tenue traditionnelle, short, sandales).
-- 4. Fil : un article payé (commande en cours, statut « reserved ») reste visible, marqué « Vendu »
--    dans l'app ; il disparaît à la réception (statut « sold »).

-- 1. Pays / villes ------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_city;
alter table public.profiles drop constraint if exists profiles_country_check;
alter table public.profiles add constraint profiles_country_check check (country ~ '^[A-Z]{2}$');
alter table public.profiles add constraint profiles_city check (char_length(btrim(city)) between 1 and 60);

create or replace function public.complete_signup(
  p_username text,
  p_first_name text,
  p_city text,
  p_district text,
  p_is_adult boolean,
  p_country text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_username text := btrim(coalesce(p_username, ''));
  v_city text := btrim(coalesce(p_city, ''));
  v_country text := upper(coalesce(nullif(btrim(coalesce(p_country, '')), ''), private.city_country(p_city), ''));
  v_phone text;
  p public.profiles;
begin
  if not coalesce(p_is_adult, false) then
    raise exception 'Tu dois avoir au moins 18 ans.' using hint = 'adult_required';
  end if;
  if v_username !~ '^[A-Za-z0-9_.]{3,30}$' then
    raise exception 'Pseudo invalide : 3 à 30 caractères (lettres, chiffres, _ ou .).' using hint = 'invalid_username';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'Choisis ton pays.' using hint = 'invalid_country';
  end if;
  if char_length(v_city) not between 1 and 60 then
    raise exception 'Choisis ta ville.' using hint = 'invalid_city';
  end if;
  if exists (select 1 from public.profiles where lower(username) = lower(v_username) and id <> v_uid) then
    raise exception 'Ce pseudo est déjà pris.' using hint = 'username_taken';
  end if;

  select nullif(btrim(u.phone), '') into v_phone from auth.users u where u.id = v_uid;

  begin
    insert into public.profiles (id, username, first_name, city, district, phone, country)
    values (v_uid, v_username, btrim(coalesce(p_first_name, '')), v_city, btrim(coalesce(p_district, '')), v_phone, v_country)
    on conflict (id) do update
      set username = excluded.username,
          first_name = excluded.first_name,
          city = excluded.city,
          district = excluded.district,
          country = excluded.country,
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

-- 2. Nom et date de naissance (privés) --------------------------------------
create table if not exists public.profile_details (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  last_name  text not null default '' check (char_length(last_name) <= 60),
  birth_date date check (birth_date between date '1900-01-01' and (current_date - interval '18 years')::date),
  updated_at timestamptz not null default now()
);
comment on table public.profile_details is 'Nom de famille et date de naissance : lus et modifiés par la personne seulement.';
alter table public.profile_details enable row level security;
create policy profile_details_own_select on public.profile_details for select to authenticated using (user_id = (select auth.uid()));
create policy profile_details_own_insert on public.profile_details for insert to authenticated with check (user_id = (select auth.uid()));
create policy profile_details_own_update on public.profile_details for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.profile_details from anon;
grant select, insert, update on public.profile_details to authenticated;
grant all on public.profile_details to service_role;

-- 3. Types d'articles ---------------------------------------------------------
alter type public.item_type add value if not exists 'tshirt';
alter type public.item_type add value if not exists 'pull';
alter type public.item_type add value if not exists 'veste';
alter type public.item_type add value if not exists 'traditionnel';
alter type public.item_type add value if not exists 'short';
alter type public.item_type add value if not exists 'sandales';

-- 4. Fil : actives + en cours de vente -------------------------------------
do $mig$
declare
  def text;
begin
  def := pg_get_functiondef('private.search_base(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text)'::regprocedure);
  def := replace(def, $s$where lp.status = 'active'$s$, $s$where lp.status in ('active', 'reserved')$s$);
  execute def;
end
$mig$;
comment on function private.search_base(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text) is
  'Annonces actives ou en cours de vente (affichées « Vendu ») correspondant aux filtres, mes annonces comprises, sauf la dimension p_skip.';
