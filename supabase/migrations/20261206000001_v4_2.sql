-- ReFripe v4.2 — retours de la première bêta
--   • pays sur le profil (Côte d'Ivoire / Sénégal), choisi dans des listes à l'inscription
--   • pseudos proposés automatiquement à partir du prénom et du nom (seulement des pseudos libres)
--   • photo de profil (bucket public `avatars`, modifiable dans Réglages › Modifier le profil)

-- ---------------------------------------------------------------------------
-- Pays
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists country text not null default 'CI';

update public.profiles set country = case when city = 'Dakar' then 'SN' else 'CI' end;

alter table public.profiles
  add constraint profiles_country_check check (country in ('CI', 'SN'));

grant select (country) on public.profiles to anon, authenticated;
grant update (country) on public.profiles to authenticated;

-- Ville ↔ pays (les villes ouvertes au lancement ; à étendre ici).
create function private.city_country(p_city text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_city when 'Abidjan' then 'CI' when 'Dakar' then 'SN' else null end;
$$;

-- complete_signup : même contrat qu'en v4, plus p_country (facultatif, déduit de la ville sinon).
drop function if exists public.complete_signup(text, text, text, text, boolean);

create function public.complete_signup(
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
  v_country text := coalesce(nullif(btrim(coalesce(p_country, '')), ''), private.city_country(p_city));
  v_phone text;
  p public.profiles;
begin
  if not coalesce(p_is_adult, false) then
    raise exception 'Tu dois confirmer avoir au moins 18 ans.' using hint = 'adult_required';
  end if;
  if v_username !~ '^[A-Za-z0-9_.]{3,30}$' then
    raise exception 'Pseudo invalide : 3 à 30 caractères (lettres, chiffres, _ ou .).' using hint = 'invalid_username';
  end if;
  if private.city_country(p_city) is null then
    raise exception 'ReFripe est disponible à Abidjan et à Dakar.' using hint = 'invalid_city';
  end if;
  if v_country is distinct from private.city_country(p_city) then
    raise exception 'Cette ville n''est pas dans ce pays.' using hint = 'invalid_country';
  end if;
  if exists (select 1 from public.profiles where lower(username) = lower(v_username) and id <> v_uid) then
    raise exception 'Ce pseudo est déjà pris.' using hint = 'username_taken';
  end if;

  select nullif(btrim(u.phone), '') into v_phone from auth.users u where u.id = v_uid;

  begin
    insert into public.profiles (id, username, first_name, city, district, phone, country)
    values (v_uid, v_username, btrim(coalesce(p_first_name, '')), p_city, btrim(coalesce(p_district, '')), v_phone, v_country)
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

revoke all on function public.complete_signup(text, text, text, text, boolean, text) from public, anon;
grant execute on function public.complete_signup(text, text, text, text, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Pseudos
-- ---------------------------------------------------------------------------
-- Sans accents, minuscules, seulement [a-z0-9].
create function private.slug_part(p text)
returns text
language sql
stable
set search_path = ''
as $$
  select regexp_replace(lower(extensions.unaccent(coalesce(p, ''))), '[^a-z0-9]', '', 'g');
$$;

create function public.username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select btrim(coalesce(p_username, '')) ~ '^[A-Za-z0-9_.]{3,30}$'
     and not exists (
       select 1 from public.profiles
       where lower(username) = lower(btrim(p_username))
         and id is distinct from (select auth.uid())
     );
$$;

-- Jusqu'à 4 pseudos libres à partir du prénom et du nom, dans un ordre stable :
-- prenom.nom, prenomnom, prenom_n, prenom225 / prenom221, puis prenom.nom + 2 chiffres.
create function public.suggest_usernames(p_first_name text, p_last_name text default '', p_country text default 'CI')
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  f text := left(private.slug_part(p_first_name), 16);
  l text := left(private.slug_part(p_last_name), 16);
  code text := case when p_country = 'SN' then '221' else '225' end;
  candidates text[] := '{}';
  result text[] := '{}';
  c text;
  i int;
begin
  if length(f) < 2 then
    return result;
  end if;
  if l <> '' then
    candidates := candidates || (f || '.' || l) || (f || l) || (f || '_' || left(l, 1)) || (left(f, 1) || '.' || l);
  end if;
  candidates := candidates || (f || code) || ('la.' || f) || (f || '.fripe');
  for i in 1..12 loop
    candidates := candidates || ((case when l <> '' then f || '.' || l else f end) || lpad((((hashtext(f || l) & 2147483647) + i * 37) % 100)::text, 2, '0'));
  end loop;

  foreach c in array candidates loop
    c := left(c, 30);
    if length(c) >= 3 and not (c = any(result)) and public.username_available(c) then
      result := result || c;
      exit when cardinality(result) >= 4;
    end if;
  end loop;
  return result;
end;
$$;

revoke all on function public.username_available(text) from public;
revoke all on function public.suggest_usernames(text, text, text) from public;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.suggest_usernames(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Photo de profil : bucket public `avatars`, chemin <uid>/avatar-<horodatage>.jpg
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "avatars: lecture publique"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'avatars');

create policy "avatars: upload dans son dossier"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: mise à jour dans son dossier"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: suppression dans son dossier"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
