-- Réception sans code de remise.
-- - L'acheteur appuie sur « J'ai reçu l'article » (confirm_received) : la vente se termine, le vendeur est payé.
-- - S'il ne le fait pas, le vendeur déclare « Article remis » (mark_handed_over) : l'acheteur a escrow_hours (72 h)
--   pour confirmer ou ouvrir un litige ; sans réponse, la vente se termine seule (cron existant).
-- - Plus de code à 4 chiffres : confirm_handoff n'est plus ouvert aux comptes connectés.

do $$
declare d text;
begin
  d := pg_get_functiondef('private.transition_order'::regproc);
  -- Le vendeur peut déclarer la remise ; l'acheteur peut confirmer avant lui.
  d := replace(d,
    $a$    when v_from = 'SHIPPED'          and p_to = 'DELIVERED'         then p_actor in ('buyer', 'system')$a$,
    $b$    when v_from = 'SHIPPED'          and p_to = 'DELIVERED'         then p_actor in ('buyer', 'seller', 'system')
    when v_from = 'AWAITING_SHIPMENT' and p_to = 'DELIVERED'        then p_actor in ('buyer', 'seller', 'system')$b$);
  d := replace(d,
    $a$    if v_from = 'SHIPPED' and p_to = 'DELIVERED' and p_actor = 'seller' then
      raise exception 'Saisis le code de remise de la commande pour confirmer la remise.' using hint = 'handoff_code_required';
    end if;
$a$, '');
  -- Plus de code généré à l'expédition.
  d := replace(d,
    $a$handoff_code = case when p_to = 'SHIPPED' then private.new_handoff_code() else handoff_code end,$a$,
    $b$handoff_code = null,$b$);
  if d !~ 'AWAITING_SHIPMENT'' and p_to = ''DELIVERED''' or d ~ 'handoff_code_required' or d ~ 'new_handoff_code' then
    raise exception 'transition_order : motif introuvable';
  end if;
  execute d;
end $$;

-- Notifications : plus de code ; la confirmation par l'acheteur ne prévient pas deux fois le vendeur.
do $$
declare d text;
begin
  d := pg_get_functiondef('private.orders_after_status_change'::regproc);
  d := replace(d,
    $a$      v_buyer_title := 'Colis expédié';
      v_buyer_body := v_item || ' est en route. Montre ton code de remise à la réception.';$a$,
    $b$      v_buyer_title := 'Article confié au coursier';
      v_buyer_body := v_item || ' est en route. À la réception, appuie sur « J’ai reçu l’article ».';$b$);
  d := replace(d,
    $a$      v_buyer_title := 'Confirme la réception';
      v_buyer_body := v_item || ' t’a été remis. Sans réponse sous ' || v_escrow || ' h, le paiement sera versé.';
      v_seller_title := 'Remise confirmée';
      v_seller_body := v_item || ' a été remis. Les fonds seront libérés après confirmation (' || v_escrow || ' h max).';$a$,
    $b$      if coalesce(current_setting('refripe.buyer_confirmed', true), '') <> 'on' then
        v_buyer_title := 'Tout est OK ?';
        v_buyer_body := 'Le vendeur indique t’avoir remis ' || v_item || '. Confirme la réception, ou signale un problème sous '
                        || v_escrow || ' h. Sans réponse, le paiement lui sera versé.';
        v_seller_title := 'Remise enregistrée';
        v_seller_body := v_item || ' : l’acheteur a ' || v_escrow || ' h pour confirmer. Les fonds sont libérés dès sa confirmation, au plus tard ensuite.';
      end if;$b$);
  if d ~ 'Montre ton code' or d !~ 'refripe.buyer_confirmed' then
    raise exception 'orders_after_status_change : motif introuvable';
  end if;
  execute d;
end $$;

-- Acheteur : « J'ai reçu l'article ».
create or replace function public.confirm_received(p_order_id uuid)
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
  if not found or v_uid not in (o.buyer_id, o.seller_id) then
    raise exception 'Commande introuvable.' using hint = 'not_found';
  end if;
  if v_uid <> o.buyer_id then
    raise exception 'Seul l’acheteur confirme la réception.' using hint = 'forbidden';
  end if;
  if o.status not in ('AWAITING_SHIPMENT', 'SHIPPED', 'DELIVERED', 'BUYER_VALIDATION') then
    raise exception 'Action impossible : la commande est « % ».', private.order_status_label(o.status)
      using hint = 'invalid_transition';
  end if;
  perform set_config('refripe.buyer_confirmed', 'on', true);
  if o.status in ('AWAITING_SHIPMENT', 'SHIPPED') then
    perform private.transition_order(o.id, 'DELIVERED', 'buyer');
  end if;
  perform private.transition_order(o.id, 'COMPLETED', 'buyer');
  return o.id;
end;
$$;

-- Vendeur : « Article remis » (en main propre ou au coursier).
create or replace function public.mark_handed_over(p_order_id uuid)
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
  if not found or v_uid not in (o.buyer_id, o.seller_id) then
    raise exception 'Commande introuvable.' using hint = 'not_found';
  end if;
  if v_uid <> o.seller_id then
    raise exception 'Seul le vendeur déclare la remise.' using hint = 'forbidden';
  end if;
  if o.status not in ('AWAITING_SHIPMENT', 'SHIPPED') then
    raise exception 'Action impossible : la commande est « % ».', private.order_status_label(o.status)
      using hint = 'invalid_transition';
  end if;
  perform private.transition_order(o.id, 'DELIVERED', 'seller');
  return o.id;
end;
$$;

revoke all on function public.confirm_received(uuid) from public, anon;
revoke all on function public.mark_handed_over(uuid) from public, anon;
grant execute on function public.confirm_received(uuid) to authenticated;
grant execute on function public.mark_handed_over(uuid) to authenticated;

-- L'ancien code n'est plus utilisé par l'app.
revoke execute on function public.confirm_handoff(uuid, text) from authenticated;
update public.orders set handoff_code = null where handoff_code is not null;
