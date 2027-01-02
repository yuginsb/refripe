-- Vendre plus vite :
-- 1. une seule photo obligatoire (réglage min_photos, lu par app_config() et le trigger des annonces) ;
-- 2. prix suggérés à l'étape prix : quartiles des prix des annonces du même type (agrégats seulement).
-- La notification « Annonce en ligne » à la validation d'une annonce en vérification existe déjà
-- (public.admin_moderate_listing, migration 20261212000006) : rien à ajouter ici.

update public.app_settings set value = '1' where key = 'min_photos';

-- Message lisible au singulier (« 1 photo minimum ») ; même contrôle que la v4 sinon.
create or replace function private.listings_check_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_min integer;
  v_max integer;
  v_n integer := coalesce(cardinality(new.photos), 0);
begin
  if new.defect_level <> 'none' and char_length(btrim(coalesce(new.defect_comment, ''))) < 3 then
    raise exception 'defect_comment: décrivez le défaut (3 caractères minimum).' using hint = 'defect_comment_required';
  end if;

  if new.status <> 'active' then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.photos is not distinct from old.photos
     and old.status in ('active', 'reserved') then
    return new;
  end if;

  v_min := greatest(coalesce(private.setting_num('min_photos'), 1)::integer, 1);
  v_max := private.setting_num('max_photos')::integer;
  if v_n < v_min then
    raise exception 'photos_count: % minimum', case when v_min = 1 then '1 photo' else v_min || ' photos' end
      using hint = 'photos_count';
  end if;
  if v_n > v_max then
    raise exception 'photos_count: % photos maximum', v_max using hint = 'photos_count';
  end if;
  return new;
end;
$$;

-- Prix suggérés pour un type d'article : 25 %, 50 % et 75 % des prix des annonces en vente, réservées
-- ou vendues des 180 derniers jours (hors annonces retirées ou en vérification). Lecture seule,
-- agrégats uniquement : ni annonce ni vendeur. Moins de 5 annonces : { n } seul, l'app prend ses prix par défaut.
create or replace function public.listing_price_hints(p_item_type text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when count(*) >= 5 then jsonb_build_object(
      'n', count(*),
      'low', round(percentile_cont(0.25) within group (order by l.price)::numeric),
      'median', round(percentile_cont(0.5) within group (order by l.price)::numeric),
      'high', round(percentile_cont(0.75) within group (order by l.price)::numeric))
    else jsonb_build_object('n', count(*)) end
  from public.listings l
  where l.item_type::text = p_item_type
    and l.status in ('active', 'reserved', 'sold')
    and l.created_at > now() - interval '180 days'
    and l.price between 100 and 1000000;
$$;
revoke all on function public.listing_price_hints(text) from public;
grant execute on function public.listing_price_hints(text) to anon, authenticated;
