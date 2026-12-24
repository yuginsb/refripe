-- Versements et remboursements (migration 20261218000001_settlements.sql). Transaction annulée à la fin.
\set ON_ERROR_STOP 1
begin;
do $$
declare
  o record; o2 record; st record; staff_id uuid; v jsonb; n int;
begin
  -- Pré-lancement (migration 20261224000001) : commission à 0, parrainage fermé, frais acheteur inchangés.
  assert (public.app_config() ->> 'commission_rate')::numeric = 0, 'commission à 0';
  assert (public.app_config() -> 'referral' ->> 'enabled') = 'false', 'parrainage fermé';
  assert (public.app_config() ->> 'buyer_fee_rate')::numeric = 0.03 and (public.app_config() ->> 'buyer_fee_min')::int = 150, 'frais acheteur inchangés';

  -- S1 : commande payée chez un vrai prestataire, terminée → versement au vendeur.
  select * into o from public.orders where status not in ('COMPLETED', 'REFUNDED') order by created_at limit 1;
  delete from public.settlements where order_id = o.id;
  insert into public.payments (order_id, provider, amount, currency, state)
  values (o.id, 'saspay', o.item_price + o.delivery_fee + coalesce(o.buyer_fee, 0), 'XOF', 'succeeded');
  update public.orders set status = 'COMPLETED' where id = o.id;
  select * into st from public.settlements where order_id = o.id;
  assert st.kind = 'payout' and st.user_id = o.seller_id and st.amount = o.seller_net + o.delivery_fee, 'S1 versement';

  -- S2 : commande payée en sandbox → rien à verser.
  select * into o2 from public.orders where status not in ('COMPLETED', 'REFUNDED') and id <> o.id order by created_at limit 1;
  delete from public.settlements where order_id = o2.id;
  delete from public.payments where order_id = o2.id;
  insert into public.payments (order_id, provider, amount, currency, state) values (o2.id, 'sandbox', 1, 'XOF', 'succeeded');
  update public.orders set status = 'REFUNDED' where id = o2.id;
  assert not exists (select 1 from public.settlements where order_id = o2.id), 'S2 sandbox ignoré';

  -- S3 : remboursement réel → somme payée à l'acheteur.
  update public.payments set provider = 'saspay' where order_id = o2.id;
  update public.orders set status = 'DISPUTED' where id = o2.id;
  update public.orders set status = 'REFUNDED' where id = o2.id;
  select * into st from public.settlements where order_id = o2.id;
  assert st.kind = 'refund' and st.user_id = o2.buyer_id
     and st.amount = o2.item_price + o2.delivery_fee + coalesce(o2.buyer_fee, 0), 'S3 remboursement';

  -- S4 : espace équipe.
  select id into staff_id from public.profiles where id not in (o.seller_id, o.buyer_id, o2.buyer_id) limit 1;
  perform set_config('request.jwt.claim.sub', o.buyer_id::text, true);
  begin perform public.admin_settlements(false); raise exception 'S4 KO : membre'; exception when others then
    if sqlerrm like 'S4 KO%' then raise; end if; end;
  insert into public.staff (user_id, role) values (staff_id, 'support') on conflict (user_id) do update set role = 'support';
  perform set_config('request.jwt.claim.sub', staff_id::text, true);
  v := public.admin_settlements(false);
  assert exists (select 1 from jsonb_array_elements(v) e where (e->>'order_id')::uuid = o.id and (e->>'amount')::int = o.seller_net + o.delivery_fee), 'S4 liste';
  select id into st from public.settlements where order_id = o.id;
  perform public.admin_settlement_done(st.id, 'wave tx 123');
  assert (select done_at is not null and reference = 'wave tx 123' from public.settlements where id = st.id), 'S4 fait';
  assert exists (select 1 from public.notifications where user_id = o.seller_id and title = 'Paiement envoyé' and order_id = o.id), 'S4 notification';
  begin perform public.admin_settlement_done(st.id, ''); raise exception 'S4 KO : deux fois'; exception when others then
    if sqlerrm like 'S4 KO%' then raise; end if; end;
  assert (public.admin_stats()->>'settlements_due') is not null, 'S4 compteur tableau de bord';
  raise notice 'OK  versements et remboursements';
end $$;
rollback;
