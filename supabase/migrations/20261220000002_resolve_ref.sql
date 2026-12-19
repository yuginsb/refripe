-- Adresses courtes : retrouver l'UUID d'une référence (/annonce/7d11q3pc38) même quand la ligne n'est
-- pas lisible directement. Avant, l'app lisait la table : une annonce réservée ou vendue (cachée par
-- la policy des annonces) donnait « Cette page n'existe pas ou plus » au rechargement de la page.
-- Ne renvoie que l'UUID ; l'écran charge ensuite ce que le membre a le droit de voir.
--   annonce, profil : tout le monde ; commande : acheteur, vendeur ou équipe ; conversation : ses deux membres ou l'équipe.
create or replace function public.resolve_ref(p_kind text, p_ref text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ref text := lower(coalesce(p_ref, ''));
  v_uid uuid := auth.uid();
  v_staff boolean := v_uid is not null and private.staff_role() is not null;
  v_id uuid;
begin
  if v_ref !~ '^[0-9a-z]{10}$' then return null; end if;
  if p_kind = 'listing' then
    select id into v_id from public.listings where ref = v_ref and status <> 'removed' limit 1;
  elsif p_kind = 'profile' then
    select id into v_id from public.profiles where ref = v_ref limit 1;
  elsif p_kind = 'order' then
    select id into v_id from public.orders
     where ref = v_ref and (v_staff or buyer_id = v_uid or seller_id = v_uid) limit 1;
  elsif p_kind = 'conversation' then
    select id into v_id from public.conversations
     where ref = v_ref and (v_staff or user_a = v_uid or user_b = v_uid) limit 1;
  end if;
  return v_id;
end;
$$;
revoke all on function public.resolve_ref(text, text) from public;
grant execute on function public.resolve_ref(text, text) to anon, authenticated;
