-- ReFripe — analyse automatique des photos (migration 20261212000007_photo_scan.sql).
-- Lancé par tests/run_local.sh ; transaction annulée à la fin : rejouable.
\set ON_ERROR_STOP 1
begin;

create function pg_temp.act(p_uid uuid)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('role', case when p_uid is null then 'anon' else 'authenticated' end, true);
end;
$$;
create function pg_temp.su()
returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;
create function pg_temp.expect_error(p_sql text, p_expected text)
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if strpos(sqlerrm, p_expected) = 0 then
      raise exception 'expect_error: « % » a échoué avec « % » au lieu de « % »', p_sql, sqlerrm, p_expected;
    end if;
    return;
  end;
  raise exception 'expect_error: « % » aurait dû échouer (« % »)', p_sql, p_expected;
end;
$$;
create function pg_temp.ok(p_msg text) returns void language plpgsql as $$ begin raise notice 'OK  %', p_msg; end $$;


-- P1 : une annonce publiée ou dont les photos changent est « à analyser »
do $$
declare
  v_l uuid := 'b0000000-0000-4000-8000-000000000007';
begin
  perform pg_temp.su();
  assert (select photo_scan from public.listings where id = v_l) = 'pending', 'P1 : annonce du seed à analyser';
  update public.listings set photo_scan = 'clean' where id = v_l;
  update public.listings set photos = photos || array['a0000000-0000-4000-8000-000000000001/x/9.jpg'] where id = v_l;
  assert (select photo_scan from public.listings where id = v_l) = 'pending', 'P1 : photos changées, de nouveau à analyser';
  update public.listings set title = title || ' ' where id = v_l;
  assert (select photo_scan from public.listings where id = v_l) = 'pending', 'P1 : titre seul, état inchangé';
  perform pg_temp.ok('P1 nouvelle annonce / photos changées : analyse en attente');
end;
$$;

-- P2 : seul le service (service_role) écrit le résultat
do $$
declare
  v_l uuid := 'b0000000-0000-4000-8000-000000000007';
begin
  perform pg_temp.act('a0000000-0000-4000-8000-000000000001');
  perform pg_temp.expect_error(format($q$select public.photo_scan_result(%L, 'clean')$q$, v_l), 'permission denied');
  perform pg_temp.act(null);
  perform pg_temp.expect_error(format($q$select public.photo_scan_result(%L, 'clean')$q$, v_l), 'permission denied');
  perform pg_temp.su();
  assert not has_function_privilege('authenticated', 'public.photo_scan_result(uuid, text, text[], jsonb)', 'execute'), 'P2 : fermé aux membres';
  assert has_function_privilege('service_role', 'public.photo_scan_result(uuid, text, text[], jsonb)', 'execute'), 'P2 : ouvert au service';
  perform pg_temp.ok('P2 résultat réservé au service');
end;
$$;

-- P3 : photo saine → rien ne change ; photo signalée → en vérification + journal
do $$
declare
  v_l uuid := 'b0000000-0000-4000-8000-000000000007';
  l public.listings;
begin
  perform pg_temp.su();
  set local role service_role;
  perform public.photo_scan_result(v_l, 'clean');
  reset role;
  select * into l from public.listings where id = v_l;
  assert l.photo_scan = 'clean' and l.status = 'active' and l.photo_scanned_at is not null, 'P3 : saine, en ligne';

  set local role service_role;
  perform public.photo_scan_result(v_l, 'flagged', array['nudité'], '{"scores": {"sexual": 0.93}}');
  reset role;
  select * into l from public.listings where id = v_l;
  assert l.photo_scan = 'flagged' and l.status = 'removed' and l.moderation_state = 'pending', 'P3 : en vérification';
  assert l.moderation_reason like '%analyse automatique : nudité%', 'P3 : motif : ' || l.moderation_reason;
  assert exists (select 1 from public.moderation_log where action = 'photo_scan_flag' and target_id = v_l::text
                  and details -> 'scores' ->> 'sexual' = '0.93'), 'P3 : journal';

  -- La file de l'équipe montre le résultat
  insert into public.staff (user_id, role) values ('a0000000-0000-4000-8000-000000000002', 'moderateur') on conflict do nothing;
  perform pg_temp.act('a0000000-0000-4000-8000-000000000002');
  assert exists (select 1 from jsonb_array_elements(public.admin_pending_listings()) e
                  where e ->> 'id' = v_l::text and e -> 'photo_scan_labels' ? 'nudité'), 'P3 : visible dans la file';
  perform pg_temp.su();
  perform pg_temp.expect_error(format($q$select public.photo_scan_result(%L, 'bizarre')$q$, v_l), 'inconnu');
  perform pg_temp.ok('P3 saine / signalée (vérification, journal, file de l’équipe)');
end;
$$;

-- P4 : une annonce réservée n'est pas retirée (commande en cours), le journal garde la trace
do $$
declare
  v_l uuid := 'b0000000-0000-4000-8000-000000000009';
begin
  perform pg_temp.su();
  update public.listings set status = 'reserved' where id = v_l;
  set local role service_role;
  perform public.photo_scan_result(v_l, 'flagged', array['violence']);
  reset role;
  assert (select status from public.listings where id = v_l) = 'reserved', 'P4 : reste réservée';
  assert exists (select 1 from public.moderation_log where action = 'photo_scan_flag' and target_id = v_l::text), 'P4 : journal';
  perform pg_temp.ok('P4 annonce réservée : journal seulement');
end;
$$;

-- P5 : analyse désactivée → les nouvelles photos ne sont pas mises en attente
do $$
declare
  v_l uuid := 'b0000000-0000-4000-8000-000000000008';
begin
  perform pg_temp.su();
  update public.app_settings set value = '0' where key = 'mod_photo_scan_enabled';
  update public.listings set photos = photos || array['x/y/z.jpg'] where id = v_l;
  assert (select photo_scan from public.listings where id = v_l) = 'skipped', 'P5 : désactivée';
  perform pg_temp.ok('P5 réglage mod_photo_scan_enabled');
end;
$$;

rollback;
\echo 'photo_scan_scenario : toutes les vérifications sont passées.'
