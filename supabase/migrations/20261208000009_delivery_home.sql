-- Livraison : main propre ou à domicile (par coursier), plus de point relais pour l'instant.
-- La valeur 'yango' de l'enum désigne désormais la livraison à domicile ; 'relais' reste dans
-- l'enum (anciennes commandes) mais n'est plus proposée.
-- 1. Adresse de livraison sur la commande (obligatoire à domicile), lisible par l'acheteuse et
--    la vendeuse ; adresse enregistrée dans profile_details pour la prochaine fois.
-- 2. Annonces : 'relais' remplacé par 'yango' ; nouvelles annonces : main propre + domicile.

alter table public.orders
  add column delivery_address text check (delivery_address is null or char_length(delivery_address) between 5 and 300);
grant select (delivery_address) on public.orders to authenticated;

alter table public.profile_details
  add column delivery_address text not null default '' check (char_length(delivery_address) <= 300);

update public.listings
   set delivery_methods = array(select distinct unnest(array_replace(delivery_methods, 'relais', 'yango')))
 where 'relais' = any (delivery_methods);
alter table public.listings alter column delivery_methods set default '{main_propre,yango}';
alter table public.listings add constraint listings_no_relay check (not ('relais' = any (delivery_methods)));

-- create_order : nouveau paramètre p_address (dernier, facultatif sauf à domicile).
do $mig$
declare
  d text;
begin
  d := pg_get_functiondef('public.create_order(uuid, public.delivery_method, public.payment_method)'::regprocedure);
  d := replace(d, 'p_payment payment_method)', 'p_payment payment_method, p_address text DEFAULT NULL::text)');
  d := replace(d, $s$  if p_payment is null then$s$, $s$  if p_delivery = 'relais' then
    raise exception 'Le point relais n’est pas encore disponible.' using hint = 'delivery_unavailable';
  end if;
  if p_delivery = 'yango' and char_length(btrim(coalesce(p_address, ''))) < 5 then
    raise exception 'Indique ton adresse de livraison.' using hint = 'address_required';
  end if;
  if char_length(btrim(coalesce(p_address, ''))) > 300 then
    raise exception 'Adresse trop longue (300 caractères maximum).' using hint = 'address_too_long';
  end if;
  if p_payment is null then$s$);
  d := replace(d, 'item_price, delivery_fee, delivery, payment
  ) values (', 'item_price, delivery_fee, delivery, payment, delivery_address
  ) values (');
  d := replace(d, 'p_delivery, p_payment
  )', $s$p_delivery, p_payment,
    case when p_delivery = 'yango' then btrim(p_address) end
  )$s$);
  if d !~ 'p_address text DEFAULT' or d !~ 'address_required' or d !~ 'delivery_address' or d !~ 'btrim\(p_address\)' then
    raise exception 'create_order: texte attendu introuvable';
  end if;
  drop function public.create_order(uuid, public.delivery_method, public.payment_method);
  execute d;
end
$mig$;

revoke all on function public.create_order(uuid, public.delivery_method, public.payment_method, text) from public, anon;
grant execute on function public.create_order(uuid, public.delivery_method, public.payment_method, text) to authenticated, service_role;

comment on column public.orders.delivery_address is 'Adresse de livraison à domicile (delivery = yango), visible par l’acheteuse et la vendeuse.';
