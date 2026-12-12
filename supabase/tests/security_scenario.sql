-- Tests de non-régression sécurité (audit du 10/12/2026).
-- Lancé par tests/run_local.sh après v4_scenario.sql. Chaque bloc échoue bruyamment si une faille revient.
\set ON_ERROR_STOP 1

-- S1 : aucun membre ne peut TRUNCATE / TRIGGER / REFERENCES une table publique.
do $$
declare r record;
begin
  for r in
    select c.relname, x.priv from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join unnest(array['TRUNCATE', 'TRIGGER', 'REFERENCES']) as x(priv)
     where n.nspname = 'public' and c.relkind in ('r', 'v', 'p')
  loop
    if has_table_privilege('authenticated', 'public.' || quote_ident(r.relname), r.priv)
       or has_table_privilege('anon', 'public.' || quote_ident(r.relname), r.priv) then
      raise exception 'S1 KO : % sur public.%', r.priv, r.relname;
    end if;
  end loop;
  raise notice 'OK  S1 aucun TRUNCATE / TRIGGER / REFERENCES pour anon / authenticated';
end $$;

-- S2 : TRUNCATE de profile_details refusé à un membre.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000005', true);
do $$ begin
  begin
    truncate public.profile_details;
    raise exception 'S2 KO : TRUNCATE accepté';
  exception when insufficient_privilege then
    raise notice 'OK  S2 TRUNCATE profile_details refusé';
  end;
end $$;
rollback;

-- S3 : URL externe refusée dans les photos d'une annonce (insert et update).
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
do $$
declare v_id uuid;
begin
  select id into v_id from public.listings
   where seller_id = 'a0000000-0000-4000-8000-000000000001' and status = 'active' limit 1;
  begin
    update public.listings set photos = array_prepend('https://tracker.example/p.gif', photos) where id = v_id;
    raise exception 'S3 KO : URL externe acceptée';
  exception when raise_exception then
    if sqlerrm like 'S3 KO%' then raise; end if;
  end;
  -- Les photos existantes (même http, annonces historiques) restent modifiables autour.
  update public.listings set title = title || ' ' where id = v_id;
  raise notice 'OK  S3 URL externe refusée, annonce historique toujours modifiable';
end $$;
rollback;

-- S4 : pas plus de 3 commandes non payées en même temps.
begin;
update public.app_settings set value = '1' where key = 'max_pending_orders';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000005', true);
do $$
declare r record; n int := 0; refused int := 0;
begin
  for r in select id from public.listings_public
            where status = 'active' and seller_id <> 'a0000000-0000-4000-8000-000000000005'
              and 'main_propre' = any (delivery_methods) loop
    begin
      perform public.create_order(r.id, 'main_propre', 'wave', null);
      n := n + 1;
    exception when raise_exception then
      if sqlerrm like '%en attente de paiement%' then refused := refused + 1; else raise; end if;
    end;
  end loop;
  if n <> 1 or refused < 1 then
    raise exception 'S4 KO : % commandes créées, % refusées', n, refused;
  end if;
  raise notice 'OK  S4 limite de commandes en attente (1 créée, % refusée(s))', refused;
end $$;
rollback;

-- S5 : rafale de messages bloquée.
begin;
reset role;
update public.app_settings set value = '3' where key = 'max_messages_per_minute';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000005', true);
do $$
declare v_conv uuid; i int; sent int := 0;
begin
  v_conv := public.get_or_create_conversation('a0000000-0000-4000-8000-000000000002', null);
  for i in 1..5 loop
    begin
      insert into public.messages (conversation_id, sender_id, text)
      values (v_conv, 'a0000000-0000-4000-8000-000000000005', 'spam ' || i);
      sent := sent + 1;
    exception when raise_exception then
      if sqlerrm not like '%trop de messages%' then raise; end if;
    end;
  end loop;
  if sent <> 3 then raise exception 'S5 KO : % messages passés sur 5 (limite 3)', sent; end if;
  raise notice 'OK  S5 limite de messages par minute';
end $$;
rollback;

-- S6 : plus d'upload dans chat-photos.
do $$ begin
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
              and cmd = 'INSERT' and coalesce(with_check, '') like '%chat-photos%') then
    raise exception 'S6 KO : upload chat-photos encore ouvert';
  end if;
  raise notice 'OK  S6 upload chat-photos fermé';
end $$;

\echo 'security_scenario : toutes les vérifications sont passées.'
