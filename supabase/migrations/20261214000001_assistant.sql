-- Assistant ReFripe : les questions hors de la base de réponses de l'app passent par l'Edge Function
-- `assistant` (modèle OpenAI), pour les membres connectés seulement, avec un quota par jour.

insert into public.app_settings (key, value, description) values
  ('assistant_ai_enabled', '1', 'Assistant : réponses générées pour les questions hors base (1 = oui, 0 = non)'),
  ('assistant_daily_limit', '20', 'Assistant : questions générées par membre et par jour')
on conflict (key) do nothing;

create table if not exists private.assistant_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default (now() at time zone 'Africa/Abidjan')::date,
  questions int not null default 0,
  primary key (user_id, day)
);
revoke all on table private.assistant_usage from public, anon, authenticated;

-- Compte une question si le quota le permet (Edge Function, service_role seulement).
-- → { ok, left } ; ok = false : assistant coupé ou quota du jour atteint.
create or replace function public.assistant_take(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int := coalesce(private.setting_num('assistant_daily_limit'), 20)::int;
  v_today date := (now() at time zone 'Africa/Abidjan')::date;
  v_used int;
begin
  if coalesce(private.setting_num('assistant_ai_enabled'), 1) <> 1 then
    return jsonb_build_object('ok', false, 'left', 0, 'reason', 'disabled');
  end if;
  insert into private.assistant_usage (user_id, day, questions) values (p_user_id, v_today, 1)
  on conflict (user_id, day) do update set questions = private.assistant_usage.questions + 1
    where private.assistant_usage.questions < v_limit
  returning questions into v_used;
  if v_used is null then
    return jsonb_build_object('ok', false, 'left', 0, 'reason', 'quota');
  end if;
  -- Ménage : on ne garde que les 7 derniers jours.
  delete from private.assistant_usage where day < v_today - 7;
  return jsonb_build_object('ok', true, 'left', greatest(v_limit - v_used, 0));
end;
$$;
revoke all on function public.assistant_take(uuid) from public, anon, authenticated;
grant execute on function public.assistant_take(uuid) to service_role;
