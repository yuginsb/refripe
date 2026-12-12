-- ReFripe : back-office et modération (12/2026).
--
-- 1. Réglages de modération (clés « mod_* », illisibles par le public)
-- 2. Équipe : table staff (moderateur, support, admin), rôles vérifiés côté serveur
-- 3. Colonnes : suspension / bannissement des profils, état de modération des annonces,
--    traitement des signalements et des litiges
-- 4. Sanctions graduées (avertissement, suspension, bannissement) avec contestation
-- 5. Journal d'audit de chaque action de l'équipe
-- 6. Automatismes : mise en attente des premières annonces et des mots interdits,
--    masquage après N signalements, comptes suspendus bloqués
-- 7. RPC membres : my_staff_role, my_sanctions, appeal_sanction
-- 8. RPC équipe : admin_*
--
-- Principe : publication immédiate, contrôle après coup, avec des filtres qui mettent
-- une annonce « en vérification » (status = 'removed' + moderation_state = 'pending') :
-- une annonce en attente reste donc invisible partout où le catalogue exclut 'removed'.
-- Les membres de l'équipe se nomment uniquement en SQL (SQL Editor, rôle postgres) :
--   insert into public.staff (user_id, role) values ('<uuid>', 'admin');
-- Aucune RPC ne permet de se donner un rôle depuis l'app.

-- ===========================================================================
-- 1. Réglages
-- ===========================================================================
insert into public.app_settings (key, value, description) values
  ('mod_review_first_listings', '3',
   'Nombre de premières annonces d’un membre vérifiées avant publication (0 = aucune)'),
  ('mod_report_hide_threshold', '3',
   'Signalements de membres différents qui masquent une annonce en attendant la revue'),
  ('mod_banned_words',
   '["arme", "pistolet", "munition", "drogue", "cannabis", "contrefacon", "replica", "replique", "faux billet"]',
   'Mots qui mettent une annonce en vérification (titre, description, marque ; sans accents ni majuscules)'),
  ('mod_max_suspension_days_moderator', '30',
   'Durée maximale d’une suspension décidée par un modérateur (jours)'),
  ('mod_appeal_days', '14',
   'Délai pour contester une sanction (jours)'),
  ('mod_staff_require_aal2', 'false',
   'true = les actions de l’équipe exigent une session à double authentification Supabase (aal2)')
on conflict (key) do nothing;

-- Les réglages de modération (liste de mots, seuils) ne sont pas publics.
drop policy if exists app_settings_select_all on public.app_settings;
create policy app_settings_select_all on public.app_settings
  for select to anon, authenticated using (key not like 'mod\_%');

create or replace function private.setting_json(p_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select value from public.app_settings where key = p_key;
$$;
revoke all on function private.setting_json(text) from public, anon, authenticated;

-- ===========================================================================
-- 2. Équipe
-- ===========================================================================
create table public.staff (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  role       text not null check (role in ('moderateur', 'support', 'admin')),
  created_at timestamptz not null default now()
);
alter table public.staff enable row level security;
revoke all on public.staff from anon, authenticated;
-- Pas de policy : lecture via my_staff_role / admin_staff uniquement.

-- Rôle du membre connecté (null s'il n'est pas dans l'équipe).
create or replace function private.staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.role from public.staff s where s.user_id = (select auth.uid());
$$;
revoke all on function private.staff_role() from public, anon;
grant execute on function private.staff_role() to authenticated;  -- utilisée par une policy Storage

-- Vérifie le rôle (et la double authentification si exigée). Retourne l'uid.
create or replace function private.require_staff(p_roles text[])
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := private.require_uid();
  v_role text;
  v_aal  text;
begin
  select s.role into v_role from public.staff s where s.user_id = v_uid;
  if v_role is null or not (v_role = any (p_roles)) then
    raise exception 'forbidden: action réservée à l’équipe ReFripe.' using hint = 'forbidden';
  end if;
  if coalesce(private.setting_json('mod_staff_require_aal2'), 'false'::jsonb) = 'true'::jsonb then
    v_aal := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal';
    if v_aal is distinct from 'aal2' then
      raise exception 'mfa_required: reconnecte-toi avec la double authentification.' using hint = 'mfa_required';
    end if;
  end if;
  return v_uid;
end;
$$;
revoke all on function private.require_staff(text[]) from public, anon, authenticated;

-- ===========================================================================
-- 3. Colonnes
-- ===========================================================================
alter table public.profiles
  add column if not exists suspended_until timestamptz,
  add column if not exists banned_at       timestamptz;
-- Aucun grant : ni lecture publique ni écriture par le membre.

alter table public.listings
  add column if not exists moderation_state  text
    check (moderation_state in ('pending', 'approved', 'hidden', 'owner_banned')),
  add column if not exists moderation_reason text check (char_length(moderation_reason) <= 300),
  add column if not exists moderated_at      timestamptz,
  add column if not exists moderated_by      uuid references public.profiles (id) on delete set null;
-- Lisibles par la vendeuse (grant select sur la table + policy listings_select_own), jamais modifiables.
create index if not exists listings_moderation_pending_idx
  on public.listings (created_at) where moderation_state = 'pending';

alter table public.reports
  add column if not exists handled_by      uuid references public.profiles (id) on delete set null,
  add column if not exists handled_at      timestamptz,
  add column if not exists resolution_note text check (char_length(resolution_note) <= 500);

alter table public.disputes
  add column if not exists resolved_by uuid references public.profiles (id) on delete set null,
  add column if not exists outcome     text check (outcome in ('buyer', 'seller'));

-- ===========================================================================
-- 4. Sanctions
-- ===========================================================================
create table public.sanctions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('warning', 'suspension', 'ban')),
  reason        text not null check (char_length(reason) between 5 and 500),
  ends_at       timestamptz,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  lifted_at     timestamptz,
  lifted_by     uuid references public.profiles (id) on delete set null,
  appeal_text   text check (char_length(appeal_text) <= 1000),
  appeal_at     timestamptz,
  appeal_status text not null default 'none' check (appeal_status in ('none', 'pending', 'accepted', 'rejected')),
  constraint sanctions_ends check ((kind = 'suspension') = (ends_at is not null))
);
create index sanctions_user_idx on public.sanctions (user_id, created_at desc);
create index sanctions_appeal_idx on public.sanctions (appeal_at) where appeal_status = 'pending';

alter table public.sanctions enable row level security;
revoke all on public.sanctions from anon, authenticated;
grant select on public.sanctions to authenticated;
create policy sanctions_select_own on public.sanctions
  for select to authenticated using (user_id = (select auth.uid()));

-- ===========================================================================
-- 5. Journal d'audit
-- ===========================================================================
create table public.moderation_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  target_type text not null check (target_type in ('listing', 'report', 'user', 'sanction', 'dispute', 'setting')),
  target_id   text not null,
  reason      text not null default '',
  details     jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index moderation_log_created_idx on public.moderation_log (created_at desc);
create index moderation_log_target_idx on public.moderation_log (target_type, target_id);
alter table public.moderation_log enable row level security;
revoke all on public.moderation_log from anon, authenticated;

create or replace function private.mod_log(
  p_actor uuid, p_action text, p_target_type text, p_target_id text,
  p_reason text default '', p_details jsonb default '{}'
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.moderation_log (actor_id, action, target_type, target_id, reason, details)
  values (p_actor, p_action, p_target_type, p_target_id, coalesce(p_reason, ''), coalesce(p_details, '{}'));
$$;
revoke all on function private.mod_log(uuid, text, text, text, text, jsonb) from public, anon, authenticated;

create or replace function private.notify_moderation(p_user uuid, p_title text, p_body text, p_listing uuid default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, listing_id)
  values (p_user, 'moderation', p_title, left(coalesce(p_body, ''), 500), p_listing);
$$;
revoke all on function private.notify_moderation(uuid, text, text, uuid) from public, anon, authenticated;

-- ===========================================================================
-- 6. Automatismes
-- ===========================================================================

-- 6a. Compte suspendu ou banni : plus de nouvelle annonce, conversation, message, offre ni commande.
create or replace function private.restricted_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_until timestamptz;
  v_banned timestamptz;
begin
  if v_uid is null then
    return new; -- service_role, cron, seed
  end if;
  select p.suspended_until, p.banned_at into v_until, v_banned from public.profiles p where p.id = v_uid;
  if v_banned is not null then
    raise exception 'account_banned: ton compte est fermé. Écris au support si tu penses que c’est une erreur.'
      using hint = 'account_banned';
  end if;
  if v_until > now() then
    raise exception 'account_suspended: ton compte est suspendu jusqu’au %.',
      to_char(v_until at time zone 'Africa/Abidjan', 'DD/MM/YYYY à HH24"h"MI')
      using hint = 'account_suspended';
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['listings', 'conversations', 'messages', 'orders', 'offer_rounds'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_restricted', t);
    execute format(
      'create trigger %I before insert on public.%I for each row execute function private.restricted_guard()',
      t || '_restricted', t);
  end loop;
end;
$$;

-- 6b. Mot interdit trouvé dans un texte (null sinon). Comparaison sans accents, par mot entier.
create or replace function private.banned_word_in(p_text text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select w
    from jsonb_array_elements_text(coalesce(private.setting_json('mod_banned_words'), '[]'::jsonb)) as t(w)
   where btrim(w) <> ''
     and private.normalize_text(p_text) ~ (
       '\m' || regexp_replace(private.normalize_text(btrim(w)), '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || '\M'
     )
   limit 1;
$$;
revoke all on function private.banned_word_in(text) from public, anon, authenticated;

-- 6c. Annonce publiée ou modifiée par un membre : mise en vérification si besoin.
-- AFTER trigger : la policy d'insertion exige status = 'active' sur la ligne insérée.
create or replace function private.listing_auto_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_word text;
  v_prior integer;
begin
  if (select auth.uid()) is null or new.status <> 'active' then
    return null;
  end if;

  if tg_op = 'INSERT' then
    select count(*) into v_prior from public.listings l
     where l.seller_id = new.seller_id and l.id <> new.id;
    if v_prior < coalesce(private.setting_num('mod_review_first_listings'), 0) then
      v_reason := 'Nouvelle vendeuse : vérification avant publication';
    end if;
  end if;

  v_word := private.banned_word_in(concat_ws(' ', new.title, new.description, new.brand));
  if v_word is not null and (
       tg_op = 'INSERT'
       or private.banned_word_in(concat_ws(' ', old.title, old.description, old.brand)) is null
     ) then
    v_reason := 'Mot à vérifier : ' || v_word;
  end if;

  if v_reason is not null then
    update public.listings
       set status = 'removed', moderation_state = 'pending', moderation_reason = v_reason,
           moderated_at = null, moderated_by = null, updated_at = now()
     where id = new.id;
  end if;
  return null;
end;
$$;

drop trigger if exists listings_auto_review_insert on public.listings;
create trigger listings_auto_review_insert after insert on public.listings
  for each row execute function private.listing_auto_review();
drop trigger if exists listings_auto_review_update on public.listings;
create trigger listings_auto_review_update after update of title, description, brand on public.listings
  for each row execute function private.listing_auto_review();

-- 6d. Signalements : au-delà du seuil (membres différents), l'annonce active est masquée.
create or replace function private.report_threshold()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if new.listing_id is null then
    return null;
  end if;
  select count(distinct r.reporter_id) into v_n
    from public.reports r where r.listing_id = new.listing_id and r.status = 'open';
  if v_n >= greatest(coalesce(private.setting_num('mod_report_hide_threshold'), 3), 1) then
    update public.listings
       set status = 'removed', moderation_state = 'pending',
           moderation_reason = 'Signalée par ' || v_n || ' membres', updated_at = now()
     where id = new.listing_id and status = 'active';
  end if;
  return null;
end;
$$;

drop trigger if exists reports_threshold on public.reports;
create trigger reports_threshold after insert on public.reports
  for each row execute function private.report_threshold();

revoke all on function private.restricted_guard(), private.listing_auto_review(), private.report_threshold()
  from public, anon, authenticated;

-- ===========================================================================
-- 7. RPC membres
-- ===========================================================================
create or replace function public.my_staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.staff_role();
$$;

create or replace function public.my_sanctions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'kind', s.kind, 'reason', s.reason, 'ends_at', s.ends_at,
           'created_at', s.created_at, 'lifted_at', s.lifted_at,
           'appeal_text', s.appeal_text, 'appeal_status', s.appeal_status,
           'can_appeal', s.lifted_at is null and s.appeal_status = 'none'
                         and s.created_at > now() - private.setting_num('mod_appeal_days') * interval '1 day'
         ) order by s.created_at desc), '[]'::jsonb)
    from public.sanctions s
   where s.user_id = (select auth.uid());
$$;

create or replace function public.appeal_sanction(p_sanction_id uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  s public.sanctions;
  v_text text := btrim(coalesce(p_text, ''));
begin
  select * into s from public.sanctions where id = p_sanction_id for update;
  if not found or s.user_id <> v_uid then
    raise exception 'not_found: sanction introuvable.' using hint = 'not_found';
  end if;
  if s.lifted_at is not null or s.appeal_status <> 'none' then
    raise exception 'invalid_state: cette sanction ne peut plus être contestée.' using hint = 'invalid_state';
  end if;
  if s.created_at <= now() - private.setting_num('mod_appeal_days') * interval '1 day' then
    raise exception 'appeal_window_closed: le délai pour contester est dépassé.' using hint = 'appeal_window_closed';
  end if;
  if char_length(v_text) < 10 then
    raise exception 'invalid_text: explique en quelques mots pourquoi tu contestes.' using hint = 'invalid_text';
  end if;
  update public.sanctions
     set appeal_text = left(v_text, 1000), appeal_at = now(), appeal_status = 'pending'
   where id = s.id;
  perform private.mod_log(v_uid, 'appeal_sent', 'sanction', s.id::text, '', '{}');
end;
$$;

revoke all on function public.my_staff_role(), public.my_sanctions(), public.appeal_sanction(uuid, text) from public, anon;
grant execute on function public.my_staff_role(), public.my_sanctions(), public.appeal_sanction(uuid, text) to authenticated;

-- ===========================================================================
-- 8. RPC équipe
--    moderateur : annonces, signalements, avertissements et suspensions courtes
--    support    : litiges, fiches membres
--    admin      : tout, dont bannissement, contestations et réglages
-- ===========================================================================

-- 8a. Tableau de bord
create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  perform private.require_staff(array['moderateur', 'support', 'admin']);
  select jsonb_build_object(
    'members',            (select count(*) from public.profiles where deleted_at is null),
    'members_7d',         (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'listings_active',    (select count(*) from public.listings where status = 'active'),
    'listings_7d',        (select count(*) from public.listings where created_at > now() - interval '7 days'),
    'pending_listings',   (select count(*) from public.listings where moderation_state = 'pending'),
    'open_reports',       (select count(*) from public.reports where status = 'open'),
    'pending_appeals',    (select count(*) from public.sanctions where appeal_status = 'pending'),
    'open_disputes',      (select count(*) from public.disputes where resolved_at is null),
    'suspended_members',  (select count(*) from public.profiles where suspended_until > now() or banned_at is not null),
    'orders_30d',         (select count(*) from public.orders
                            where created_at > now() - interval '30 days'
                              and status not in ('PAYMENT_PENDING', 'CANCELLED')),
    'sales_volume_30d',   (select coalesce(sum(item_price), 0) from public.orders
                            where created_at > now() - interval '30 days'
                              and status not in ('PAYMENT_PENDING', 'CANCELLED', 'REFUNDED')),
    'commission_30d',     (select coalesce(sum(coalesce(commission_amount, 0) + buyer_fee), 0) from public.orders
                            where status = 'COMPLETED' and status_changed_at > now() - interval '30 days')
  ) into v_res;
  return v_res;
end;
$$;

-- 8b. File de modération : annonces en vérification (les plus anciennes d'abord)
create or replace function public.admin_pending_listings()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  perform private.require_staff(array['moderateur', 'admin']);
  select coalesce(jsonb_agg(x.j order by x.created_at), '[]'::jsonb) into v_res
  from (
    select l.created_at, jsonb_build_object(
      'id', l.id, 'title', l.title, 'description', l.description, 'price', l.price,
      'brand', l.brand, 'photos', to_jsonb(l.photos), 'created_at', l.created_at,
      'reason', l.moderation_reason, 'seller_id', l.seller_id, 'seller_username', p.username,
      'seller_listings', (select count(*) from public.listings l2 where l2.seller_id = l.seller_id),
      'reports', coalesce((
        select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'details', r.details,
                                            'created_at', r.created_at) order by r.created_at)
          from public.reports r where r.listing_id = l.id and r.status = 'open'), '[]'::jsonb)
    ) as j
    from public.listings l
    join public.profiles p on p.id = l.seller_id
    where l.moderation_state = 'pending'
    limit 200
  ) x;
  return v_res;
end;
$$;

-- 8c. Signalements ouverts hors annonces déjà en vérification
create or replace function public.admin_open_reports()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  perform private.require_staff(array['moderateur', 'admin']);
  select coalesce(jsonb_agg(x.j order by x.created_at), '[]'::jsonb) into v_res
  from (
    select r.created_at, jsonb_build_object(
      'id', r.id, 'reason', r.reason, 'details', r.details, 'created_at', r.created_at,
      'reporter_id', r.reporter_id, 'reporter_username', rp.username,
      'listing_id', r.listing_id, 'listing_title', l.title, 'listing_status', l.status,
      'listing_photos', to_jsonb(coalesce(l.photos, '{}'::text[])),
      'user_id', coalesce(r.reported_user_id, l.seller_id),
      'user_username', coalesce(up.username, sp.username),
      'same_target_reports', (
        select count(*) from public.reports r2
         where r2.status = 'open'
           and (r2.listing_id = r.listing_id or r2.reported_user_id = r.reported_user_id))
    ) as j
    from public.reports r
    join public.profiles rp on rp.id = r.reporter_id
    left join public.listings l on l.id = r.listing_id
    left join public.profiles up on up.id = r.reported_user_id
    left join public.profiles sp on sp.id = l.seller_id
    where r.status = 'open'
      and (l.id is null or l.moderation_state is distinct from 'pending')
    limit 300
  ) x;
  return v_res;
end;
$$;

-- 8d. Décision sur une annonce : publier (en attente) ou retirer (en attente ou active)
create or replace function public.admin_review_listing(p_listing_id uuid, p_approve boolean, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_staff(array['moderateur', 'admin']);
  l public.listings;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into l from public.listings where id = p_listing_id for update;
  if not found then
    raise exception 'not_found: annonce introuvable.' using hint = 'not_found';
  end if;

  if p_approve then
    if l.moderation_state is distinct from 'pending' then
      raise exception 'invalid_state: cette annonce n’est pas en vérification.' using hint = 'invalid_state';
    end if;
    update public.listings
       set status = 'active', moderation_state = 'approved', moderated_at = now(), moderated_by = v_uid,
           updated_at = now()
     where id = l.id;
    update public.reports
       set status = 'dismissed', handled_by = v_uid, handled_at = now(),
           resolution_note = 'Annonce vérifiée et conservée'
     where listing_id = l.id and status = 'open';
    perform private.notify_moderation(l.seller_id, 'Annonce en ligne',
      '« ' || l.title || ' » a été vérifiée et elle est visible dans le catalogue.', l.id);
    perform private.mod_log(v_uid, 'listing_approved', 'listing', l.id::text, v_reason,
      jsonb_build_object('previous_reason', l.moderation_reason));
  else
    if not (l.moderation_state = 'pending' or l.status = 'active') then
      raise exception 'invalid_state: seule une annonce active ou en vérification peut être retirée.'
        using hint = 'invalid_state';
    end if;
    if char_length(v_reason) < 5 then
      raise exception 'invalid_reason: indique le motif du retrait (il sera envoyé à la vendeuse).'
        using hint = 'invalid_reason';
    end if;
    update public.listings
       set status = 'removed', moderation_state = 'hidden', moderation_reason = left(v_reason, 300),
           moderated_at = now(), moderated_by = v_uid, updated_at = now()
     where id = l.id;
    update public.reports
       set status = 'reviewed', handled_by = v_uid, handled_at = now(), resolution_note = 'Annonce retirée'
     where listing_id = l.id and status = 'open';
    perform private.notify_moderation(l.seller_id, 'Annonce retirée',
      '« ' || l.title || ' » a été retirée : ' || v_reason, l.id);
    perform private.mod_log(v_uid, 'listing_hidden', 'listing', l.id::text, v_reason,
      jsonb_build_object('previous_status', l.status, 'previous_reason', l.moderation_reason));
  end if;
end;
$$;

-- 8e. Clôture d'un signalement sans action sur l'annonce
create or replace function public.admin_close_report(p_report_id uuid, p_action_taken boolean, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_staff(array['moderateur', 'admin']);
  r public.reports;
begin
  select * into r from public.reports where id = p_report_id for update;
  if not found then
    raise exception 'not_found: signalement introuvable.' using hint = 'not_found';
  end if;
  if r.status <> 'open' then
    raise exception 'invalid_state: signalement déjà traité.' using hint = 'invalid_state';
  end if;
  update public.reports
     set status = case when p_action_taken then 'reviewed' else 'dismissed' end,
         handled_by = v_uid, handled_at = now(), resolution_note = left(btrim(coalesce(p_note, '')), 500)
   where id = r.id;
  perform private.mod_log(v_uid, case when p_action_taken then 'report_reviewed' else 'report_dismissed' end,
    'report', r.id::text, coalesce(p_note, ''),
    jsonb_build_object('listing_id', r.listing_id, 'user_id', r.reported_user_id, 'reason', r.reason));
end;
$$;

-- 8f. Membres
create or replace function public.admin_find_members(p_query text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_staff(array['moderateur', 'support', 'admin']);
  v_role text := private.staff_role();
  v_q text := btrim(coalesce(p_query, ''));
  v_res jsonb;
begin
  select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) into v_res
  from (
    select p.created_at, jsonb_build_object(
      'id', p.id, 'username', p.username, 'first_name', p.first_name, 'city', p.city,
      'district', p.district, 'created_at', p.created_at, 'sales_count', p.sales_count,
      'rating', p.rating, 'suspended_until', p.suspended_until, 'banned_at', p.banned_at,
      'staff_role', (select s.role from public.staff s where s.user_id = p.id),
      'phone', case when v_role in ('support', 'admin') then p.phone end,
      'reports_received', (
        select count(*) from public.reports r
          left join public.listings l on l.id = r.listing_id
         where r.reported_user_id = p.id or l.seller_id = p.id),
      'sanctions', (select count(*) from public.sanctions s where s.user_id = p.id)
    ) as j
    from public.profiles p
    where p.deleted_at is null
      and (
        v_q = ''
        or p.username ilike '%' || v_q || '%'
        or p.first_name ilike '%' || v_q || '%'
        or p.id::text = v_q
        or (v_role in ('support', 'admin') and p.phone is not null
            and regexp_replace(p.phone, '\D', '', 'g') like '%' || nullif(regexp_replace(v_q, '\D', '', 'g'), '') || '%')
      )
    order by p.created_at desc
    limit 40
  ) x;
  return v_res;
end;
$$;

create or replace function public.admin_member_sanctions(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  perform private.require_staff(array['moderateur', 'support', 'admin']);
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'kind', s.kind, 'reason', s.reason, 'ends_at', s.ends_at, 'created_at', s.created_at,
           'created_by_username', cb.username, 'lifted_at', s.lifted_at,
           'appeal_text', s.appeal_text, 'appeal_status', s.appeal_status
         ) order by s.created_at desc), '[]'::jsonb)
    into v_res
    from public.sanctions s
    left join public.profiles cb on cb.id = s.created_by
   where s.user_id = p_user_id;
  return v_res;
end;
$$;

-- Recalcule suspended_until à partir des suspensions encore en cours.
create or replace function private.refresh_suspension(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles p
     set suspended_until = (
           select max(s.ends_at) from public.sanctions s
            where s.user_id = p_user and s.kind = 'suspension' and s.lifted_at is null and s.ends_at > now()),
         updated_at = now()
   where p.id = p_user;
$$;
revoke all on function private.refresh_suspension(uuid) from public, anon, authenticated;

create or replace function public.admin_sanction(p_user_id uuid, p_kind text, p_reason text, p_days integer default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_staff(array['moderateur', 'admin']);
  v_role text := private.staff_role();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_ends timestamptz;
  v_id uuid;
  v_hidden integer := 0;
begin
  if p_kind not in ('warning', 'suspension', 'ban') then
    raise exception 'invalid_kind: type de sanction inconnu.' using hint = 'invalid_kind';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id and deleted_at is null) then
    raise exception 'not_found: membre introuvable.' using hint = 'not_found';
  end if;
  if p_user_id = v_uid or exists (select 1 from public.staff where user_id = p_user_id) then
    raise exception 'forbidden: impossible de sanctionner un membre de l’équipe.' using hint = 'forbidden';
  end if;
  if char_length(v_reason) < 5 then
    raise exception 'invalid_reason: indique le motif (il sera envoyé au membre).' using hint = 'invalid_reason';
  end if;
  if p_kind = 'ban' and v_role <> 'admin' then
    raise exception 'forbidden: seul un admin peut fermer un compte.' using hint = 'forbidden';
  end if;
  if p_kind = 'suspension' then
    if p_days is null or p_days < 1 or p_days > 365 then
      raise exception 'invalid_days: durée de suspension entre 1 et 365 jours.' using hint = 'invalid_days';
    end if;
    if v_role <> 'admin' and p_days > private.setting_num('mod_max_suspension_days_moderator') then
      raise exception 'forbidden: suspension de plus de % jours réservée aux admins.',
        private.setting_num('mod_max_suspension_days_moderator') using hint = 'forbidden';
    end if;
    v_ends := now() + p_days * interval '1 day';
  end if;

  insert into public.sanctions (user_id, kind, reason, ends_at, created_by)
  values (p_user_id, p_kind, left(v_reason, 500), v_ends, v_uid)
  returning id into v_id;

  if p_kind = 'suspension' then
    perform private.refresh_suspension(p_user_id);
    perform private.notify_moderation(p_user_id, 'Compte suspendu',
      'Ton compte est suspendu ' || p_days || ' jours : ' || v_reason
      || '. Tu peux contester depuis Réglages, Avertissements et sanctions.');
  elsif p_kind = 'ban' then
    update public.profiles set banned_at = now(), updated_at = now() where id = p_user_id;
    update public.listings
       set status = 'removed', moderation_state = 'owner_banned', moderation_reason = 'Compte fermé',
           moderated_at = now(), moderated_by = v_uid, updated_at = now()
     where seller_id = p_user_id and status = 'active';
    get diagnostics v_hidden = row_count;
    perform private.notify_moderation(p_user_id, 'Compte fermé',
      'Ton compte a été fermé : ' || v_reason
      || '. Tu peux contester depuis Réglages, Avertissements et sanctions.');
  else
    perform private.notify_moderation(p_user_id, 'Avertissement',
      v_reason || '. En cas de récidive, ton compte peut être suspendu.');
  end if;

  perform private.mod_log(v_uid, 'sanction_' || p_kind, 'user', p_user_id::text, v_reason,
    jsonb_build_object('sanction_id', v_id, 'days', p_days, 'listings_hidden', v_hidden));
  return v_id;
end;
$$;

-- Lève une sanction (fin anticipée de suspension, réouverture d'un compte).
create or replace function private.lift_sanction(p_actor uuid, p_sanction_id uuid, p_note text)
returns public.sanctions
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.sanctions;
begin
  select * into s from public.sanctions where id = p_sanction_id for update;
  if not found then
    raise exception 'not_found: sanction introuvable.' using hint = 'not_found';
  end if;
  if s.lifted_at is not null then
    raise exception 'invalid_state: sanction déjà levée.' using hint = 'invalid_state';
  end if;
  update public.sanctions set lifted_at = now(), lifted_by = p_actor where id = s.id returning * into s;

  if s.kind = 'suspension' then
    perform private.refresh_suspension(s.user_id);
  elsif s.kind = 'ban' and not exists (
    select 1 from public.sanctions o where o.user_id = s.user_id and o.kind = 'ban' and o.lifted_at is null
  ) then
    update public.profiles set banned_at = null, updated_at = now() where id = s.user_id;
    update public.listings
       set status = 'active', moderation_state = null, moderation_reason = null,
           moderated_at = now(), moderated_by = p_actor, updated_at = now()
     where seller_id = s.user_id and moderation_state = 'owner_banned';
  end if;
  perform private.mod_log(p_actor, 'sanction_lifted', 'sanction', s.id::text, coalesce(p_note, ''),
    jsonb_build_object('user_id', s.user_id, 'kind', s.kind));
  return s;
end;
$$;
revoke all on function private.lift_sanction(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.admin_lift_sanction(p_sanction_id uuid, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_staff(array['moderateur', 'admin']);
  v_kind text;
  s public.sanctions;
begin
  select kind into v_kind from public.sanctions where id = p_sanction_id;
  if v_kind = 'ban' and private.staff_role() <> 'admin' then
    raise exception 'forbidden: seul un admin peut rouvrir un compte.' using hint = 'forbidden';
  end if;
  s := private.lift_sanction(v_uid, p_sanction_id, p_note);
  if s.kind <> 'warning' then
    perform private.notify_moderation(s.user_id, 'Sanction levée',
      case s.kind when 'ban' then 'Ton compte est rouvert.' else 'Ta suspension est levée.' end);
  end if;
end;
$$;

-- Contestations en attente
create or replace function public.admin_pending_appeals()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  perform private.require_staff(array['admin']);
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'user_id', s.user_id, 'username', p.username, 'kind', s.kind, 'reason', s.reason,
           'ends_at', s.ends_at, 'created_at', s.created_at, 'created_by_username', cb.username,
           'appeal_text', s.appeal_text, 'appeal_at', s.appeal_at
         ) order by s.appeal_at), '[]'::jsonb)
    into v_res
    from public.sanctions s
    join public.profiles p on p.id = s.user_id
    left join public.profiles cb on cb.id = s.created_by
   where s.appeal_status = 'pending';
  return v_res;
end;
$$;

create or replace function public.admin_decide_appeal(p_sanction_id uuid, p_accept boolean, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_staff(array['admin']);
  s public.sanctions;
begin
  select * into s from public.sanctions where id = p_sanction_id for update;
  if not found or s.appeal_status <> 'pending' then
    raise exception 'invalid_state: aucune contestation en attente.' using hint = 'invalid_state';
  end if;
  if s.created_by = v_uid and exists (select 1 from public.staff where role = 'admin' and user_id <> v_uid) then
    raise exception 'forbidden: un autre admin doit relire ta propre décision.' using hint = 'forbidden';
  end if;
  update public.sanctions
     set appeal_status = case when p_accept then 'accepted' else 'rejected' end
   where id = s.id;
  if p_accept and s.lifted_at is null then
    perform private.lift_sanction(v_uid, s.id, coalesce(p_note, ''));
  end if;
  perform private.notify_moderation(s.user_id,
    case when p_accept then 'Contestation acceptée' else 'Contestation refusée' end,
    case when p_accept then 'La sanction est annulée.' else 'La sanction est maintenue.' end
    || case when btrim(coalesce(p_note, '')) <> '' then ' ' || btrim(p_note) else '' end);
  perform private.mod_log(v_uid, case when p_accept then 'appeal_accepted' else 'appeal_rejected' end,
    'sanction', s.id::text, coalesce(p_note, ''), jsonb_build_object('user_id', s.user_id));
end;
$$;

-- 8g. Litiges
create or replace function public.admin_open_disputes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  perform private.require_staff(array['support', 'admin']);
  select coalesce(jsonb_agg(jsonb_build_object(
           'order_id', o.id, 'listing_title', o.listing_title, 'listing_photo', o.listing_photo,
           'item_price', o.item_price, 'delivery_fee', o.delivery_fee, 'buyer_fee', o.buyer_fee,
           'status', o.status, 'delivery', o.delivery, 'payment', o.payment,
           'buyer_id', o.buyer_id, 'buyer_username', b.username,
           'seller_id', o.seller_id, 'seller_username', s.username,
           'reason', d.reason, 'details', d.details, 'photos', to_jsonb(d.photos), 'opened_at', d.opened_at
         ) order by d.opened_at), '[]'::jsonb)
    into v_res
    from public.disputes d
    join public.orders o on o.id = d.order_id
    join public.profiles b on b.id = o.buyer_id
    join public.profiles s on s.id = o.seller_id
   where d.resolved_at is null;
  return v_res;
end;
$$;

-- outcome 'buyer' : commande remboursée ; 'seller' : vente conclue (le séquestre est versé).
-- Le remboursement réel se fait chez l'agrégateur de paiement : la commande passe en REFUNDED ici.
create or replace function public.admin_resolve_dispute(p_order_id uuid, p_outcome text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_staff(array['support', 'admin']);
  d public.disputes;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if p_outcome not in ('buyer', 'seller') then
    raise exception 'invalid_outcome: choisis en faveur de l’acheteuse ou de la vendeuse.' using hint = 'invalid_outcome';
  end if;
  if char_length(v_note) < 5 then
    raise exception 'invalid_reason: explique la décision (elle sera envoyée aux deux parties).' using hint = 'invalid_reason';
  end if;
  select * into d from public.disputes where order_id = p_order_id for update;
  if not found or d.resolved_at is not null then
    raise exception 'invalid_state: aucun litige ouvert pour cette commande.' using hint = 'invalid_state';
  end if;

  perform private.transition_order(p_order_id,
    case p_outcome when 'buyer' then 'REFUNDED'::public.order_status else 'COMPLETED'::public.order_status end,
    'system');
  update public.disputes
     set resolved_at = now(), resolution = left(v_note, 2000), resolved_by = v_uid, outcome = p_outcome
   where order_id = p_order_id;

  insert into public.notifications (user_id, kind, title, body, order_id)
  select u, 'order_update', 'Litige clôturé',
         case p_outcome when 'buyer' then 'Décision en faveur de l’acheteuse (remboursement). '
                        else 'Décision en faveur de la vendeuse (vente conclue). ' end || left(v_note, 300),
         p_order_id
    from public.orders o, unnest(array[o.buyer_id, o.seller_id]) as u
   where o.id = p_order_id;

  perform private.mod_log(v_uid, 'dispute_resolved', 'dispute', p_order_id::text, v_note,
    jsonb_build_object('outcome', p_outcome));
end;
$$;

-- Photos de litige : lisibles par le support et les admins.
drop policy if exists "dispute-photos: lecture par l'équipe" on storage.objects;
create policy "dispute-photos: lecture par l'équipe"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'dispute-photos' and private.staff_role() in ('support', 'admin'));

-- 8h. Réglages (admin)
create or replace function public.admin_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  perform private.require_staff(array['admin']);
  select coalesce(jsonb_agg(jsonb_build_object('key', s.key, 'value', s.value, 'description', s.description,
                                               'updated_at', s.updated_at) order by s.key), '[]'::jsonb)
    into v_res from public.app_settings s;
  return v_res;
end;
$$;

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_staff(array['admin']);
  v_old jsonb;
begin
  select value into v_old from public.app_settings where key = p_key for update;
  if v_old is null then
    raise exception 'not_found: réglage inconnu.' using hint = 'not_found';
  end if;
  if p_value is null or jsonb_typeof(p_value) <> jsonb_typeof(v_old) then
    raise exception 'invalid_value: la nouvelle valeur doit être du même type (%).', jsonb_typeof(v_old)
      using hint = 'invalid_value';
  end if;
  if jsonb_typeof(p_value) = 'number' and (p_value)::text::numeric < 0 then
    raise exception 'invalid_value: valeur négative refusée.' using hint = 'invalid_value';
  end if;
  if p_key = 'commission_rate' and (p_value)::text::numeric > 0.5 then
    raise exception 'invalid_value: commission de 50 %% au plus.' using hint = 'invalid_value';
  end if;
  update public.app_settings set value = p_value where key = p_key;
  perform private.mod_log(v_uid, 'setting_changed', 'setting', p_key, '',
    jsonb_build_object('old', v_old, 'new', p_value));
end;
$$;

-- 8i. Journal et équipe
create or replace function public.admin_log(p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  perform private.require_staff(array['moderateur', 'support', 'admin']);
  select coalesce(jsonb_agg(x.j order by x.id desc), '[]'::jsonb) into v_res
  from (
    select m.id, jsonb_build_object(
      'id', m.id, 'actor_username', p.username, 'action', m.action, 'target_type', m.target_type,
      'target_id', m.target_id, 'reason', m.reason, 'details', m.details, 'created_at', m.created_at
    ) as j
    from public.moderation_log m
    left join public.profiles p on p.id = m.actor_id
    order by m.id desc
    limit least(greatest(coalesce(p_limit, 100), 1), 500)
  ) x;
  return v_res;
end;
$$;

create or replace function public.admin_staff()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  perform private.require_staff(array['moderateur', 'support', 'admin']);
  select coalesce(jsonb_agg(jsonb_build_object('user_id', s.user_id, 'username', p.username, 'role', s.role,
                                               'created_at', s.created_at) order by s.created_at), '[]'::jsonb)
    into v_res
    from public.staff s join public.profiles p on p.id = s.user_id;
  return v_res;
end;
$$;

-- ===========================================================================
-- Droits : les RPC admin_* sont appelables par tout compte connecté,
-- mais chacune refuse d'emblée un membre hors de l'équipe (private.require_staff).
-- ===========================================================================
do $$
declare f text;
begin
  foreach f in array array[
    'admin_stats()', 'admin_pending_listings()', 'admin_open_reports()',
    'admin_review_listing(uuid, boolean, text)', 'admin_close_report(uuid, boolean, text)',
    'admin_find_members(text)', 'admin_member_sanctions(uuid)',
    'admin_sanction(uuid, text, text, integer)', 'admin_lift_sanction(uuid, text)',
    'admin_pending_appeals()', 'admin_decide_appeal(uuid, boolean, text)',
    'admin_open_disputes()', 'admin_resolve_dispute(uuid, text, text)',
    'admin_settings()', 'admin_set_setting(text, jsonb)', 'admin_log(integer)', 'admin_staff()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end;
$$;

grant all on public.staff, public.sanctions, public.moderation_log to service_role;
grant usage, select on all sequences in schema public to service_role;
