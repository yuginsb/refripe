-- Suppressions côté membre : notifications, annonces, conversations.

-- 1. Notifications : un membre peut effacer les siennes.
grant delete on public.notifications to authenticated;
drop policy if exists notifications_delete_own on public.notifications;
create policy notifications_delete_own on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));

-- 2. Annonces : « Supprimer » retire l'annonce de partout, vendue comprise, sauf pendant une commande
--    en cours. Les commandes gardent leur copie (titre, photo, prix), l'historique ne bouge pas.
alter table public.listings add column if not exists deleted_at timestamptz;

create or replace function public.delete_listing(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller uuid;
  v_status public.listing_status;
begin
  select l.seller_id, l.status into v_seller, v_status
  from public.listings l where l.id = p_listing_id for update;
  if v_seller is null then
    raise exception 'not_found: annonce introuvable.' using hint = 'not_found';
  end if;
  if v_seller is distinct from (select auth.uid()) then
    raise exception 'forbidden: ce n''est pas ton annonce.' using hint = 'forbidden';
  end if;
  if v_status = 'reserved' or exists (
    select 1 from public.orders o
     where o.listing_id = p_listing_id
       and o.status not in ('COMPLETED', 'CANCELLED', 'REFUNDED')
  ) then
    raise exception 'invalid_state: une commande est en cours sur cet article, termine-la avant de supprimer l''annonce.'
      using hint = 'invalid_state';
  end if;
  update public.listings
     set status = 'removed', deleted_at = coalesce(deleted_at, now()), updated_at = now()
   where id = p_listing_id;
end;
$$;
revoke all on function public.delete_listing(uuid) from public, anon;
grant execute on function public.delete_listing(uuid) to authenticated;

-- 3. Conversations : « Supprimer » efface la discussion de MON côté seulement (l'autre membre la garde).
--    Elle revient si un nouveau message arrive, sans les anciens messages.
alter table public.conversations
  add column if not exists cleared_at_a timestamptz,
  add column if not exists cleared_at_b timestamptz;

create or replace view public.my_conversations
with (security_invoker = true) as
select
  c.id,
  c.listing_id,
  case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end as other_user_id,
  c.last_message,
  c.last_message_at,
  case when c.user_a = (select auth.uid()) then c.unread_a else c.unread_b end as unread_count,
  case when c.user_a = (select auth.uid()) then c.cleared_at_a else c.cleared_at_b end as cleared_at
from public.conversations c
where (select auth.uid()) in (c.user_a, c.user_b)
  and not private.is_blocked(c.user_a, c.user_b)
  and coalesce(c.last_message_at > (case when c.user_a = (select auth.uid()) then c.cleared_at_a else c.cleared_at_b end), true);

create or replace function public.clear_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c record;
begin
  select user_a, user_b into c from public.conversations where id = p_conversation_id for update;
  if c.user_a is null or me is null or me not in (c.user_a, c.user_b) then
    raise exception 'not_found: discussion introuvable.' using hint = 'not_found';
  end if;
  if me = c.user_a then
    update public.conversations set cleared_at_a = now(), unread_a = 0 where id = p_conversation_id;
  else
    update public.conversations set cleared_at_b = now(), unread_b = 0 where id = p_conversation_id;
  end if;
end;
$$;
revoke all on function public.clear_conversation(uuid) from public, anon;
grant execute on function public.clear_conversation(uuid) to authenticated;
