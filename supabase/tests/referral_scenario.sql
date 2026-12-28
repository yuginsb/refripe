-- ReFripe — scénario de vérification : frais de protection, commission 5 %, parrainage
-- (migration 20261212000004_fees_and_referral.sql, spec docs/PARRAINAGE.md).
-- Lancé par tests/run_local.sh ; transaction annulée à la fin : rejouable.
--
-- Acteurs : Pia (marraine vendeuse), Fifi (filleule de Pia), Vic (vendeur tiers),
-- Ana (marraine acheteuse, sans annonce), Nel (filleul d'Ana), Moe (filleul refusé puis plafonné).

\set ON_ERROR_STOP 1
begin;

-- Modération (12/2026) : publication sans vérification préalable dans ce scénario.
update public.app_settings set value = '0' where key = 'mod_review_first_listings';
-- Ce scénario vérifie le parrainage ouvert et la commission de 5 % (tous deux à 0 pendant le pré-lancement).
update public.app_settings set value = '0.05' where key = 'commission_rate';
update public.app_settings set value = '1' where key = 'referral_enabled';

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

-- Annonce active de p_seller (2 photos dans son dossier).
create function pg_temp.listing(p_seller text, p_title text, p_price int)
returns uuid language plpgsql as $$
declare v uuid;
begin
  perform pg_temp.act(pg_temp.id(p_seller));
  insert into public.listings (seller_id, title, price, size_type, size_value, gender, condition, photos, item_type, delivery_methods)
  values (pg_temp.id(p_seller), p_title, p_price, 'unique', '', 'femme', 'good',
          array[pg_temp.id(p_seller) || '/r/0.jpg', pg_temp.id(p_seller) || '/r/1.jpg'], 'robe', '{main_propre}')
  returning id into v;
  perform pg_temp.su();
  return v;
end;
$$;

create function pg_temp.get(p_id uuid)
returns public.orders language sql volatile as $$ select * from public.orders where id = p_id $$;

-- Commande créée par p_buyer (lecture de la ligne complète en postgres : handoff_code est fermé aux clients).
create function pg_temp.order_as(p_buyer text, p_listing uuid)
returns public.orders language plpgsql as $$
declare v uuid; o public.orders;
begin
  perform pg_temp.act(pg_temp.id(p_buyer));
  v := public.create_order(p_listing, 'main_propre', 'wave', null);
  perform pg_temp.su();
  select * into o from public.orders where id = v;
  return o;
end;
$$;

-- Achat complet (création, paiement du montant exact, réception) par p_buyer.
create function pg_temp.buy(p_buyer text, p_listing uuid, p_complete boolean default true)
returns uuid language plpgsql as $$
declare o public.orders;
begin
  o := pg_temp.order_as(p_buyer, p_listing);
  if p_complete then
    perform public.confirm_payment(o.id, o.item_price + o.delivery_fee + o.buyer_fee, 'sandbox', 'ref-' || o.id);
    perform pg_temp.act(pg_temp.id(p_buyer));
    perform public.confirm_received(o.id);
    perform pg_temp.su();
  end if;
  return o.id;
end;
$$;

-- Base propre et réglages par défaut de la migration.
update public.listings set status = 'removed' where status <> 'removed';

insert into auth.users (id, aud, role, email, raw_app_meta_data) values
  ('e0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'pia@example.test', '{"provider":"email"}'),
  ('e0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'fifi@example.test', '{"provider":"email"}'),
  ('e0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'vic@example.test', '{"provider":"email"}'),
  ('e0000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'ana@example.test', '{"provider":"email"}'),
  ('e0000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'nel@example.test', '{"provider":"email"}'),
  ('e0000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'moe@example.test', '{"provider":"email"}');
insert into ids values
  ('pia', 'e0000000-0000-4000-8000-000000000001'), ('fifi', 'e0000000-0000-4000-8000-000000000002'),
  ('vic', 'e0000000-0000-4000-8000-000000000003'), ('ana',  'e0000000-0000-4000-8000-000000000004'),
  ('nel', 'e0000000-0000-4000-8000-000000000005'), ('moe',  'e0000000-0000-4000-8000-000000000006');

do $$
declare
  r record;
begin
  for r in select * from (values
    ('pia', 'Pia_Fripe', '+225 07 11 11 11 11'), ('fifi', 'Fifi_225', null),
    ('vic', 'Vic_Store', '+225 07 33 33 33 33'), ('ana', 'Ana_225', '+225 07 44 44 44 44'),
    ('nel', 'Nel_225', '+225 07 55 55 55 55'), ('moe', 'Moe_225', '+225 07 66 66 66 66')
  ) as t(k, username, phone) loop
    perform pg_temp.act(pg_temp.id(r.k));
    perform public.complete_signup(r.username, initcap(r.k), 'Abidjan', 'Cocody', true);
    if r.phone is not null then
      perform public.set_payment_phone(r.phone);
    end if;
  end loop;
  perform pg_temp.su();
end;
$$;

-- ===========================================================================
-- 1. Réglages publics
-- ===========================================================================
do $$
declare c jsonb;
begin
  perform pg_temp.act(null);
  c := public.app_config();
  assert c @> '{"commission_rate": 0.05, "buyer_fee_rate": 0.03, "buyer_fee_min": 150,
                "referral": {"enabled": true, "seller_sales": 3, "perk_days": 60, "min_order": 2000, "monthly_cap": 10}}'::jsonb,
    'app_config : ' || c::text;
  perform pg_temp.expect_error($q$select public.my_referral()$q$, 'permission denied');
  perform pg_temp.act(pg_temp.id('fifi'));
  perform pg_temp.expect_error($q$select count(*) from public.referrals$q$, 'permission denied');
  perform pg_temp.expect_error($q$select count(*) from public.referral_perks$q$, 'permission denied');
  perform pg_temp.su();
  perform pg_temp.ok('réglages publics (5 %, 3 % min 150, parrainage) ; tables de parrainage fermées aux clients');
end;
$$;

-- ===========================================================================
-- 2. Frais de protection et commission sur une vente normale
-- ===========================================================================
do $$
declare
  v_l uuid := pg_temp.listing('vic', 'Robe 5000', 5000);
  v_small uuid := pg_temp.listing('vic', 'Foulard 1500', 1500);
  o public.orders;
begin
  insert into ids values ('vic_small', v_small);
  o := pg_temp.order_as('ana', v_l);
  assert o.buyer_fee = 150 and not o.buyer_fee_waived, 'frais 3 % de 5000 : ' || o.buyer_fee;
  assert o.commission_rate = 0.05 and o.commission_amount = 250 and o.seller_net = 4750 and not o.commission_waived,
    'commission 5 % : ' || o.commission_amount;
  perform pg_temp.expect_error(format($q$select public.confirm_payment(%L, 5000, 'sandbox', 'x')$q$, o.id), 'amount_mismatch');
  assert public.confirm_payment(o.id, 5150, 'sandbox', 'x') = 'AWAITING_SHIPMENT', 'montant payé = 5000 + 150';
  assert exists (select 1 from public.notifications where user_id = pg_temp.id('ana') and body like 'Vos ' || private.fcfa(5150) || '%'),
    'notification acheteur avec le total frais compris';
  -- Le minimum s'applique aux petits prix.
  o := pg_temp.order_as('ana', v_small);
  assert o.buyer_fee = 150, 'minimum 150 sur 1500 : ' || o.buyer_fee;
  perform private.transition_order(o.id, 'CANCELLED', 'buyer');
  -- Les frais sont figés.
  update public.orders set buyer_fee = 0, buyer_fee_waived = true where id = o.id;
  assert (select buyer_fee from public.orders where id = o.id) = 150, 'frais figés';
  -- Les parties lisent les nouvelles colonnes.
  perform pg_temp.act(pg_temp.id('ana'));
  assert (select buyer_fee from public.orders where id = o.id) = 150, 'acheteur lit buyer_fee';
  perform pg_temp.su();
  perform pg_temp.ok('frais de protection 3 % (min 150) payés en plus, commission 5 %, montants figés');
end;
$$;

-- ===========================================================================
-- 3. Code de parrainage : saisie et refus
-- ===========================================================================
do $$
declare
  v_pia text;
  v_fifi text;
  j jsonb;
begin
  perform pg_temp.act(pg_temp.id('pia'));
  v_pia := public.my_referral() ->> 'code';
  assert v_pia ~ '^[A-Z0-9]{6}$', 'code de Pia : ' || coalesce(v_pia, 'null');
  assert public.my_referral() ->> 'code' = v_pia, 'code stable';

  perform pg_temp.act(pg_temp.id('fifi'));
  j := public.my_referral();
  v_fifi := j ->> 'code';
  assert (j ->> 'can_apply_code')::boolean and j ->> 'referred_by' is null, 'Fifi peut saisir un code : ' || j::text;
  perform pg_temp.expect_error($q$select public.apply_referral_code('ZZ')$q$, 'Code de parrainage inconnu');
  perform pg_temp.expect_error(format($q$select public.apply_referral_code(%L)$q$, v_fifi), 'propre code');
  perform pg_temp.expect_error(format($q$select public.apply_referral_code(%L)$q$, v_pia), 'numéro de paiement');
  perform public.set_payment_phone('+225 07 22 22 22 22');
  -- Saisie tolérante : minuscules, espaces, tirets.
  j := public.apply_referral_code(lower(substr(v_pia, 1, 3)) || ' - ' || lower(substr(v_pia, 4)));
  assert j ->> 'referred_by' = v_pia and not (j ->> 'can_apply_code')::boolean, 'code appliqué : ' || j::text;
  assert jsonb_array_length(j -> 'perks') = 1 and j -> 'perks' -> 0 ->> 'kind' = 'buyer_fee_waiver'
     and (j -> 'perks' -> 0 ->> 'count')::int = 1,
    'avantage filleul : ' || (j -> 'perks')::text;
  perform pg_temp.expect_error(format($q$select public.apply_referral_code(%L)$q$, v_pia), 'déjà un parrain');
  perform pg_temp.su();
  assert exists (select 1 from public.notifications where user_id = pg_temp.id('pia') and kind = 'referral' and title = 'Nouveau filleul'),
    'Pia est prévenue';

  -- Ana a déjà acheté : trop tard.
  perform pg_temp.act(pg_temp.id('ana'));
  perform pg_temp.expect_error(format($q$select public.apply_referral_code(%L)$q$, v_pia), 'avant votre premier achat');
  -- Moe a le même numéro qu'une filleule : refusé.
  perform pg_temp.su();
  update public.profiles set phone = '+2250722222222' where id = pg_temp.id('moe');
  perform pg_temp.act(pg_temp.id('moe'));
  perform pg_temp.expect_error(format($q$select public.apply_referral_code(%L)$q$, v_pia), 'déjà profité');
  -- … comme celui de la marraine.
  perform pg_temp.su();
  update public.profiles set phone = '22507 11 11 11 11' where id = pg_temp.id('moe');
  perform pg_temp.act(pg_temp.id('moe'));
  perform pg_temp.expect_error(format($q$select public.apply_referral_code(%L)$q$, v_pia), 'déjà profité');
  perform pg_temp.su();
  update public.profiles set phone = '+2250766666666' where id = pg_temp.id('moe');
  perform pg_temp.ok('code stable, saisie tolérante, refus : inconnu, propre code, sans numéro, déjà parrainé, après achat, numéro déjà utilisé');
end;
$$;

-- ===========================================================================
-- 4. Premier achat du filleul : frais offerts, restitution, qualification
-- ===========================================================================
do $$
declare
  v_pia_l uuid := pg_temp.listing('pia', 'Pagne de Pia', 5000);
  v_vic_l uuid := pg_temp.listing('vic', 'Jean 6000', 6000);
  o public.orders;
  v_o uuid;
begin
  insert into ids values ('pia_listing', v_pia_l);

  -- Achat chez la marraine : aucun avantage, frais normaux.
  o := pg_temp.order_as('fifi', v_pia_l);
  assert o.buyer_fee = 150 and not o.buyer_fee_waived and o.buyer_perk_id is null, 'pas d''avantage entre marraine et filleule';
  perform private.transition_order(o.id, 'CANCELLED', 'buyer');

  -- Aperçu : offert chez un tiers, payant chez la marraine.
  perform pg_temp.act(pg_temp.id('fifi'));
  assert public.quote_buyer_fee(pg_temp.id('vic'), 6000) = '{"buyer_fee": 0, "waived": true}'::jsonb, 'aperçu offert';
  assert public.quote_buyer_fee(pg_temp.id('pia'), 5000) = '{"buyer_fee": 150, "waived": false}'::jsonb, 'aperçu chez la marraine';
  perform pg_temp.su();

  -- Achat chez un tiers : frais offerts, avantage consommé.
  o := pg_temp.order_as('fifi', v_vic_l);
  assert o.buyer_fee = 0 and o.buyer_fee_waived and o.buyer_perk_id is not null, 'frais offerts au filleul';
  assert o.commission_amount = 300 and not o.commission_waived, 'commission du vendeur tiers inchangée';
  assert (select order_id from public.referral_perks where id = o.buyer_perk_id) = o.id, 'avantage rattaché';

  -- Annulation : l'avantage revient.
  perform private.transition_order(o.id, 'CANCELLED', 'seller');
  assert (select order_id is null and used_at is null from public.referral_perks where id = o.buyer_perk_id), 'avantage restitué';

  -- Nouvelle commande : de nouveau offert, puis terminée → Pia récompensée (vendeuse : 3 ventes à 0 %).
  v_o := pg_temp.buy('fifi', v_vic_l);
  select * into o from public.orders where id = v_o;
  assert o.status = 'COMPLETED' and o.buyer_fee_waived, 'premier achat terminé sans frais';
  assert (select status = 'qualified' and rewarded and qualifying_order_id = v_o from public.referrals where referee_id = pg_temp.id('fifi')),
    'filleule qualifiée';
  assert (select count(*) from public.referral_perks where user_id = pg_temp.id('pia') and kind = 'seller_commission_waiver' and order_id is null) = 3,
    'Pia a 3 ventes sans commission';
  assert exists (select 1 from public.notifications where user_id = pg_temp.id('pia') and title = 'Parrainage récompensé'
                  and body like '%3 prochaines ventes sont sans commission%'), 'notification de récompense';

  -- Achat suivant de Fifi : frais normaux.
  o := pg_temp.order_as('fifi', pg_temp.listing('vic', 'Sac', 3000));
  assert o.buyer_fee = 150 and not o.buyer_fee_waived, 'plus d''avantage ensuite';
  perform private.transition_order(o.id, 'CANCELLED', 'buyer');
  perform pg_temp.ok('premier achat sans frais, rien entre marraine et filleule, restitution à l''annulation, marraine vendeuse récompensée');
end;
$$;

-- ===========================================================================
-- 5. Ventes de la marraine à 0 %, une seule fois par commande
-- ===========================================================================
do $$
declare
  o public.orders;
  j jsonb;
begin
  -- Fifi (filleule) achète chez Pia : pas d'avantage pour Pia non plus.
  o := pg_temp.order_as('fifi', pg_temp.id('pia_listing'));
  assert not o.commission_waived and o.commission_amount = 250, 'pas de 0 % sur une vente à la filleule';
  perform private.transition_order(o.id, 'CANCELLED', 'buyer');

  -- Ana achète chez Pia : 0 % pour Pia, frais normaux pour Ana.
  o := pg_temp.get(pg_temp.buy('ana', pg_temp.id('pia_listing')));
  assert o.commission_waived and o.commission_rate = 0 and o.commission_amount = 0 and o.seller_net = 5000, 'vente à 0 %';
  assert o.buyer_fee = 150, 'acheteur paie les frais';
  perform pg_temp.act(pg_temp.id('pia'));
  j := public.my_referral();
  assert (j ->> 'invited')::int = 1 and (j ->> 'qualified')::int = 1 and (j ->> 'rewarded_last_30_days')::int = 1, 'compteurs : ' || j::text;
  assert j -> 'perks' -> 0 ->> 'kind' = 'seller_commission_waiver' and (j -> 'perks' -> 0 ->> 'count')::int = 2, 'reste 2 ventes : ' || j::text;
  perform pg_temp.su();
  perform pg_temp.ok('vente de la marraine à 0 %, compteurs my_referral');
end;
$$;

-- ===========================================================================
-- 6. Marraine acheteuse, achat minimum, plafond mensuel
-- ===========================================================================
do $$
declare
  v_ana text;
  v_pia text;
  o public.orders;
begin
  perform pg_temp.act(pg_temp.id('ana'));
  v_ana := public.my_referral() ->> 'code';
  perform pg_temp.act(pg_temp.id('nel'));
  perform public.apply_referral_code(v_ana);
  perform pg_temp.su();

  -- Achat sous le minimum (1 500 < 2 000) : frais offerts, mais pas de qualification.
  o := pg_temp.get(pg_temp.buy('nel', pg_temp.listing('vic', 'Ceinture', 1500)));
  assert o.buyer_fee_waived and o.status = 'COMPLETED', 'petit achat sans frais';
  assert (select status from public.referrals where referee_id = pg_temp.id('nel')) = 'pending', 'pas qualifié sous le minimum';
  -- Achat suffisant : Ana (sans annonce) gagne un achat sans frais.
  o := pg_temp.get(pg_temp.buy('nel', pg_temp.listing('vic', 'Veste', 3000)));
  assert o.buyer_fee = 150 and not o.buyer_fee_waived, 'avantage déjà utilisé';
  assert (select status from public.referrals where referee_id = pg_temp.id('nel')) = 'qualified', 'qualifié au 2e achat';
  assert (select count(*) from public.referral_perks where user_id = pg_temp.id('ana') and kind = 'buyer_fee_waiver' and order_id is null) = 1,
    'Ana a un achat sans frais';
  o := pg_temp.get(pg_temp.buy('ana', pg_temp.listing('vic', 'Chemise', 2500), false));
  assert o.buyer_fee_waived, 'Ana utilise son avantage';
  perform private.transition_order(o.id, 'CANCELLED', 'buyer');

  -- Plafond : 1 par mois pour la démonstration. Pia a déjà 1 récompense.
  update public.app_settings set value = '1' where key = 'referral_max_rewards_per_month';
  perform pg_temp.act(pg_temp.id('pia'));
  v_pia := public.my_referral() ->> 'code';
  perform pg_temp.act(pg_temp.id('moe'));
  perform public.apply_referral_code(v_pia);
  perform pg_temp.su();
  perform pg_temp.buy('moe', pg_temp.listing('vic', 'Boubou', 4000));
  assert (select status = 'qualified' and not rewarded from public.referrals where referee_id = pg_temp.id('moe')), 'qualifié sans récompense';
  assert (select count(*) from public.referral_perks where user_id = pg_temp.id('pia') and order_id is null) = 2, 'pas de nouvel avantage';
  assert exists (select 1 from public.notifications where user_id = pg_temp.id('pia') and title = 'Plafond de parrainage atteint'), 'plafond notifié';
  update public.app_settings set value = '10' where key = 'referral_max_rewards_per_month';

  -- Avantage expiré : ignoré.
  update public.referral_perks set expires_at = now() - interval '1 minute' where user_id = pg_temp.id('ana');
  o := pg_temp.get(pg_temp.buy('ana', pg_temp.listing('vic', 'Tunique', 2500), false));
  assert not o.buyer_fee_waived, 'avantage expiré ignoré';
  perform private.transition_order(o.id, 'CANCELLED', 'buyer');

  -- Parrainage fermé : plus de saisie.
  update public.app_settings set value = '0' where key = 'referral_enabled';
  perform pg_temp.act(pg_temp.id('vic'));
  perform pg_temp.expect_error(format($q$select public.apply_referral_code(%L)$q$, v_pia), 'fermé');
  perform pg_temp.su();
  update public.app_settings set value = '1' where key = 'referral_enabled';
  perform pg_temp.ok('marraine acheteuse récompensée, achat minimum, plafond mensuel, expiration, fermeture');
end;
$$;

\echo 'referral_scenario : toutes les vérifications sont passées.'
rollback;
