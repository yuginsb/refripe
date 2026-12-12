-- Accusés de lecture : chaque membre d'une conversation garde l'heure de sa dernière lecture.
-- L'app affiche deux traits gris (message distribué) puis bleus (lu) quand l'autre a lu après l'envoi.
alter table public.conversations
  add column if not exists read_at_a timestamptz,
  add column if not exists read_at_b timestamptz;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  update public.conversations
     set unread_a = case when user_a = v_uid then 0 else unread_a end,
         unread_b = case when user_b = v_uid then 0 else unread_b end,
         read_at_a = case when user_a = v_uid then now() else read_at_a end,
         read_at_b = case when user_b = v_uid then now() else read_at_b end
   where id = p_conversation_id and v_uid in (user_a, user_b);
  if not found then
    raise exception 'Conversation introuvable.' using hint = 'not_found';
  end if;
  update public.notifications
     set read = true
   where user_id = v_uid and conversation_id = p_conversation_id and not read;
end;
$$;

-- Heure à laquelle l'autre membre a lu la conversation pour la dernière fois (null : jamais).
create or replace function public.conversation_peer_read_at(p_conversation_id uuid)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  c public.conversations;
begin
  select * into c from public.conversations where id = p_conversation_id and v_uid in (user_a, user_b);
  if not found then
    raise exception 'Conversation introuvable.' using hint = 'not_found';
  end if;
  return case when c.user_a = v_uid then c.read_at_b else c.read_at_a end;
end;
$$;

revoke all on function public.conversation_peer_read_at(uuid) from public, anon;
grant execute on function public.conversation_peer_read_at(uuid) to authenticated;
