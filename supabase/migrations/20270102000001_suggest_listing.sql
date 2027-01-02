-- Proposition automatique du titre et du type d'une annonce à partir de sa première photo
-- (Edge Function `suggest-listing`, modèle OpenAI), pour les membres connectés, avec une limite par heure.

insert into public.app_settings (key, value, description) values
  ('suggest_listing_enabled', '1', 'Vente : titre et type proposés à partir de la première photo (1 = oui, 0 = non)'),
  ('suggest_listing_hourly_limit', '30', 'Vente : propositions à partir d''une photo par membre et par heure')
on conflict (key) do nothing;

-- Compteur par membre et par heure (aucune image, aucun résultat : seulement un nombre d'appels).
create table if not exists private.suggest_listing_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  hour timestamptz not null,
  calls int not null default 0,
  primary key (user_id, hour)
);
alter table private.suggest_listing_usage enable row level security;
revoke all on table private.suggest_listing_usage from public, anon, authenticated;

-- Compte un appel si la limite de l'heure le permet (Edge Function, service_role seulement).
-- → { ok, left, reason? } ; ok = false : fonction coupée (disabled) ou limite de l'heure atteinte (quota).
create or replace function public.suggest_listing_take(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int := coalesce(private.setting_num('suggest_listing_hourly_limit'), 30)::int;
  v_hour timestamptz := date_trunc('hour', now());
  v_used int;
begin
  if coalesce(private.setting_num('suggest_listing_enabled'), 1) <> 1 then
    return jsonb_build_object('ok', false, 'left', 0, 'reason', 'disabled');
  end if;
  insert into private.suggest_listing_usage (user_id, hour, calls) values (p_user_id, v_hour, 1)
  on conflict (user_id, hour) do update set calls = private.suggest_listing_usage.calls + 1
    where private.suggest_listing_usage.calls < v_limit
  returning calls into v_used;
  if v_used is null then
    return jsonb_build_object('ok', false, 'left', 0, 'reason', 'quota');
  end if;
  -- Ménage : on ne garde que les dernières 48 heures.
  delete from private.suggest_listing_usage where hour < v_hour - interval '48 hours';
  return jsonb_build_object('ok', true, 'left', greatest(v_limit - v_used, 0));
end;
$$;
revoke all on function public.suggest_listing_take(uuid) from public, anon, authenticated;
grant execute on function public.suggest_listing_take(uuid) to service_role;
