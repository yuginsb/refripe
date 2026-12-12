-- Analyse automatique des photos d'annonces (nudité, violence…).
-- L'Edge Function `scan-photos` lit les annonces dont photo_scan = 'pending', interroge le service
-- d'analyse (OpenAI omni-moderation, gratuit) et appelle public.photo_scan_result (service_role).
-- Une photo signalée ne supprime rien : l'annonce passe « en vérification » dans la file de l'équipe.

alter table public.listings
  add column if not exists photo_scan text
    check (photo_scan in ('pending', 'clean', 'flagged', 'skipped', 'error')),
  add column if not exists photo_scanned_at timestamptz,
  add column if not exists photo_scan_labels text[] not null default '{}';

create index if not exists listings_photo_scan_pending_idx
  on public.listings (created_at) where photo_scan = 'pending';

insert into public.app_settings (key, value, description) values
  ('mod_photo_scan_enabled', '1',
   'Analyse automatique des photos d’annonces (1 = oui, 0 = non)')
on conflict (key) do nothing;

-- Nouvelle annonce ou photos changées : à analyser.
create or replace function private.listing_photo_scan_reset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.photos is distinct from old.photos then
    new.photo_scan := case when coalesce(private.setting_num('mod_photo_scan_enabled'), 1) = 1 then 'pending' else 'skipped' end;
    new.photo_scanned_at := null;
    new.photo_scan_labels := '{}';
  end if;
  return new;
end;
$$;
revoke all on function private.listing_photo_scan_reset() from public, anon, authenticated;

drop trigger if exists listings_photo_scan_reset on public.listings;
create trigger listings_photo_scan_reset before insert or update of photos on public.listings
  for each row execute function private.listing_photo_scan_reset();

-- Résultat de l'analyse (Edge Function, service_role seulement).
create or replace function public.photo_scan_result(
  p_listing_id uuid, p_state text, p_labels text[] default '{}', p_details jsonb default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.listings;
  v_labels text := array_to_string(coalesce(p_labels, '{}'), ', ');
begin
  if p_state not in ('clean', 'flagged', 'skipped', 'error') then
    raise exception 'État d’analyse inconnu : %', p_state;
  end if;
  select * into l from public.listings where id = p_listing_id for update;
  if not found then
    return;
  end if;

  update public.listings
     set photo_scan = p_state, photo_scanned_at = now(), photo_scan_labels = coalesce(p_labels, '{}')
   where id = p_listing_id;

  if p_state = 'flagged' then
    -- En vérification (comme les autres filtres). Une annonce réservée ou vendue n'est pas touchée
    -- (commande en cours) : le signalement reste dans le journal de l'équipe.
    if l.status = 'active' then
      update public.listings
         set status = 'removed', moderation_state = 'pending',
             moderation_reason = left('Photo à vérifier (analyse automatique : ' || v_labels || ')', 300),
             moderated_at = null, moderated_by = null, updated_at = now()
       where id = p_listing_id;
    end if;
    perform private.mod_log(null, 'photo_scan_flag', 'listing', p_listing_id::text,
                            'Analyse automatique : ' || v_labels, coalesce(p_details, '{}'));
  end if;
end;
$$;
revoke all on function public.photo_scan_result(uuid, text, text[], jsonb) from public, anon, authenticated;
grant execute on function public.photo_scan_result(uuid, text, text[], jsonb) to service_role;

-- File de vérification : l'équipe voit ce que l'analyse a trouvé.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.admin_pending_listings'::regproc);
  d := replace(d, $a$'reason', l.moderation_reason,$a$, $b$'reason', l.moderation_reason, 'photo_scan', l.photo_scan, 'photo_scan_labels', to_jsonb(l.photo_scan_labels),$b$);
  if d !~ 'photo_scan_labels' then
    raise exception 'admin_pending_listings : motif introuvable';
  end if;
  execute d;
end $$;
