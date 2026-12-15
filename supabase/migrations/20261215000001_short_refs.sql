-- Identifiants courts : /annonce/k7m3q9xpa2 au lieu de l'UUID entier, et référence de commande « RF-K7M3Q9XPA2 ».
--
-- ref = (48 premiers bits de l'UUID) XOR (48 derniers bits), écrit en base 32 de Crockford, 10 caractères
-- minuscules (sans i, l, o, u). Calculé à l'identique par l'app (app/src/lib/ref.ts) : un lien se construit
-- sans requête, et l'app retrouve l'UUID avec `ref` quand elle ouvre un lien court.
-- Les liens avec l'UUID complet restent valables.

create or replace function public.short_ref(p_id uuid)
returns text
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  alphabet constant text := '0123456789abcdefghjkmnpqrstvwxyz';
  h text := replace(p_id::text, '-', '');
  n bigint := ('x' || left(h, 12))::bit(48)::bigint # ('x' || right(h, 12))::bit(48)::bigint;
  out text := '';
  i int;
begin
  for i in 1..10 loop
    out := substr(alphabet, (n % 32)::int + 1, 1) || out;
    n := n / 32;
  end loop;
  return out;
end;
$$;
grant execute on function public.short_ref(uuid) to anon, authenticated;

alter table public.listings add column if not exists ref text generated always as (public.short_ref(id)) stored;
alter table public.orders add column if not exists ref text generated always as (public.short_ref(id)) stored;
alter table public.conversations add column if not exists ref text generated always as (public.short_ref(id)) stored;
alter table public.profiles add column if not exists ref text generated always as (public.short_ref(id)) stored;

-- Uniques pour les objets créés par l'app (une collision, une chance sur 2^48 par paire, fait échouer
-- l'insertion : on recommence). Profils : l'identifiant vient de l'authentification, index simple.
create unique index if not exists listings_ref_key on public.listings (ref);
create unique index if not exists orders_ref_key on public.orders (ref);
create unique index if not exists conversations_ref_key on public.conversations (ref);
create index if not exists profiles_ref_idx on public.profiles (ref);

grant select (ref) on public.listings to anon, authenticated;
grant select (ref) on public.profiles to anon, authenticated;
grant select (ref) on public.orders to authenticated;
grant select (ref) on public.conversations to authenticated;
