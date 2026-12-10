-- ReFripe : durcissement de sécurité (audit du 10/12/2026).
--
-- 1. profile_details : TRUNCATE / TRIGGER / REFERENCES / DELETE retirés aux membres
--    (TRUNCATE ignore la RLS : n'importe quel compte pouvait effacer toutes les adresses).
--    Même nettoyage sur toutes les tables publiques, et pour les tables créées plus tard.
-- 2. Annonces : plus d'URL externe ajoutée aux photos (pixel de traçage, contenu hors modération).
-- 3. Limites anti-abus : commandes en attente, nouvelles conversations, messages, annonces, signalements.
-- 4. Storage : plus d'upload dans chat-photos (fonction retirée), quota d'objets par membre
--    dans listing-photos et avatars (buckets publics = hébergement gratuit sinon).

-- ---------------------------------------------------------------------------
-- 1. Privilèges dangereux
-- ---------------------------------------------------------------------------
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
revoke delete on public.profile_details from anon, authenticated;
revoke all on public.profile_details from anon;

-- Tables futures : jamais TRUNCATE / TRIGGER / REFERENCES pour les clés publiques.
alter default privileges for role postgres in schema public
  revoke truncate, trigger, references on tables from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Photos d'annonce : chemins du Storage uniquement
--    Une URL http(s) n'est acceptée que si elle figurait déjà dans l'annonce
--    (annonces historiques / démo). Ne s'applique qu'aux requêtes des membres.
-- ---------------------------------------------------------------------------
create or replace function private.listings_guard_photos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new; -- service_role, seed, migrations
  end if;
  if exists (
    select 1 from unnest(new.photos) as p(path)
    where p.path ~* '^[a-z][a-z0-9+.-]*:'            -- toute URL (http, https, data, javascript…)
      and (tg_op = 'INSERT' or not (p.path = any (coalesce(old.photos, '{}'::text[]))))
  ) then
    raise exception 'Les photos doivent être envoyées depuis l’app.' using hint = 'invalid_photo';
  end if;
  if exists (select 1 from unnest(new.photos) as p(path) where p.path like '%..%') then
    raise exception 'Chemin de photo invalide.' using hint = 'invalid_photo';
  end if;
  return new;
end;
$$;

drop trigger if exists listings_guard_photos on public.listings;
create trigger listings_guard_photos
  before insert or update of photos on public.listings
  for each row execute function private.listings_guard_photos();

-- ---------------------------------------------------------------------------
-- 3. Limites anti-abus (valeurs dans app_settings, modifiables sans déploiement)
-- ---------------------------------------------------------------------------
insert into public.app_settings (key, value, description) values
  ('max_pending_orders',      '3',  'Commandes non payées simultanées par acheteuse'),
  ('max_new_convs_per_hour',  '30', 'Nouvelles conversations par membre et par heure'),
  ('max_messages_per_minute', '20', 'Messages par membre et par minute'),
  ('max_listings_per_day',    '40', 'Annonces publiées par membre sur 24 h'),
  ('max_reports_per_day',     '20', 'Signalements par membre sur 24 h'),
  ('max_storage_objects',     '400','Fichiers par membre et par bucket public')
on conflict (key) do nothing;

create index if not exists orders_buyer_pending_idx
  on public.orders (buyer_id) where status = 'PAYMENT_PENDING';
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);
create index if not exists reports_reporter_idx on public.reports (reporter_id, created_at desc);
create index if not exists conversations_created_idx on public.conversations (user_a, created_at desc);

create or replace function private.rate_limit_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_n integer;
begin
  if v_uid is null then
    return new; -- service_role, cron, seed
  end if;

  if tg_table_name = 'orders' then
    select count(*) into v_n from public.orders
     where buyer_id = new.buyer_id and status = 'PAYMENT_PENDING';
    if v_n >= private.setting_num('max_pending_orders') then
      raise exception 'Tu as déjà des commandes en attente de paiement : règle-les ou annule-les d’abord.'
        using hint = 'rate_limited';
    end if;

  elsif tg_table_name = 'conversations' then
    select count(*) into v_n from public.conversations
     where v_uid in (user_a, user_b) and created_at > now() - interval '1 hour';
    if v_n >= private.setting_num('max_new_convs_per_hour') then
      raise exception 'Trop de nouvelles conversations : réessaie dans un moment.' using hint = 'rate_limited';
    end if;

  elsif tg_table_name = 'messages' then
    select count(*) into v_n from public.messages
     where sender_id = new.sender_id and created_at > clock_timestamp() - interval '1 minute';
    if v_n >= private.setting_num('max_messages_per_minute') then
      raise exception 'Tu envoies trop de messages : patiente une minute.' using hint = 'rate_limited';
    end if;

  elsif tg_table_name = 'listings' then
    select count(*) into v_n from public.listings
     where seller_id = new.seller_id and created_at > now() - interval '24 hours';
    if v_n >= private.setting_num('max_listings_per_day') then
      raise exception 'Limite d’annonces atteinte pour aujourd’hui.' using hint = 'rate_limited';
    end if;

  elsif tg_table_name = 'reports' then
    select count(*) into v_n from public.reports
     where reporter_id = new.reporter_id and created_at > now() - interval '24 hours';
    if v_n >= private.setting_num('max_reports_per_day') then
      raise exception 'Limite de signalements atteinte pour aujourd’hui.' using hint = 'rate_limited';
    end if;
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['orders', 'conversations', 'messages', 'listings', 'reports'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_rate_limit', t);
    execute format(
      'create trigger %I before insert on public.%I for each row execute function private.rate_limit_guard()',
      t || '_rate_limit', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Storage
-- ---------------------------------------------------------------------------
-- chat-photos : l'envoi de photos dans le chat est retiré (v4.5) ; l'upload restait ouvert.
drop policy if exists "chat-photos: upload dans son dossier" on storage.objects;

-- Quota vérifié en security definer (les membres n'ont pas EXECUTE sur private.setting_num).
create or replace function private.storage_quota_ok(p_bucket text, p_max integer default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) < coalesce(p_max, private.setting_num('max_storage_objects')::integer)
    from storage.objects
   where bucket_id = p_bucket
     and (storage.foldername(name))[1] = (select auth.uid())::text;
$$;
revoke all on function private.storage_quota_ok(text, integer) from public, anon;
grant execute on function private.storage_quota_ok(text, integer) to authenticated;

drop policy if exists "listing-photos: upload dans son dossier" on storage.objects;
create policy "listing-photos: upload dans son dossier"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.storage_quota_ok('listing-photos')
  );

drop policy if exists "avatars: upload dans son dossier" on storage.objects;
create policy "avatars: upload dans son dossier"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.storage_quota_ok('avatars', 20)
  );
