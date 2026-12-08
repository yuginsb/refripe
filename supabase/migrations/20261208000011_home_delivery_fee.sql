-- Livraison à domicile : la vendeuse choisit qui paie et combien.
--   'offerte'  : livraison offerte (la vendeuse paie le coursier), 0 pour l'acheteuse ;
--   'fixe'     : frais fixés par la vendeuse (home_delivery_fee), payés avec l'article ;
--   'adresse'  : selon l'adresse, l'acheteuse paie le coursier à la livraison (0 au paiement).
-- Les annonces existantes passent en 'fixe' au tarif par défaut actuel.
-- Genre 'mixte' : visible dans les recherches Femme et Homme.

alter table public.listings
  add column home_delivery text not null default 'fixe' check (home_delivery in ('offerte', 'fixe', 'adresse')),
  add column home_delivery_fee integer check (home_delivery_fee is null or home_delivery_fee between 0 and 50000);

update public.listings set home_delivery_fee = private.delivery_fee('yango') where 'yango' = any (delivery_methods);

grant insert (home_delivery, home_delivery_fee) on public.listings to authenticated;
grant update (home_delivery, home_delivery_fee) on public.listings to authenticated;

alter table public.orders add column delivery_pay_on_arrival boolean not null default false;
grant select (delivery_pay_on_arrival) on public.orders to authenticated;
comment on column public.orders.delivery_pay_on_arrival is 'Livraison à domicile « selon l’adresse » : l’acheteuse paie le coursier à la livraison.';

-- Vue publique : les deux colonnes à la fin.
create or replace view public.listings_public
with (security_barrier = true) as
select
  l.id, l.seller_id, l.title, l.description, l.price, l.old_price,
  l.size_type, l.size_value, l.size_label, l.gender, l.condition, l.brand, l.color,
  l.tags, l.city, l.district, l.photos, l.defect_comment, l.views_count,
  l.favorites_count, l.is_last_piece, l.negotiable, l.delivery_methods,
  l.status, l.created_at,
  l.item_type,
  case when l.reserved_until > now() then l.reserved_until end as reserved_until,
  case when l.reserved_until > now() then l.reserved_for end as reserved_for,
  l.defect_level,
  l.home_delivery, l.home_delivery_fee
from public.listings l
where l.status <> 'removed'
  and not exists (
    select 1 from public.blocks b
     where (b.blocker_id = (select auth.uid()) and b.blocked_id = l.seller_id)
        or (b.blocker_id = l.seller_id and b.blocked_id = (select auth.uid()))
  );
grant select on public.listings_public to anon, authenticated;

do $mig$
declare
  d text;
begin
  -- create_order : frais à domicile selon l'annonce
  d := pg_get_functiondef('public.create_order(uuid, public.delivery_method, public.payment_method, text)'::regprocedure);
  d := replace(d, 'item_price, delivery_fee, delivery, payment, delivery_address
  ) values (', 'item_price, delivery_fee, delivery, payment, delivery_address, delivery_pay_on_arrival
  ) values (');
  d := replace(d, '    private.delivery_fee(p_delivery),
    p_delivery, p_payment,
    case when p_delivery = ''yango'' then btrim(p_address) end
  )', '    case
      when p_delivery <> ''yango'' then private.delivery_fee(p_delivery)
      when l.home_delivery = ''fixe'' then coalesce(l.home_delivery_fee, private.delivery_fee(p_delivery))
      else 0
    end,
    p_delivery, p_payment,
    case when p_delivery = ''yango'' then btrim(p_address) end,
    p_delivery = ''yango'' and l.home_delivery = ''adresse''
  )');
  if d !~ 'delivery_pay_on_arrival' or d !~ 'l.home_delivery_fee' then
    raise exception 'create_order: texte attendu introuvable';
  end if;
  execute d;

  -- search_base : 'mixte' dans Femme et Homme
  d := pg_get_functiondef('private.search_base(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text, integer)'::regprocedure);
  d := replace(d, 'and (p_gender is null or lp.gender = p_gender)',
    'and (p_gender is null or lp.gender = p_gender or (lp.gender = ''mixte'' and p_gender in (''femme'', ''homme'')))');
  if d !~ 'mixte' then
    raise exception 'search_base: texte attendu introuvable';
  end if;
  execute d;
end
$mig$;
