-- Versements aux vendeurs et remboursements aux acheteurs (séquestre, partie sortante).
--
-- L'argent des acheteurs reste sur le solde ReFripe chez le prestataire de paiement. Quand une commande
-- se termine (COMPLETED) le vendeur doit recevoir seller_net + livraison ; quand elle est remboursée
-- (REFUNDED) l'acheteur doit récupérer tout ce qu'il a payé. Ces mouvements se font à la main (tableau de
-- bord SasPay / Wave) : la table settlements est la liste « à faire / fait » de l'espace équipe.
-- Seules les commandes payées pour de vrai (paiement réussi chez un prestataire autre que sandbox) comptent.
--
-- Aussi : commission vendeur à 5 % (décision du 18 décembre 2026) pour les nouvelles commandes.

update public.app_settings
   set value = '0.05',
       description = 'Commission ReFripe prélevée sur le prix de l’article (0.05 = 5 %), figée sur chaque commande à sa création'
 where key = 'commission_rate';

create table if not exists public.settlements (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders (id) on delete restrict,
  kind        text not null check (kind in ('payout', 'refund')),
  user_id     uuid not null references public.profiles (id) on delete restrict,
  amount      integer not null check (amount >= 0),
  created_at  timestamptz not null default now(),
  done_at     timestamptz,
  done_by     uuid references auth.users (id) on delete set null,
  reference   text not null default '',
  unique (order_id, kind)
);
alter table public.settlements enable row level security;
revoke all on public.settlements from anon, authenticated;

create or replace function private.order_really_paid(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.payments p
                  where p.order_id = p_order_id and p.state = 'succeeded' and p.provider <> 'sandbox');
$$;
revoke all on function private.order_really_paid(uuid) from public, anon, authenticated;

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
  elsif new.status = 'REFUNDED' then
    insert into public.settlements (order_id, kind, user_id, amount)
    values (new.id, 'refund', new.buyer_id, new.item_price + new.delivery_fee + coalesce(new.buyer_fee, 0))
    on conflict (order_id, kind) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.queue_settlement() from public, anon, authenticated;

drop trigger if exists orders_queue_settlement on public.orders;
create trigger orders_queue_settlement
  after update of status on public.orders
  for each row execute function private.queue_settlement();

-- Commandes déjà terminées ou remboursées, payées pour de vrai.
insert into public.settlements (order_id, kind, user_id, amount)
select o.id,
       case o.status when 'COMPLETED' then 'payout' else 'refund' end,
       case o.status when 'COMPLETED' then o.seller_id else o.buyer_id end,
       case o.status when 'COMPLETED' then o.seller_net + o.delivery_fee
                     else o.item_price + o.delivery_fee + coalesce(o.buyer_fee, 0) end
  from public.orders o
 where o.status in ('COMPLETED', 'REFUNDED') and private.order_really_paid(o.id)
on conflict (order_id, kind) do nothing;

-- Liste pour l'espace équipe : à faire (les plus anciens d'abord) ou faits (les plus récents d'abord).
create or replace function public.admin_settlements(p_done boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  perform private.require_staff(array['support', 'admin']);
  select coalesce(jsonb_agg(x.j order by x.k), '[]'::jsonb) into v_res
    from (
      select jsonb_build_object(
               'id', st.id, 'kind', st.kind, 'order_id', st.order_id, 'amount', st.amount,
               'user_id', st.user_id, 'username', p.username, 'phone', coalesce(p.phone, ''),
               'listing_title', o.listing_title, 'listing_photo', o.listing_photo,
               'created_at', st.created_at, 'done_at', st.done_at, 'reference', st.reference
             ) as j,
             case when p_done then -extract(epoch from st.done_at) else extract(epoch from st.created_at) end as k
        from public.settlements st
        join public.orders o on o.id = st.order_id
        join public.profiles p on p.id = st.user_id
       where (st.done_at is not null) = p_done
       order by k
       limit 200
    ) x;
  return v_res;
end;
$$;
revoke all on function public.admin_settlements(boolean) from public, anon;
grant execute on function public.admin_settlements(boolean) to authenticated;

-- « Fait » : l'argent a été envoyé. Le membre est prévenu.
create or replace function public.admin_settlement_done(p_id uuid, p_reference text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_staff(array['support', 'admin']);
  st public.settlements;
  v_ref text := left(btrim(coalesce(p_reference, '')), 200);
begin
  update public.settlements set done_at = now(), done_by = v_uid, reference = v_ref
   where id = p_id and done_at is null
  returning * into st;
  if not found then
    raise exception 'invalid_state: déjà marqué comme fait, ou introuvable.' using hint = 'invalid_state';
  end if;
  insert into public.notifications (user_id, kind, title, body, order_id)
  values (st.user_id, 'order_update',
          case st.kind when 'payout' then 'Paiement envoyé' else 'Remboursement envoyé' end,
          case st.kind when 'payout' then 'Ta vente est payée : ' else 'Tu es remboursé : ' end
            || replace(to_char(st.amount, 'FM999G999G999'), ',', ' ') || ' FCFA envoyés sur ton numéro de paiement.',
          st.order_id);
  perform private.mod_log(v_uid, case st.kind when 'payout' then 'payout_done' else 'refund_done' end,
    'dispute', st.order_id::text, v_ref, jsonb_build_object('amount', st.amount, 'order_id', st.order_id));
end;
$$;
revoke all on function public.admin_settlement_done(uuid, text) from public, anon;
grant execute on function public.admin_settlement_done(uuid, text) to authenticated;

-- Tableau de bord : nombre de versements et remboursements à faire.
do $$
declare
  v_def text := pg_get_functiondef('public.admin_stats()'::regprocedure);
  v_new text;
begin
  if position('settlements_due' in v_def) = 0 then
    v_new := replace(v_def,
      $a$'open_disputes',      (select count(*) from public.disputes where resolved_at is null),$a$,
      $b$'open_disputes',      (select count(*) from public.disputes where resolved_at is null),
    'settlements_due',    (select count(*) from public.settlements where done_at is null),$b$);
    if v_new = v_def then raise exception 'admin_stats : motif introuvable'; end if;
    execute v_new;
  end if;
end $$;
