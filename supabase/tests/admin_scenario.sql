-- ReFripe — back-office et modération (migration 20261212000006_admin_moderation.sql).
-- Lancé par tests/run_local.sh ; transaction annulée à la fin : rejouable.
-- Acteurs (seed) : Awa = admin, Karim = modérateur, Aïcha = nouvelle vendeuse,
-- Moussa / Fatou / Ndeye = membres qui signalent.
\set ON_ERROR_STOP 1
begin;
update public.app_settings set value = '0.05' where key = 'commission_rate';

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

create temp table t (k text primary key, v uuid);
grant all on t to anon, authenticated;
insert into t values
  ('admin',  'a0000000-0000-4000-8000-000000000001'),
  ('mod',    'a0000000-0000-4000-8000-000000000002'),
  ('r1',     'a0000000-0000-4000-8000-000000000003'),
  ('r2',     'a0000000-0000-4000-8000-000000000004'),
  ('r3',     'a0000000-0000-4000-8000-000000000005'),
  ('newbie', 'a0000000-0000-4000-8000-000000000006');
create function pg_temp.id(p_k text) returns uuid language sql stable as $$ select v from t where k = p_k $$;

insert into public.staff (user_id, role) values (pg_temp.id('admin'), 'admin'), (pg_temp.id('mod'), 'moderateur');
update public.app_settings set value = '3' where key = 'mod_review_first_listings';
update public.app_settings set value = '3' where key = 'mod_report_hide_threshold';

-- A1 : accès fermé aux membres et aux visiteurs
do $$
begin
  perform pg_temp.act(pg_temp.id('r1'));
  assert public.my_staff_role() is null, 'A1 : rôle d’un membre';
  perform pg_temp.expect_error('select public.admin_stats()', 'forbidden');
  perform pg_temp.expect_error('select public.admin_set_setting(''commission_rate'', ''0.2'')', 'forbidden');
  perform pg_temp.expect_error('select * from public.staff', 'permission denied');
  perform pg_temp.expect_error('select * from public.moderation_log', 'permission denied');
  perform pg_temp.expect_error('update public.profiles set suspended_until = null where id = auth.uid()', 'permission denied');
  assert not exists (select 1 from public.app_settings where key like 'mod\_%'), 'A1 : réglages mod_ cachés';
  perform pg_temp.act(null);
  perform pg_temp.expect_error('select public.admin_stats()', 'permission denied');
  perform pg_temp.act(pg_temp.id('mod'));
  assert public.my_staff_role() = 'moderateur', 'A1 : rôle modérateur';
  assert (public.admin_stats() ->> 'members')::int >= 6, 'A1 : stats';
  perform pg_temp.expect_error('select public.admin_settings()', 'forbidden');
  perform pg_temp.expect_error('select public.admin_open_disputes()', 'forbidden');
  perform pg_temp.su();
  perform pg_temp.ok('A1 accès réservé à l’équipe, rôles respectés, colonnes et réglages protégés');
end $$;

-- A2 : premières annonces en vérification, invisibles du catalogue, puis validées
do $$
declare
  n uuid := pg_temp.id('newbie');
  v_id uuid := gen_random_uuid();
  l public.listings;
begin
  perform pg_temp.act(n);
  insert into public.listings (id, seller_id, title, price, size_type, size_value, gender, condition, photos, item_type)
  values (v_id, n, 'Robe wax', 4000, 'haut', 'M', 'femme', 'good', array[n || '/a/0.jpg', n || '/a/1.jpg'], 'robe');
  select * into l from public.listings where id = v_id;
  assert l.status = 'removed' and l.moderation_state = 'pending', 'A2 : première annonce en attente';
  perform pg_temp.act(null);
  assert not exists (select 1 from public.listings_public where id = v_id), 'A2 : invisible du catalogue';
  perform pg_temp.act(pg_temp.id('mod'));
  assert jsonb_array_length(public.admin_pending_listings()) >= 1, 'A2 : dans la file';
  perform public.admin_review_listing(v_id, true, '');
  perform pg_temp.act(null);
  assert exists (select 1 from public.listings_public where id = v_id and status = 'active'), 'A2 : publiée';
  perform pg_temp.su();
  assert exists (select 1 from public.notifications where user_id = n and kind = 'moderation'), 'A2 : notifiée';
  perform pg_temp.ok('A2 première annonce en vérification puis publiée par un modérateur');
end $$;

-- A3 : mot interdit à la modification d'une annonce établie
do $$
declare
  s uuid := pg_temp.id('mod');
  v_id uuid;
begin
  update public.app_settings set value = '0' where key = 'mod_review_first_listings';
  select id into v_id from public.listings where seller_id = s and status = 'active' limit 1;
  perform pg_temp.act(s);
  update public.listings set description = 'Vendu avec un PISTOLET à eau' where id = v_id;
  perform pg_temp.su();
  assert (select moderation_state || '|' || status || '|' || moderation_reason from public.listings where id = v_id)
         = 'pending|removed|Mot à vérifier : pistolet', 'A3 : mot interdit';
  perform pg_temp.act(pg_temp.id('mod'));
  perform pg_temp.expect_error(format('select public.admin_review_listing(%L, false, %L)', v_id, ''), 'invalid_reason');
  perform public.admin_review_listing(v_id, false, 'Article interdit par la charte');
  perform pg_temp.su();
  assert (select moderation_state from public.listings where id = v_id) = 'hidden', 'A3 : retirée';
  perform pg_temp.ok('A3 mot interdit → vérification → retrait motivé');
end $$;

-- A4 : trois signalements de membres différents masquent l'annonce
do $$
declare
  v_id uuid;
  k text;
begin
  select id into v_id from public.listings
   where seller_id = 'a0000000-0000-4000-8000-000000000004' and status = 'active' limit 1;
  foreach k in array array['r1', 'r3'] loop
    perform pg_temp.act(pg_temp.id(k));
    insert into public.reports (reporter_id, listing_id, reason, details) values (pg_temp.id(k), v_id, 'scam', 'Prix trop bas');
  end loop;
  perform pg_temp.su();
  assert (select status from public.listings where id = v_id) = 'active', 'A4 : 2 signalements, toujours visible';
  perform pg_temp.act(pg_temp.id('newbie'));
  insert into public.reports (reporter_id, listing_id, reason) values (pg_temp.id('newbie'), v_id, 'counterfeit');
  perform pg_temp.su();
  assert (select moderation_state from public.listings where id = v_id) = 'pending', 'A4 : masquée au 3e';
  perform pg_temp.act(pg_temp.id('mod'));
  assert jsonb_array_length((select e -> 'reports' from jsonb_array_elements(public.admin_pending_listings()) e
                              where e ->> 'id' = v_id::text)) = 3, 'A4 : signalements dans la file';
  perform public.admin_review_listing(v_id, true, 'Vérifié : vrai article');
  perform pg_temp.su();
  assert (select count(*) from public.reports where listing_id = v_id and status = 'dismissed') = 3, 'A4 : signalements classés';
  perform pg_temp.ok('A4 seuil de signalements, file de modération, signalements classés à la validation');
end $$;

-- A5 : suspension, blocage des actions, contestation acceptée
do $$
declare
  n uuid := pg_temp.id('newbie');
  v_sid uuid;
begin
  perform pg_temp.act(pg_temp.id('mod'));
  perform pg_temp.expect_error(format('select public.admin_sanction(%L, ''ban'', ''Arnaques répétées'')', n), 'admin');
  perform pg_temp.expect_error(format('select public.admin_sanction(%L, ''suspension'', ''Trop long'', 90)', n), 'réservée aux admins');
  perform pg_temp.expect_error(format('select public.admin_sanction(%L, ''warning'', ''Test équipe'')', pg_temp.id('admin')), 'équipe');
  v_sid := public.admin_sanction(n, 'suspension', 'Insultes dans le chat', 7);
  perform pg_temp.act(n);
  perform pg_temp.expect_error(format($q$
    insert into public.listings (seller_id, title, price, size_type, size_value, gender, condition, photos, item_type)
    values (%L, 'Jupe', 3000, 'haut', 'M', 'femme', 'good', array[%L, %L], 'jupe')$q$, n, n || '/b/0.jpg', n || '/b/1.jpg'),
    'suspendu');
  assert (select (e ->> 'can_appeal')::boolean from jsonb_array_elements(public.my_sanctions()) e) , 'A5 : contestable';
  perform pg_temp.expect_error(format('select public.appeal_sanction(%L, ''non'')', v_sid), 'invalid_text');
  perform public.appeal_sanction(v_sid, 'Je ne suis pas l’auteure de ces messages.');
  perform pg_temp.expect_error(format('select public.appeal_sanction(%L, ''Encore une fois svp'')', v_sid), 'invalid_state');
  perform pg_temp.act(pg_temp.id('mod'));
  perform pg_temp.expect_error('select public.admin_pending_appeals()', 'forbidden');
  perform pg_temp.act(pg_temp.id('admin'));
  assert jsonb_array_length(public.admin_pending_appeals()) = 1, 'A5 : contestation en attente';
  perform public.admin_decide_appeal(v_sid, true, 'Messages d’un autre compte.');
  perform pg_temp.su();
  assert (select suspended_until from public.profiles where id = n) is null, 'A5 : suspension levée';
  assert (select appeal_status from public.sanctions where id = v_sid) = 'accepted', 'A5 : contestation acceptée';
  perform pg_temp.ok('A5 suspension (limites du modérateur), actions bloquées, contestation acceptée par un admin');
end $$;

-- A6 : bannissement par un admin, annonces masquées puis restaurées à la réouverture
do $$
declare
  s uuid := 'a0000000-0000-4000-8000-000000000005';
  v_sid uuid;
  v_n integer;
  v_conv uuid;
begin
  select count(*) into v_n from public.listings where seller_id = s and status = 'active';
  assert v_n >= 1, 'A6 : annonces actives au départ';
  perform pg_temp.act(pg_temp.id('admin'));
  v_sid := public.admin_sanction(s, 'ban', 'Contrefaçons répétées');
  perform pg_temp.su();
  assert (select count(*) from public.listings where seller_id = s and moderation_state = 'owner_banned') = v_n, 'A6 : annonces masquées';
  select id into v_conv from public.conversations where s in (user_a, user_b) limit 1;
  if v_conv is not null then
    perform pg_temp.act(s);
    perform pg_temp.expect_error(format('insert into public.messages (conversation_id, sender_id, text) values (%L, %L, ''Bonjour'')', v_conv, s), 'fermé');
  end if;
  perform pg_temp.act(pg_temp.id('mod'));
  perform pg_temp.expect_error(format('select public.admin_lift_sanction(%L)', v_sid), 'admin');
  perform pg_temp.act(pg_temp.id('admin'));
  perform public.admin_lift_sanction(v_sid, 'Erreur de compte');
  perform pg_temp.su();
  assert (select banned_at from public.profiles where id = s) is null, 'A6 : compte rouvert';
  assert (select count(*) from public.listings where seller_id = s and status = 'active') = v_n, 'A6 : annonces restaurées';
  perform pg_temp.ok('A6 bannissement réservé aux admins, annonces masquées puis restaurées');
end $$;

-- A7 : réglages, recherche de membres, journal
do $$
begin
  perform pg_temp.act(pg_temp.id('admin'));
  perform pg_temp.expect_error('select public.admin_set_setting(''commission_rate'', ''"dix"'')', 'invalid_value');
  perform pg_temp.expect_error('select public.admin_set_setting(''commission_rate'', ''0.9'')', 'invalid_value');
  perform pg_temp.expect_error('select public.admin_set_setting(''nouvelle_cle'', ''1'')', 'not_found');
  perform public.admin_set_setting('commission_rate', '0.06');
  assert (select (e ->> 'username') from jsonb_array_elements(public.admin_find_members('aich')) e limit 1) = 'Aicha_225', 'A7 : recherche';
  assert (select e ->> 'phone' from jsonb_array_elements(public.admin_find_members('0700000006')) e limit 1) is not null, 'A7 : téléphone pour l’admin';
  perform pg_temp.act(pg_temp.id('mod'));
  assert (select e ->> 'phone' from jsonb_array_elements(public.admin_find_members('aich')) e limit 1) is null, 'A7 : pas de téléphone pour un modérateur';
  assert jsonb_array_length(public.admin_log(500)) >= 8, 'A7 : journal';
  assert exists (select 1 from jsonb_array_elements(public.admin_log(500)) e
                  where e ->> 'action' = 'setting_changed' and e -> 'details' ->> 'old' = '0.05'), 'A7 : ancienne valeur journalisée';
  perform pg_temp.su();
  perform pg_temp.ok('A7 réglages validés et journalisés, recherche de membres, téléphone selon le rôle');
end $$;

-- A8 : litige tranché par le support, commande remboursée, deux parties notifiées
do $$
declare
  b uuid := pg_temp.id('mod');
  v_order uuid;
begin
  insert into public.staff (user_id, role) values (pg_temp.id('r1'), 'support');
  select id into v_order from public.orders where buyer_id = b and status = 'SHIPPED' limit 1;
  perform private.transition_order(v_order, 'DELIVERED', 'system');
  perform pg_temp.act(b);
  perform public.open_dispute(v_order, 'not_as_described', 'Taille différente de l’annonce');
  perform pg_temp.act(pg_temp.id('r1'));
  assert jsonb_array_length(public.admin_open_disputes()) = 1, 'A8 : litige visible par le support';
  perform pg_temp.expect_error('select public.admin_pending_listings()', 'forbidden');
  perform pg_temp.expect_error(format('select public.admin_resolve_dispute(%L, ''buyer'', '''')', v_order), 'invalid_reason');
  perform public.admin_resolve_dispute(v_order, 'buyer', 'Photos de l’acheteuse probantes');
  perform pg_temp.su();
  assert (select status from public.orders where id = v_order) = 'REFUNDED', 'A8 : remboursée';
  assert (select outcome from public.disputes where order_id = v_order) = 'buyer', 'A8 : issue enregistrée';
  assert (select count(*) from public.notifications where order_id = v_order and title = 'Litige clôturé') = 2, 'A8 : deux notifications';
  perform pg_temp.ok('A8 litige tranché par le support, commande remboursée, parties notifiées');
end $$;

\echo 'admin_scenario : toutes les vérifications sont passées.'
rollback;
