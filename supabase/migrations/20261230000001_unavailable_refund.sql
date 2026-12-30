-- Article plus disponible après paiement.
-- 1) Une commande payée puis annulée (avant la remise) doit être remboursée : jusqu'ici, seul le statut
--    REFUNDED (litige, retour) créait la ligne « Remboursement à faire ». CANCELLED payé la crée aussi.
-- 2) Le vendeur peut déclarer l'article indisponible : la commande est annulée, l'acheteur remboursé en
--    entier (article, livraison, frais de protection) et l'annonce retirée (et non remise en vente).
create or replace function private.queue_settlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status or not private.order_really_paid(new.id) then
    return new;
  end if;
  if new.status = 'COMPLETED' then
    insert into public.settlements (order_id, kind, user_id, amount)
    values (new.id, 'payout', new.seller_id, new.seller_net + new.delivery_fee)
    on conflict (order_id, kind) do nothing;
  elsif new.status in ('REFUNDED', 'CANCELLED') then
    insert into public.settlements (order_id, kind, user_id, amount)
    values (new.id, 'refund', new.buyer_id, new.item_price + new.delivery_fee + coalesce(new.buyer_fee, 0))
    on conflict (order_id, kind) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.queue_settlement() from public, anon, authenticated;

-- Commandes déjà annulées après un vrai paiement : leur remboursement n'avait pas été mis en file.
insert into public.settlements (order_id, kind, user_id, amount)
select o.id, 'refund', o.buyer_id, o.item_price + o.delivery_fee + coalesce(o.buyer_fee, 0)
  from public.orders o
 where o.status = 'CANCELLED' and private.order_really_paid(o.id)
on conflict (order_id, kind) do nothing;

create or replace function public.cancel_unavailable(p_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or v_uid <> o.seller_id then
    raise exception 'Commande introuvable.' using hint = 'not_found';
  end if;
  if o.status not in ('PAID', 'AWAITING_SHIPMENT') then
    raise exception 'Cette commande ne peut plus être annulée : l’article a déjà été remis.' using hint = 'invalid_transition';
  end if;
  perform private.transition_order(p_order_id, 'CANCELLED', 'seller');
  -- L'article n'existe plus : l'annonce est retirée, pas remise en vente.
  update public.listings set status = 'removed', updated_at = now() where id = o.listing_id;
  return p_order_id;
end;
$$;
revoke all on function public.cancel_unavailable(uuid) from public, anon;
grant execute on function public.cancel_unavailable(uuid) to authenticated;
