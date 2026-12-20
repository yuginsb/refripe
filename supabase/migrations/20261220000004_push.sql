-- Notifications push (appli iPhone/Android). L'appli enregistre le jeton Expo de l'appareil à la
-- connexion ; chaque notification ReFripe (public.notifications) est aussi envoyée par le service
-- push d'Expo (https://exp.host/--/api/v2/push/send), via pg_net, sans attendre la réponse.
-- Un appui sur la notification ouvre l'écran indiqué par data.path.

create table if not exists private.push_tokens (
  token      text primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  platform   text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on private.push_tokens (user_id);

create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$' then raise exception 'invalid_token'; end if;
  if p_platform not in ('ios', 'android') then raise exception 'invalid_platform'; end if;
  -- Un appareil appartient au dernier compte connecté dessus.
  insert into private.push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

create or replace function public.unregister_push_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.push_tokens where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.register_push_token(text, text) from public, anon;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;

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
  if new.order_id is not null then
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

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function private.push_on_notification();
