-- Encouragements aux vendeurs (notifications, push compris par le trigger notifications_push) :
-- 1. vues : une annonce en vente atteint 10, 50 puis 100 vues (trigger sur listings.views_count) ;
-- 2. favoris : 3 favoris (passage quotidien) ;
-- 3. annonce en vente depuis 14 jours sans être vendue (passage quotidien), avec un lien vers « Mes annonces ».
-- Une seule notification par annonce et par palier (private.seller_tips_sent). Le dépôt n'a pas de
-- préférences de notification par type : rien à consulter.
--
-- Les nouvelles valeurs d'enum ne servent qu'à l'exécution (fonctions plpgsql, trigger, cron), jamais dans
-- cette migration : l'ajout et les fonctions peuvent donc rester dans la même transaction.

alter type public.notification_kind add value if not exists 'seller_tip';
alter type public.notification_kind add value if not exists 'listing_stale';

create table if not exists private.seller_tips_sent (
  listing_id uuid not null references public.listings (id) on delete cascade,
  tip        text not null check (tip in ('views_10', 'views_50', 'views_100', 'favorites_3', 'stale_14d')),
  sent_at    timestamptz not null default now(),
  primary key (listing_id, tip)
);
alter table private.seller_tips_sent enable row level security;
revoke all on table private.seller_tips_sent from public, anon, authenticated;

-- Envoie la notification si ce palier n'a jamais été envoyé pour cette annonce. → true si envoyée.
create or replace function private.seller_tip(p_listing uuid, p_tip text, p_kind text, p_title text, p_body text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller uuid;
begin
  insert into private.seller_tips_sent (listing_id, tip) values (p_listing, p_tip)
  on conflict do nothing;
  if not found then
    return false;
  end if;
  select seller_id into v_seller from public.listings where id = p_listing;
  if v_seller is null then
    return false;
  end if;
  insert into public.notifications (user_id, kind, title, body, listing_id)
  values (v_seller, p_kind::public.notification_kind, p_title, left(p_body, 500), p_listing);
  return true;
end;
$$;

-- 1. Vues : paliers 10, 50 et 100, au moment où le compteur les franchit (annonce en vente seulement).
create or replace function private.listings_views_tip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_step int;
begin
  if new.status <> 'active' or new.moderation_state in ('pending', 'hidden', 'owner_banned') then
    return null;
  end if;
  foreach v_step in array array[100, 50, 10] loop
    if new.views_count >= v_step and coalesce(old.views_count, 0) < v_step then
      perform private.seller_tip(new.id, 'views_' || v_step, 'seller_tip', 'Vues de votre annonce',
        'Votre annonce « ' || new.title || ' » a été vue ' || v_step || ' fois.');
      exit;
    end if;
  end loop;
  return null;
exception when others then
  raise warning 'listings_views_tip: %', sqlerrm;  -- une vue ne doit jamais échouer à cause d'une notification
  return null;
end;
$$;

drop trigger if exists listings_views_tip on public.listings;
create trigger listings_views_tip after update of views_count on public.listings
  for each row when (new.views_count > old.views_count)
  execute function private.listings_views_tip();

-- 2 et 3. Passage quotidien : favoris et annonces en vente depuis 14 jours. → nombre de notifications.
create or replace function private.send_seller_tips()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select l.id, l.title from public.listings l
     where l.status = 'active' and l.favorites_count >= 3
       and coalesce(l.moderation_state, '') not in ('pending', 'hidden', 'owner_banned')
       and not exists (select 1 from private.seller_tips_sent s where s.listing_id = l.id and s.tip = 'favorites_3')
     limit 1000
  loop
    if private.seller_tip(r.id, 'favorites_3', 'seller_tip', 'Vos favoris',
      '3 personnes ont ajouté « ' || r.title || ' » à leurs favoris. Un petit geste sur le prix peut les décider.') then
      n := n + 1;
    end if;
  end loop;

  for r in
    select l.id, l.title from public.listings l
     -- Entre 14 et 21 jours : le texte dit « 2 semaines » (les annonces plus anciennes ne sont pas relancées).
     where l.status = 'active' and l.created_at <= now() - interval '14 days' and l.created_at > now() - interval '21 days'
       and coalesce(l.moderation_state, '') not in ('pending', 'hidden', 'owner_banned')
       and not exists (select 1 from private.seller_tips_sent s where s.listing_id = l.id and s.tip = 'stale_14d')
     limit 1000
  loop
    if private.seller_tip(r.id, 'stale_14d', 'listing_stale', 'Votre annonce',
      '« ' || r.title || ' » est en ligne depuis 2 semaines. Baisser un peu le prix ou ajouter une photo peut aider.') then
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

revoke all on function private.seller_tip(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function private.listings_views_tip() from public, anon, authenticated;
revoke all on function private.send_seller_tips() from public, anon, authenticated;

-- Le matin en Côte d'Ivoire (GMT, sans heure d'été) : 10 h 07.
select cron.schedule('refripe-seller-tips', '7 10 * * *', $$select private.send_seller_tips()$$);

-- Push : une annonce « en ligne depuis 2 semaines » ouvre « Mes annonces » (changer le prix), les autres
-- notifications gardent leur écran. Même fonction que 20261220000004_push.sql, plus ce cas.
create or replace function private.push_on_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text := '/notifications';
  v_ref text;
  v_msgs jsonb;
begin
  if new.kind::text = 'listing_stale' then
    v_path := '/mes-annonces';
  elsif new.order_id is not null then
    select ref into v_ref from public.orders where id = new.order_id;
    if v_ref is not null then v_path := '/commande/' || v_ref; end if;
  elsif new.conversation_id is not null then
    select ref into v_ref from public.conversations where id = new.conversation_id;
    if v_ref is not null then v_path := '/conversation/' || v_ref; end if;
  elsif new.listing_id is not null then
    select ref into v_ref from public.listings where id = new.listing_id;
    if v_ref is not null then v_path := '/annonce/' || v_ref; end if;
  end if;
  select jsonb_agg(jsonb_build_object(
           'to', t.token, 'title', new.title, 'body', new.body, 'sound', 'default',
           'channelId', 'default', 'priority', 'high',
           'data', jsonb_build_object('path', v_path, 'notification_id', new.id)))
    into v_msgs
    from private.push_tokens t
   where t.user_id = new.user_id;
  if v_msgs is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := v_msgs,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
      timeout_milliseconds := 5000);
  end if;
  return null;
exception when others then
  raise warning 'push_on_notification: %', sqlerrm;  -- une notification ne doit jamais échouer à cause du push
  return null;
end;
$$;
