-- v4.1 — Retirer une annonce depuis l'app (Mon dressing).
-- `status` n'est pas modifiable directement par l'app (grant par colonnes) : on passe par une RPC
-- réservée à la vendeuse, uniquement pour une annonce active (pas réservée, pas vendue).

create function public.remove_listing(p_listing_id uuid)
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
  if v_status <> 'active' then
    raise exception 'invalid_state: annonce réservée ou vendue, impossible de la retirer.' using hint = 'invalid_state';
  end if;

  update public.listings set status = 'removed', updated_at = now() where id = p_listing_id;
end;
$$;

revoke all on function public.remove_listing(uuid) from public, anon;
grant execute on function public.remove_listing(uuid) to authenticated;
