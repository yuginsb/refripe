-- ReFripe — scénario de vérification de la migration v4 (docs/API-v4.md).
-- S'exécute sur une base où stubs + migrations + seed sont appliqués
-- (supabase/tests/run_local.sh), dans une transaction annulée à la fin : rejouable.
-- Chaque vérification lève une erreur (ASSERT / exception) si elle échoue.
--
-- Acteurs : Sali (vendeuse, compte e-mail, Cocody), Nina (vendeuse, Plateau),
-- Bea (acheteuse), Cora (acheteuse sans téléphone), Xavi (membre qui bloque / est bloqué).

\set ON_ERROR_STOP 1
begin;

-- ---------------------------------------------------------------------------
-- Outils
-- ---------------------------------------------------------------------------
-- Agir en tant que : uuid → rôle authenticated + sub ; null → anon.
create function pg_temp.act(p_uid uuid)
returns void language plpgsql as $$
begin
  if p_uid is null then
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claim.sub', p_uid::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end;
$$;

create function pg_temp.su()
returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

-- Exécute p_sql et vérifie qu'il échoue avec un message contenant p_expected.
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

create temp table ids (k text primary key, v uuid);
grant all on ids to anon, authenticated;
create function pg_temp.id(p_k text) returns uuid language sql stable as $$ select v from ids where k = p_k $$;
create function pg_temp.ok(p_msg text) returns void language plpgsql as $$ begin raise notice 'OK  %', p_msg; end $$;

-- Modération (12/2026) : ce scénario publie sans vérification préalable (testée dans admin_scenario.sql).
update public.app_settings set value = '0' where key = 'mod_review_first_listings';
-- Base propre pour des compteurs déterministes : les annonces du seed sortent du catalogue.
update public.listings set status = 'removed' where status <> 'removed';
-- Ce scénario vérifie la tarification v4 (10 %, sans frais acheteur) : on la remet en place.
-- Les frais de protection et le parrainage ont leur propre scénario (tests/referral_scenario.sql).
update public.app_settings set value = '0.10' where key = 'commission_rate';
update public.app_settings set value = '0' where key in ('buyer_fee_rate', 'buyer_fee_min');

-- Utilisatrices (auth) : Sali et Bea par e-mail, Cora par Google, aucune n'a de téléphone.
insert into auth.users (id, aud, role, email, raw_app_meta_data) values
  ('c0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'sali@example.test', '{"provider":"email"}'),
  ('c0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'nina@example.test', '{"provider":"email"}'),
  ('c0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'bea@example.test',  '{"provider":"email"}'),
  ('c0000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'cora@example.test', '{"provider":"google"}'),
  ('c0000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'xavi@example.test', '{"provider":"apple"}');
insert into ids values
  ('sali', 'c0000000-0000-4000-8000-000000000001'), ('nina', 'c0000000-0000-4000-8000-000000000002'),
  ('bea',  'c0000000-0000-4000-8000-000000000003'), ('cora', 'c0000000-0000-4000-8000-000000000004'),
  ('xavi', 'c0000000-0000-4000-8000-000000000005');

-- ===========================================================================
-- 1. Comptes sans téléphone, numéro de paiement
-- ===========================================================================
do $$
declare
  p public.profiles;
begin
  perform pg_temp.act(pg_temp.id('sali'));
  p := public.complete_signup('Sali_Fripe', 'Sali', 'Abidjan', 'Cocody', true);
  assert p.id = pg_temp.id('sali') and p.username = 'Sali_Fripe' and p.phone is null, 'complete_signup sans téléphone';
  assert not public.has_payment_phone(), 'has_payment_phone = false au départ';
  perform pg_temp.expect_error($q$select public.set_payment_phone('0707070707')$q$, 'Numéro invalide');
  perform pg_temp.expect_error($q$select public.set_payment_phone('+22507070707')$q$, 'Numéro invalide');
  perform public.set_payment_phone('+225 07 07 07 07 07');
  assert public.has_payment_phone(), 'has_payment_phone = true après set_payment_phone';
  -- relancer complete_signup ne perd pas le numéro
  p := public.complete_signup('Sali_Fripe', 'Sali', 'Abidjan', 'Cocody', true);
  assert p.phone = '+2250707070707', 'numéro conservé : ' || coalesce(p.phone, 'null');

  perform pg_temp.act(pg_temp.id('nina'));
  perform public.complete_signup('Nina_Dressing', 'Nina', 'Abidjan', 'Plateau', true);
  perform public.set_payment_phone('00221 77 123 45 67');
  perform pg_temp.su();
  assert (select phone from public.profiles where id = pg_temp.id('nina')) = '+221771234567', 'normalisation 00221';

  perform pg_temp.act(pg_temp.id('bea'));
  perform public.complete_signup('Bea_225', 'Béa', 'Abidjan', 'Marcory', true);
  perform pg_temp.act(pg_temp.id('cora'));
  perform public.complete_signup('Cora.dk', 'Cora', 'Dakar', 'Almadies', true);
  perform pg_temp.act(pg_temp.id('xavi'));
  perform public.complete_signup('Xavi_x', 'Xavi', 'Abidjan', 'Yopougon', true);
  perform pg_temp.su();
  perform pg_temp.ok('complete_signup sans téléphone, set_payment_phone / has_payment_phone');
end;
$$;

-- ===========================================================================
-- 2. Réglages
-- ===========================================================================
do $$
declare
  c jsonb;
begin
  perform pg_temp.act(null); -- anon
  c := public.app_config();
  assert c @> '{"commission_rate": 0.10, "min_photos": 1, "max_photos": 8, "escrow_hours": 72, "reservation_hours": 2,
               "delivery_fees": {"main_propre": 0, "relais": 1000, "yango": 2500}}'::jsonb, 'app_config : ' || c::text;
  assert (select count(*) from public.app_settings) >= 21, 'app_settings lisible par anon'; -- 8 + 6 limites anti-abus (sécurité 12/2026) + 7 frais/parrainage
  perform pg_temp.act(pg_temp.id('bea'));
  assert (select (value #>> '{}')::numeric from public.app_settings where key = 'commission_rate') = 0.10, 'lecture authenticated';
  perform pg_temp.expect_error($q$update public.app_settings set value = '0' where key = 'commission_rate'$q$, 'permission denied');
  perform pg_temp.expect_error($q$insert into public.app_settings (key, value) values ('x', '1')$q$, 'permission denied');
  perform pg_temp.su();
  perform pg_temp.expect_error($q$select private.setting_num('inconnu')$q$, 'Réglage manquant');
  perform pg_temp.ok('app_settings / app_config / setting_num');
end;
$$;

-- ===========================================================================
-- 3. Annonces : photos, défauts, vue publique
-- ===========================================================================
do $$
declare
  s uuid := pg_temp.id('sali');
  n uuid := pg_temp.id('nina');
begin
  perform pg_temp.act(s);
  -- Aucune photo : refusé (1 photo minimum depuis 20270102000002_sell_faster)
  perform pg_temp.expect_error(format($q$
    insert into public.listings (seller_id, title, price, size_type, size_value, gender, condition, photos, item_type)
    values (%L, 'Robe test', 3000, 'haut', 'M', 'femme', 'good', array[]::text[], 'robe')$q$, s),
    'photos_count: 1 photo minimum');
  -- défaut visible sans commentaire : refusé
  perform pg_temp.expect_error(format($q$
    insert into public.listings (seller_id, title, price, size_type, size_value, gender, condition, photos, item_type, defect_level)
    values (%L, 'Robe test', 3000, 'haut', 'M', 'femme', 'good', array[%L, %L], 'robe', 'visible')$q$, s, s || '/x/0.jpg', s || '/x/1.jpg'),
    'defect_comment');
  perform pg_temp.expect_error(format($q$
    insert into public.listings (seller_id, title, price, size_type, size_value, gender, condition, photos, item_type, defect_level, defect_comment)
    values (%L, 'Robe test', 3000, 'haut', 'M', 'femme', 'good', array[%L, %L], 'robe', 'minor', ' a ')$q$, s, s || '/x/0.jpg', s || '/x/1.jpg'),
    'defect_comment');

  -- Annonces de Sali (Cocody)
  insert into public.listings (id, seller_id, title, description, price, size_type, size_value, gender, condition, brand, color,
                               photos, item_type, negotiable, min_offer, delivery_methods, defect_level, defect_comment)
  values
    ('d0000000-0000-4000-8000-000000000001', s, 'Robe en bazin brodé', 'Portée une fois.', 5000, 'haut', 'M', 'femme', 'very_good', '', 'Bleu',
     array[s || '/l1/0.jpg', s || '/l1/1.jpg', s || '/l1/2.jpg'], 'robe', true, 4000, '{yango,main_propre}', 'minor', 'Petit fil tiré'),
    ('d0000000-0000-4000-8000-000000000002', s, 'Chemise lin', '', 4505, 'haut', 'L', 'homme', 'good', 'Zara', 'Blanc',
     array[s || '/l2/0.jpg', s || '/l2/1.jpg', s || '/l2/2.jpg'], 'chemise', false, null, '{yango,main_propre}', 'none', null),
    ('d0000000-0000-4000-8000-000000000003', s, 'Baskets Adidas', '', 8000, 'chaussures', '42', 'homme', 'good', 'Adidas', 'Noir',
     array[s || '/l3/0.jpg', s || '/l3/1.jpg', s || '/l3/2.jpg'], 'chaussures', false, null, '{yango}', 'none', null),
    ('d0000000-0000-4000-8000-000000000007', s, 'Jupe plissée', '', 3000, 'pantalon', '38', 'femme', 'good', '', 'Noir',
     array[s || '/l7/0.jpg', s || '/l7/1.jpg', s || '/l7/2.jpg'], 'jupe', false, null, '{yango}', 'none', null),
    ('d0000000-0000-4000-8000-000000000008', s, 'Top dentelle', '', 2500, 'haut', 'S', 'femme', 'excellent', '', 'Rose',
     array[s || '/l8/0.jpg', s || '/l8/1.jpg'], 'haut', false, null, '{yango}', 'none', null),
    ('d0000000-0000-4000-8000-000000000009', s, 'Sac raphia', '', 6000, 'unique', 'Taille unique', 'femme', 'very_good', '', 'Beige',
     array[s || '/l9/0.jpg', s || '/l9/1.jpg', s || '/l9/2.jpg'], 'sac', false, null, '{yango}', 'none', null);

  -- Annonces de Nina (Plateau)
  perform pg_temp.act(n);
  insert into public.listings (id, seller_id, title, description, price, size_type, size_value, gender, condition, brand, color,
                               photos, item_type, delivery_methods)
  values
    ('d0000000-0000-4000-8000-000000000004', n, 'Pagne 6 yards Vlisco', 'Motif hirondelles', 7000, 'unique', 'Taille unique', 'femme', 'new_with_tags', 'Vlisco', 'Orange',
     array[n || '/l4/0.jpg', n || '/l4/1.jpg'], 'pagne', '{main_propre}'),
    ('d0000000-0000-4000-8000-000000000005', n, 'Sandales cuir', 'Cuir tressé, style Bazín de fête', 3500, 'chaussures', '39', 'femme', 'very_good', '', 'Marron',
     array[n || '/l5/0.jpg', n || '/l5/1.jpg'], 'chaussures', '{main_propre}'),
    ('d0000000-0000-4000-8000-000000000006', n, 'Robe pagne cintrée', '', 6000, 'haut', 'M', 'femme', 'excellent', 'Wax local', 'Vert',
     array[n || '/l6/0.jpg', n || '/l6/1.jpg'], 'robe', '{main_propre}');

  -- Retirer une photo sous le minimum : refusé ; 9 photos : refusé (max 8)
  perform pg_temp.expect_error($q$update public.listings set photos = array[]::text[] where id = 'd0000000-0000-4000-8000-000000000004'$q$,
    'photos_count: 1 photo minimum');
  perform pg_temp.su();
  update public.app_settings set value = '3' where key = 'max_photos';
  perform pg_temp.act(n);
  perform pg_temp.expect_error(format($q$update public.listings set photos = array[%L, %L, %L, %L] where id = 'd0000000-0000-4000-8000-000000000004'$q$,
    n || '/a.jpg', n || '/b.jpg', n || '/c.jpg', n || '/d.jpg'), 'photos_count: 3 photos maximum');
  perform pg_temp.su();
  update public.app_settings set value = '8' where key = 'max_photos';

  -- Vue publique : defect_level, item_type, size_value ; jamais min_offer
  perform pg_temp.act(null);
  assert (select defect_level from public.listings_public where id = 'd0000000-0000-4000-8000-000000000001') = 'minor', 'vue : defect_level';
  assert (select item_type::text || '/' || size_value from public.listings_public where id = 'd0000000-0000-4000-8000-000000000005') = 'chaussures/39', 'vue : item_type, size_value';
  assert not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'listings_public' and column_name = 'min_offer'), 'vue : pas de min_offer';
  perform pg_temp.su();
  perform pg_temp.ok('photos min/max (réglages), defect_level + commentaire, listings_public');
end;
$$;

-- ===========================================================================
-- 4. Recherche et facettes
-- ===========================================================================
do $$
declare
  f jsonb;
  v_ids text[];
begin
  perform pg_temp.act(pg_temp.id('bea'));

  -- Accents et casse : "Bazin" / "bazín" → titre (Robe en bazin) + description (Bazín)
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_query => 'Bazin');
  -- bazin est aussi un synonyme (robe, ensemble) : robe pagne cintrée (6) remonte aussi
  assert v_ids = '{1,5,6}', 'Bazin : ' || v_ids::text;
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_query => 'bazín');
  assert v_ids = '{1,5,6}', 'bazín : ' || v_ids::text;
  -- Plusieurs mots : tous doivent correspondre
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_query => 'BRODÉ bazin');
  assert v_ids = '{1}', 'brodé bazin : ' || v_ids::text;
  -- Marque, couleur
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_query => 'vlisco');
  assert v_ids = '{4}', 'vlisco : ' || v_ids::text;
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_query => 'marron');
  assert v_ids = '{5}', 'marron : ' || v_ids::text;

  -- Synonymes
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_query => 'wax');
  assert v_ids = '{1,4,6}', 'wax → pagne, robe, ensemble : ' || v_ids::text;
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_query => 'tissu');
  assert v_ids = '{4}', 'tissu → pagne : ' || v_ids::text;
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_query => 'Basket');
  assert v_ids = '{3,5}', 'basket → chaussures : ' || v_ids::text;
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_query => 'sandale');
  assert v_ids = '{3,5}', 'sandale → chaussures : ' || v_ids::text;
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_query => 'boubou');
  assert v_ids = '{1,6}', 'boubou → robe, ensemble : ' || v_ids::text;

  -- Filtres et tri
  select array_agg(right(id::text, 1)) into v_ids
    from public.search_listings(p_gender => 'femme', p_price_max => 6000, p_sort => 'price_asc');
  assert v_ids = '{8,7,5,1,6,9}', 'femme ≤ 6000 prix croissant : ' || v_ids::text;
  -- Budget en plage : 5 000 à 6 000
  assert not exists (select 1 from public.search_listings(p_gender => 'femme', p_price_min => 5000, p_price_max => 6000)
                      where price < 5000 or price > 6000), 'plage de prix';
  assert (select count(*) from public.search_listings(p_gender => 'femme', p_price_min => 5000, p_price_max => 6000)) > 0
     and (select count(*) from public.search_listings(p_gender => 'femme', p_price_min => 5000, p_price_max => 6000))
       = (public.search_facets(p_gender => 'femme', p_price_min => 5000, p_price_max => 6000) ->> 'total')::int, 'plage de prix : facettes';
  select array_agg(right(id::text, 1)) into v_ids from public.search_listings(p_sort => 'price_desc', p_limit => 2);
  assert v_ids = '{3,4}', 'prix décroissant, limit 2 : ' || v_ids::text;
  select array_agg(right(id::text, 1)) into v_ids from public.search_listings(p_sort => 'price_desc', p_limit => 2, p_offset => 2);
  assert v_ids = '{6,9}', 'offset 2 (égalité de prix : id) : ' || v_ids::text;
  select array_agg(right(id::text, 1) order by id) into v_ids
    from public.search_listings(p_sizes => '{m}', p_districts => '{Plateau}');
  assert v_ids = '{6}', 'taille m (insensible à la casse) + Plateau : ' || v_ids::text;
  select array_agg(right(id::text, 1) order by id) into v_ids
    from public.search_listings(p_conditions => '{new_with_tags,excellent}', p_item_types => '{}');
  assert v_ids = '{4,6,8}', 'états + tableau vide = pas de filtre : ' || v_ids::text;
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings(p_negotiable_only => true);
  assert v_ids = '{1}', 'négociables : ' || v_ids::text;

  -- Facettes : Pagne + pointure 39 → 0 résultat, mais chaque dimension compte avec les AUTRES filtres
  f := public.search_facets(p_item_types => '{pagne}', p_sizes => '{39}');
  assert (f ->> 'total')::int = 0, 'facettes total : ' || f::text;
  assert f -> 'item_types' = '{"chaussures": 1}', 'facettes item_types (taille 39 appliquée) : ' || f::text;
  assert f -> 'sizes' = '{"Taille unique": 1}', 'facettes sizes (pagne appliqué) : ' || f::text;
  assert f -> 'districts' = '{}' and f -> 'conditions' = '{}', 'facettes vides : ' || f::text;

  f := public.search_facets(p_gender => 'femme', p_districts => '{Cocody}');
  assert (f ->> 'total')::int = 4, 'femme Cocody total : ' || f::text;
  assert f -> 'districts' = '{"Cocody": 4, "Plateau": 3}', 'districts sans le filtre quartier : ' || f::text;
  assert f -> 'item_types' = '{"robe": 1, "jupe": 1, "haut": 1, "sac": 1}', 'item_types : ' || f::text;
  assert f -> 'sizes' = '{"M": 1, "38": 1, "S": 1, "Taille unique": 1}', 'sizes : ' || f::text;
  assert f -> 'conditions' = '{"very_good": 2, "good": 1, "excellent": 1}', 'conditions : ' || f::text;

  f := public.search_facets(p_query => 'wax');
  assert (f ->> 'total')::int = 3 and f -> 'item_types' = '{"robe": 2, "pagne": 1}', 'facettes wax : ' || f::text;

  -- Mes annonces sont incluses (v4.4)
  perform pg_temp.act(pg_temp.id('sali'));
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings();
  assert v_ids = '{1,2,3,4,5,6,7,8,9}', 'Sali voit aussi ses annonces : ' || v_ids::text;
  assert (public.search_facets() ->> 'total')::int = 9, 'facettes avec mes annonces';

  -- Anonyme : tout le catalogue
  perform pg_temp.act(null);
  assert (select count(*) from public.search_listings()) = 9, 'anon : 9 annonces';
  assert (public.search_facets() ->> 'total')::int = 9, 'anon : facettes 9';

  -- Blocages dans les deux sens
  perform pg_temp.act(pg_temp.id('bea'));
  insert into public.blocks (blocker_id, blocked_id) values (pg_temp.id('bea'), pg_temp.id('nina'));
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings();
  assert v_ids = '{1,2,3,7,8,9}', 'Bea a bloqué Nina : ' || v_ids::text;
  assert (public.search_facets() ->> 'total')::int = 6, 'facettes sans les bloquées';
  delete from public.blocks where blocker_id = pg_temp.id('bea');

  perform pg_temp.act(pg_temp.id('sali'));
  insert into public.blocks (blocker_id, blocked_id) values (pg_temp.id('sali'), pg_temp.id('xavi'));
  perform pg_temp.act(pg_temp.id('xavi'));
  select array_agg(right(id::text, 1) order by id) into v_ids from public.search_listings();
  assert v_ids = '{4,5,6}', 'Xavi bloqué par Sali ne voit plus ses annonces : ' || v_ids::text;
  perform pg_temp.act(pg_temp.id('sali'));
  delete from public.blocks where blocker_id = pg_temp.id('sali');

  -- Annonce en cours de vente (commande payée) : visible (« Vendu » dans l'app) ; vendue : non (v4.5)
  perform pg_temp.su();
  update public.listings set status = 'reserved' where id = 'd0000000-0000-4000-8000-000000000009';
  perform pg_temp.act(pg_temp.id('bea'));
  assert exists (select 1 from public.search_listings() where id = 'd0000000-0000-4000-8000-000000000009'), 'reserved visible';
  perform pg_temp.su();
  update public.listings set status = 'sold' where id = 'd0000000-0000-4000-8000-000000000009';
  perform pg_temp.act(pg_temp.id('bea'));
  assert not exists (select 1 from public.search_listings() where id = 'd0000000-0000-4000-8000-000000000009'), 'sold invisible';
  perform pg_temp.su();
  -- sold → active : contrôle des photos rejoué (3 photos : OK)
  update public.listings set status = 'active' where id = 'd0000000-0000-4000-8000-000000000009';
  perform pg_temp.ok('search_listings (unaccent, synonymes, filtres, tri, exclusions) et search_facets');
end;
$$;

-- ===========================================================================
-- 5. Commandes : commission, frais et durées lus dans les réglages
-- ===========================================================================
do $$
declare
  v_thread uuid;
  o public.orders;
  v_order uuid;
  v_until timestamptz;
begin
  -- Réservation : 3 h au lieu de 2 (réglage)
  update public.app_settings set value = '3' where key = 'reservation_hours';
  update public.app_settings set value = '1200' where key = 'delivery_fee_courier';

  -- Bea négocie la robe (5 000) à 4 500, Sali accepte
  perform pg_temp.act(pg_temp.id('bea'));
  v_thread := public.make_offer('d0000000-0000-4000-8000-000000000001', 4500);
  perform pg_temp.act(pg_temp.id('sali'));
  perform public.respond_offer(v_thread, 'accept');
  perform pg_temp.su();
  select reserved_until into v_until from public.listings where id = 'd0000000-0000-4000-8000-000000000001';
  assert v_until = now() + interval '3 hours', 'réservation 3 h : ' || v_until::text;
  assert exists (select 1 from public.notifications where user_id = pg_temp.id('bea') and kind = 'offer_accepted'
                  and body like '%Article réservé pour vous 3 h.'), 'texte réservation 3 h';

  -- Commande sans téléphone (Bea n'en a pas)
  perform pg_temp.act(pg_temp.id('bea'));
  perform pg_temp.expect_error($q$select public.create_order('d0000000-0000-4000-8000-000000000001', 'relais', 'wave')$q$, 'pas proposé');
  perform pg_temp.expect_error($q$select public.create_order('d0000000-0000-4000-8000-000000000001', 'yango', 'wave', '  ')$q$, 'adresse de livraison');
  v_order := public.create_order('d0000000-0000-4000-8000-000000000001', 'yango', 'wave', '  Cocody Angré, villa 12  ');
  insert into ids values ('o1', v_order);
  perform pg_temp.su();
  select * into o from public.orders where id = v_order;
  assert o.item_price = 4500 and o.delivery_fee = 1200 and o.delivery_address = 'Cocody Angré, villa 12', 'prix négocié + frais domicile (réglage) + adresse : ' || o.item_price || ' / ' || o.delivery_fee;
  assert o.commission_rate = 0.1000 and o.commission_amount = 450 and o.seller_net = 4050, 'commission 4500 : ' || o.commission_amount || ' / ' || o.seller_net;

  -- 4 505 → 450.5 arrondi à 451 ; Cora (compte Google, sans téléphone)
  perform pg_temp.act(pg_temp.id('cora'));
  v_order := public.create_order('d0000000-0000-4000-8000-000000000002', 'main_propre', 'orange_money');
  insert into ids values ('o2', v_order);
  perform pg_temp.su();
  select * into o from public.orders where id = v_order;
  assert o.commission_amount = 451 and o.seller_net = 4054 and o.delivery_fee = 0, 'commission 4505 : ' || o.commission_amount;

  -- Nouveau taux : seules les nouvelles commandes changent
  update public.app_settings set value = '0.15' where key = 'commission_rate';
  perform pg_temp.act(pg_temp.id('cora'));
  v_order := public.create_order('d0000000-0000-4000-8000-000000000003', 'yango', 'wave', 'Plateau, immeuble Alpha');
  insert into ids values ('o3', v_order);
  perform pg_temp.su();
  select * into o from public.orders where id = v_order;
  assert o.commission_rate = 0.15 and o.commission_amount = 1200 and o.seller_net = 6800 and o.delivery_fee = 1200, 'taux 15 % : ' || o.commission_amount;
  assert (select commission_rate from public.orders where id = pg_temp.id('o1')) = 0.10, 'o1 garde 10 %';
  assert (select commission_amount from public.orders where id = pg_temp.id('o2')) = 451, 'o2 garde 451';
  -- figée : une mise à jour directe ne change rien
  update public.orders set commission_amount = 0, seller_net = 4505 where id = pg_temp.id('o2');
  assert (select commission_amount from public.orders where id = pg_temp.id('o2')) = 451, 'commission figée';
  update public.app_settings set value = '0.10' where key = 'commission_rate';

  -- Les parties lisent les colonnes de commission (privilèges par colonne), jamais handoff_code
  perform pg_temp.act(pg_temp.id('sali'));
  assert (select seller_net from public.orders where id = pg_temp.id('o1')) = 4050, 'vendeuse lit seller_net';
  perform pg_temp.expect_error(format('select handoff_code from public.orders where id = %L', pg_temp.id('o1')), 'permission denied');
  perform pg_temp.act(pg_temp.id('bea'));
  assert (select commission_amount from public.orders where id = pg_temp.id('o1')) = 450, 'acheteuse lit commission_amount';
  perform pg_temp.su();

  -- Paiements (sandbox) puis remise ; séquestre 48 h (réglage)
  update public.app_settings set value = '48' where key = 'escrow_hours';
  perform public.confirm_payment(pg_temp.id('o1'), 4500 + 1200, 'sandbox', 't1');
  perform public.confirm_payment(pg_temp.id('o2'), 4505, 'sandbox', 't2');
  assert exists (select 1 from public.notifications where user_id = pg_temp.id('sali') and kind = 'new_sale'
                  and body like '%Vous recevrez 4' || U&'\202F' || '050 FCFA (frais ReFripe déduits)%'), 'notification vendeuse nette';

  perform pg_temp.act(pg_temp.id('sali'));
  perform public.advance_order(pg_temp.id('o1'), 'SHIPPED');
  perform public.advance_order(pg_temp.id('o2'), 'SHIPPED');
  perform pg_temp.su();
end;
$$;

do $$
declare
  o public.orders;
begin
  -- Plus de code : la vendeuse déclare « Article remis »
  perform pg_temp.act(pg_temp.id('sali'));
  assert public.mark_handed_over(pg_temp.id('o1')) = pg_temp.id('o1'), 'remise o1';
  assert public.mark_handed_over(pg_temp.id('o2')) = pg_temp.id('o2'), 'remise o2';
  perform pg_temp.su();
  select * into o from public.orders where id = pg_temp.id('o1');
  assert o.status = 'BUYER_VALIDATION' and o.escrow_release_at = now() + interval '48 hours', 'séquestre 48 h : ' || o.escrow_release_at::text;
  assert o.handoff_code is null, 'plus de code de remise';
  assert exists (select 1 from public.notifications where user_id = pg_temp.id('bea') and order_id = o.id
                  and title = 'Tout est OK ?' and body like '%sous 48 h%'), 'texte séquestre 48 h';
  assert not has_function_privilege('authenticated', 'public.confirm_handoff(uuid, text)', 'execute'), 'confirm_handoff fermé';
  perform pg_temp.ok('commission (10 %, arrondi, taux figé), frais / réservation / séquestre lus dans app_settings, remise déclarée sans code');
end;
$$;

-- ===========================================================================
-- 6. Litiges + séquestre
-- ===========================================================================
do $$
declare
  o public.orders;
  b uuid := pg_temp.id('bea');
  o1 uuid := pg_temp.id('o1');
begin
  -- Storage : Bea dépose dans <uid>/<order>/ ; pas pour une commande qui n'est pas la sienne
  perform pg_temp.act(b);
  insert into storage.objects (bucket_id, name) values ('dispute-photos', b || '/' || o1 || '/1.jpg');
  perform pg_temp.expect_error(format($q$insert into storage.objects (bucket_id, name) values ('dispute-photos', %L)$q$,
    b || '/' || pg_temp.id('o2') || '/1.jpg'), 'row-level security');
  perform pg_temp.act(pg_temp.id('sali'));
  perform pg_temp.expect_error(format($q$insert into storage.objects (bucket_id, name) values ('dispute-photos', %L)$q$,
    pg_temp.id('sali') || '/' || o1 || '/1.jpg'), 'row-level security');

  -- Règles d'ouverture
  perform pg_temp.expect_error(format($q$select public.open_dispute(%L, 'damaged')$q$, o1), 'Seule la personne qui a acheté');
  perform pg_temp.act(b);
  perform pg_temp.expect_error(format($q$select public.open_dispute(%L, 'damaged', '', array['x/y.jpg'])$q$, o1), 'Photos invalides');
  perform pg_temp.expect_error(format($q$select public.open_dispute(%L, 'damaged', '', array[%L, %L, %L, %L])$q$, o1,
    b || '/' || o1 || '/1.jpg', b || '/' || o1 || '/2.jpg', b || '/' || o1 || '/3.jpg', b || '/' || o1 || '/4.jpg'), '3 photos maximum');
  perform pg_temp.act(pg_temp.id('cora'));
  perform pg_temp.expect_error(format($q$select public.open_dispute(%L, 'not_received')$q$, pg_temp.id('o3')), 'après la remise');

  -- Ouverture
  perform pg_temp.act(b);
  o := public.open_dispute(o1, 'damaged', '  Tache sur le devant  ', array[b || '/' || o1 || '/1.jpg']);
  assert o.status = 'DISPUTED', 'open_dispute → DISPUTED';
  perform pg_temp.expect_error(format($q$select public.open_dispute(%L, 'other')$q$, o1), 'déjà ouvert');
  assert (select details from public.disputes where order_id = o1) = 'Tache sur le devant', 'litige lisible par l’acheteuse';

  -- Lecture : la vendeuse oui (ligne + photo), une tierce non
  perform pg_temp.act(pg_temp.id('sali'));
  assert (select reason from public.disputes where order_id = o1) = 'damaged', 'litige lisible par la vendeuse';
  assert (select count(*) from storage.objects where bucket_id = 'dispute-photos') = 1, 'photo lisible par la vendeuse';
  perform pg_temp.act(pg_temp.id('cora'));
  assert not exists (select 1 from public.disputes), 'litige invisible pour une tierce';
  assert (select count(*) from storage.objects where bucket_id = 'dispute-photos') = 0, 'photo invisible pour une tierce';
  perform pg_temp.expect_error('insert into public.disputes (order_id, reason, opened_by) values (gen_random_uuid(), ''other'', gen_random_uuid())', 'permission denied');

  -- Séquestre échu : o2 (BUYER_VALIDATION) libérée, o1 (DISPUTED) jamais
  perform pg_temp.su();
  update public.orders set escrow_release_at = now() - interval '1 minute' where id in (o1, pg_temp.id('o2'));
  perform private.release_escrow();
  assert (select status from public.orders where id = pg_temp.id('o2')) = 'COMPLETED', 'o2 libérée';
  assert (select status from public.orders where id = o1) = 'DISPUTED', 'o1 en litige non libérée';
  assert exists (select 1 from public.notifications where user_id = pg_temp.id('sali') and order_id = pg_temp.id('o2')
                  and title = 'Fonds libérés' and body like '4' || U&'\202F' || '054 FCFA pour%'), 'fonds libérés = seller_net';

  -- Fenêtre dépassée
  perform pg_temp.act(pg_temp.id('cora'));
  perform pg_temp.su();
  update public.orders set status = 'BUYER_VALIDATION' where id = pg_temp.id('o3'); -- raccourci de test
  update public.orders set escrow_release_at = now() - interval '1 minute' where id = pg_temp.id('o3');
  perform pg_temp.act(pg_temp.id('cora'));
  perform pg_temp.expect_error(format($q$select public.open_dispute(%L, 'not_received')$q$, pg_temp.id('o3')), 'délai');
  perform pg_temp.su();
  update public.orders set status = 'CANCELLED' where id = pg_temp.id('o3');
  perform pg_temp.ok('open_dispute, RLS disputes, bucket dispute-photos, release_escrow ignore DISPUTED');
end;
$$;

-- ===========================================================================
-- 7. Statistiques vendeuse
-- ===========================================================================
do $$
declare
  s jsonb;
  r record;
begin
  perform pg_temp.su();
  -- Annonces de Sali : âges et compteurs maîtrisés
  update public.listings set created_at = now() - interval '2 days'  where id = 'd0000000-0000-4000-8000-000000000001'; -- vendue (o1)
  update public.listings set created_at = now() - interval '35 days' where id = 'd0000000-0000-4000-8000-000000000002'; -- vendue (o2)
  update public.listings set created_at = now() - interval '40 days', views_count = 3 where id = 'd0000000-0000-4000-8000-000000000003'; -- o3 annulée
  update public.listings set created_at = now() - interval '31 days', views_count = 40 where id = 'd0000000-0000-4000-8000-000000000007';
  update public.listings set created_at = now() - interval '1 day', views_count = 5 where id = 'd0000000-0000-4000-8000-000000000008';
  update public.listings set created_at = now() - interval '25 hours', views_count = 12, favorites_count = 6 where id = 'd0000000-0000-4000-8000-000000000009';
  -- o1 / o2 créées « maintenant » : délais 2 j et 35 j → médiane 18,5
  -- Une conversation sur la jupe (aucune offre) : la règle 1 ne s'applique plus, la 3 oui
  insert into public.conversations (listing_id, user_a, user_b)
  values ('d0000000-0000-4000-8000-000000000007', least(pg_temp.id('sali'), pg_temp.id('cora')), greatest(pg_temp.id('sali'), pg_temp.id('cora')));

  perform pg_temp.act(pg_temp.id('sali'));
  for r in select * from public.my_listing_stats() loop
    raise notice '     % | % | % j | % vues | % fav | % conv | % offres | %', right(r.listing_id::text, 1), r.status, r.days_online, r.views, r.favorites, r.conversations, r.offers, r.tip;
  end loop;
  assert (select array_agg(right(listing_id::text, 1)) from public.my_listing_stats()) = '{8,9,1,7,2,3}', 'ordre : plus récentes d’abord';
  select * into r from public.my_listing_stats() where listing_id = 'd0000000-0000-4000-8000-000000000008';
  assert r.tip = 'Ajoute des photos : face, dos et détail.' and r.days_online = 1 and r.photo like '%/l8/0.jpg', 'tip 2 (2 photos)';
  select * into r from public.my_listing_stats() where listing_id = 'd0000000-0000-4000-8000-000000000009';
  assert r.tip = 'Des favoris mais pas d''offre : propose un petit prix aux intéressées.', 'tip 4 (favoris)';
  select * into r from public.my_listing_stats() where listing_id = 'd0000000-0000-4000-8000-000000000007';
  assert r.tip = 'Peu de vues : change la photo principale ou le titre.' is not true, 'jupe : 40 vues';
  assert r.tip is null and r.conversations = 1, 'jupe : 40 vues + 1 conversation → pas de tip 1, ni 3 : ' || coalesce(r.tip, 'null');
  select * into r from public.my_listing_stats() where listing_id = 'd0000000-0000-4000-8000-000000000001';
  assert r.tip is null and r.status = 'reserved' and r.offers = 1, 'annonce réservée : pas de conseil';
  perform pg_temp.su();
  delete from public.conversations where listing_id = 'd0000000-0000-4000-8000-000000000007';
  update public.listings set views_count = 3, status = 'active' where id = 'd0000000-0000-4000-8000-000000000003';
  perform pg_temp.act(pg_temp.id('sali'));
  select * into r from public.my_listing_stats() where listing_id = 'd0000000-0000-4000-8000-000000000007';
  assert r.tip = 'Beaucoup de vues, aucune offre : baisse de 10 % ou ajoute des photos.', 'tip 1 : ' || coalesce(r.tip, 'null');
  select * into r from public.my_listing_stats() where listing_id = 'd0000000-0000-4000-8000-000000000003';
  assert r.tip = 'Peu de vues : change la photo principale ou le titre.' and r.days_online = 40, 'tip 3 : ' || coalesce(r.tip, 'null');

  s := public.seller_summary();
  raise notice '     seller_summary = %', s;
  assert s = '{"active_listings": 4, "sales_this_month": 1, "net_revenue_this_month": 4054,
               "median_days_to_first_sale": 18.5, "sell_through_rate": 0.33}'::jsonb, 'seller_summary : ' || s::text;

  perform pg_temp.act(pg_temp.id('cora'));
  s := public.seller_summary();
  assert s = '{"active_listings": 0, "sales_this_month": 0, "net_revenue_this_month": 0,
               "median_days_to_first_sale": null, "sell_through_rate": null}'::jsonb, 'seller_summary vide : ' || s::text;
  assert not exists (select 1 from public.my_listing_stats()), 'pas d’annonces';

  -- seller_stats (v1) : chiffre d'affaires net
  perform pg_temp.act(pg_temp.id('sali'));
  assert (public.seller_stats() ->> 'revenue')::int = 4050 + 4054, 'seller_stats revenue nette : ' || (public.seller_stats() ->> 'revenue');
  perform pg_temp.su();
  perform pg_temp.ok('my_listing_stats (4 conseils), seller_summary, seller_stats net');
end;
$$;

-- ===========================================================================
-- 8. Divers : annonce v3 à 1 photo qui redevient disponible, privilèges
-- ===========================================================================
do $$
declare
  v_order uuid;
begin
  perform pg_temp.su();
  set local session_replication_role = replica; -- simule une annonce publiée avant la v4
  update public.listings set photos = array[pg_temp.id('nina') || '/l6/0.jpg'] where id = 'd0000000-0000-4000-8000-000000000006';
  set local session_replication_role = origin;
  perform pg_temp.act(pg_temp.id('cora'));
  v_order := public.create_order('d0000000-0000-4000-8000-000000000006', 'main_propre', 'wave');
  perform public.advance_order(v_order, 'CANCELLED');
  perform pg_temp.su();
  assert (select status from public.listings where id = 'd0000000-0000-4000-8000-000000000006') = 'active', 'annulation → active malgré 1 photo';

  -- anon : app_config / search_* oui ; le reste non
  perform pg_temp.act(null);
  perform pg_temp.expect_error('select public.seller_summary()', 'permission denied');
  perform pg_temp.expect_error('select public.has_payment_phone()', 'permission denied');
  perform pg_temp.expect_error('select * from public.disputes', 'permission denied');
  perform pg_temp.expect_error('select * from private.search_synonyms', 'permission denied');
  perform pg_temp.su();
  assert not has_function_privilege('anon', 'public.open_dispute(uuid, public.dispute_reason, text, text[])', 'execute'), 'open_dispute pas pour anon';
  assert has_function_privilege('anon', 'public.app_config()', 'execute'), 'app_config pour anon';
  assert has_function_privilege('authenticated', 'private.is_blocked(uuid, uuid)', 'execute'), 'is_blocked toujours exécutable (v3)';
  assert not has_function_privilege('authenticated', 'private.setting_num(text)', 'execute'), 'setting_num privé';
  perform pg_temp.ok('annonce historique à 1 photo, privilèges anon / authenticated');
end;
$$;

-- Réception confirmée par l'acheteuse avant toute déclaration de la vendeuse
do $$
declare
  v_order uuid;
begin
  perform pg_temp.act(pg_temp.id('cora'));
  v_order := public.create_order('d0000000-0000-4000-8000-000000000006', 'main_propre', 'wave');
  perform pg_temp.su();
  perform public.confirm_payment(v_order, (select item_price + delivery_fee from public.orders where id = v_order), 'sandbox', 'r6');
  perform pg_temp.act(pg_temp.id('nina'));
  perform pg_temp.expect_error(format('select public.confirm_received(%L)', v_order), 'Seul l’acheteur');
  perform pg_temp.act(pg_temp.id('cora'));
  perform pg_temp.expect_error(format('select public.mark_handed_over(%L)', v_order), 'Seul le vendeur');
  perform public.confirm_received(v_order);
  perform pg_temp.su();
  assert (select status from public.orders where id = v_order) = 'COMPLETED', 'terminée par l''acheteuse';
  assert (select status from public.listings where id = 'd0000000-0000-4000-8000-000000000006') = 'sold', 'article vendu';
  assert exists (select 1 from public.notifications where user_id = pg_temp.id('nina') and order_id = v_order and title = 'Fonds libérés'), 'vendeuse payée';
  assert not exists (select 1 from public.notifications where user_id = pg_temp.id('nina') and order_id = v_order and title = 'Remise enregistrée'), 'pas de double notification';
  assert not exists (select 1 from public.notifications where user_id = pg_temp.id('cora') and order_id = v_order and title = 'Tout est OK ?'), 'pas de « Tout est OK ? » à l''acheteuse';
  perform pg_temp.act(pg_temp.id('cora'));
  perform pg_temp.expect_error(format('select public.confirm_received(%L)', v_order), 'Action impossible');
  perform pg_temp.ok('« J’ai reçu l’article » (acheteuse) et « Article remis » (vendeuse), sans code');
end;
$$;

-- Accusés de lecture des messages
do $$
declare
  v_conv uuid;
begin
  perform pg_temp.act(pg_temp.id('cora'));
  v_conv := public.get_or_create_conversation(pg_temp.id('nina'), 'd0000000-0000-4000-8000-000000000001');
  insert into public.messages (conversation_id, sender_id, text) values (v_conv, pg_temp.id('cora'), 'Bonjour, votre article m''intéresse. Est-il encore disponible ?');
  assert public.conversation_peer_read_at(v_conv) is null, 'pas encore lu';
  perform pg_temp.act(pg_temp.id('nina'));
  perform public.mark_conversation_read(v_conv);
  perform pg_temp.act(pg_temp.id('cora'));
  assert public.conversation_peer_read_at(v_conv) is not null, 'lu par nina';
  perform pg_temp.act(pg_temp.id('bea'));
  perform pg_temp.expect_error(format('select public.conversation_peer_read_at(%L)', v_conv), 'introuvable');
  perform pg_temp.su();
  assert not has_function_privilege('anon', 'public.conversation_peer_read_at(uuid)', 'execute'), 'pas pour anon';
  perform pg_temp.ok('accusés de lecture (heure de lecture de l’autre membre)');
end;
$$;

-- ===========================================================================
-- 9. Vote pour le thème (phase de test)
-- ===========================================================================
do $$
begin
  perform pg_temp.act(pg_temp.id('cora'));
  insert into public.theme_votes (user_id, theme) values (pg_temp.id('cora'), 'sauge');
  update public.theme_votes set theme = 'electrique' where user_id = pg_temp.id('cora');
  update public.theme_votes set theme = 'lagon', comment = 'plus frais' where user_id = pg_temp.id('cora');
  perform pg_temp.expect_error($q$insert into public.theme_votes (user_id, theme) values ('$q$ || pg_temp.id('nina') || $q$', 'mono')$q$, 'row-level security');
  perform pg_temp.expect_error($q$insert into public.theme_votes (user_id, theme) values ('$q$ || pg_temp.id('cora') || $q$', 'rose')$q$, '');
  perform pg_temp.act(pg_temp.id('nina'));
  insert into public.theme_votes (user_id, theme) values (pg_temp.id('nina'), 'lagon');
  assert (select count(*) from public.theme_votes) = 1, 'je ne vois que mon vote';
  assert public.theme_vote_results() = '{"total": 2, "counts": {"lagon": 2}}'::jsonb, 'résultats : ' || public.theme_vote_results()::text;
  perform pg_temp.act(null);
  perform pg_temp.expect_error('select public.theme_vote_results()', 'permission denied');
  perform pg_temp.su();
  assert not has_column_privilege('authenticated', 'public.messages', 'photo_url', 'insert'), 'plus de photo dans les messages';
  assert has_column_privilege('authenticated', 'public.messages', 'text', 'insert'), 'texte toujours permis';
  perform pg_temp.ok('theme_votes (un vote par membre, RLS, résultats réservés aux membres), messages sans photo');
end;
$$;

-- ===========================================================================
-- 10. Genre « mixte » et frais de livraison à domicile choisis par la vendeuse
-- ===========================================================================
do $$
declare
  v_a uuid; v_b uuid; v_o uuid; v_fee int; v_arrival boolean;
begin
  perform pg_temp.act(pg_temp.id('cora'));
  insert into public.listings (seller_id, title, price, size_type, size_value, gender, condition, photos, item_type, delivery_methods, home_delivery)
  values (pg_temp.id('cora'), 'Sac test mixte', 3000, 'unique', '', 'mixte', 'good', array[pg_temp.id('cora') || '/m/0.jpg', pg_temp.id('cora') || '/m/1.jpg'], 'sac', '{yango}', 'offerte')
  returning id into v_a;
  insert into public.listings (seller_id, title, price, size_type, size_value, gender, condition, photos, item_type, delivery_methods, home_delivery)
  values (pg_temp.id('cora'), 'Ceinture test', 2000, 'unique', '', 'mixte', 'good', array[pg_temp.id('cora') || '/n/0.jpg', pg_temp.id('cora') || '/n/1.jpg'], 'accessoire', '{yango}', 'adresse')
  returning id into v_b;
  perform pg_temp.act(pg_temp.id('nina'));
  assert exists (select 1 from public.search_listings(p_gender => 'homme') where id = v_a), 'mixte visible côté Homme';
  assert exists (select 1 from public.search_listings(p_gender => 'femme') where id = v_a), 'mixte visible côté Femme';
  assert not exists (select 1 from public.search_listings(p_gender => 'enfant') where id = v_a), 'mixte absent côté Enfants';
  v_o := public.create_order(v_a, 'yango', 'wave', 'Cocody, rue des Jardins');
  select delivery_fee, delivery_pay_on_arrival into v_fee, v_arrival from public.orders where id = v_o;
  assert v_fee = 0 and not v_arrival, 'livraison offerte : ' || v_fee;
  v_o := public.create_order(v_b, 'yango', 'wave', 'Cocody, rue des Jardins');
  select delivery_fee, delivery_pay_on_arrival into v_fee, v_arrival from public.orders where id = v_o;
  assert v_fee = 0 and v_arrival, 'selon l''adresse : payé au coursier';
  perform pg_temp.su();
  perform pg_temp.act(pg_temp.id('cora'));
  insert into public.listings (seller_id, title, price, size_type, size_value, gender, condition, photos, item_type, brand, delivery_methods)
  values (pg_temp.id('cora'), 'L''Enfant noir', 2500, 'unique', '', 'mixte', 'good', array[pg_temp.id('cora') || '/b/0.jpg', pg_temp.id('cora') || '/b/1.jpg'], 'livre', 'Camara Laye', '{main_propre}');
  perform pg_temp.act(pg_temp.id('nina'));
  assert exists (select 1 from public.search_listings(p_query => 'roman') where title = 'L''Enfant noir'), 'livre trouvé par « roman »';
  assert exists (select 1 from public.search_listings(p_query => 'Camara Laye') where title = 'L''Enfant noir'), 'livre trouvé par l''auteur';
  perform pg_temp.act(pg_temp.id('cora'));
  insert into public.listings (seller_id, title, price, size_type, size_value, gender, condition, photos, item_type, delivery_methods)
  values (pg_temp.id('cora'), 'Ours en tissu', 1500, 'unique', '', 'enfant', 'good', array[pg_temp.id('cora') || '/t/0.jpg', pg_temp.id('cora') || '/t/1.jpg'], 'jouet', '{main_propre}');
  perform pg_temp.act(pg_temp.id('nina'));
  assert exists (select 1 from public.search_listings(p_query => 'peluche') where title = 'Ours en tissu'), 'jouet trouvé par « peluche »';
  perform pg_temp.su();
  perform pg_temp.ok('genre mixte et frais de livraison choisis par la vendeuse, livres, jouets');
end;
$$;

\echo 'v4_scenario : toutes les vérifications sont passées.'
rollback;
