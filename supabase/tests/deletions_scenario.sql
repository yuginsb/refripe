-- Suppressions côté membre : notifications, annonces, conversations.
\set ON_ERROR_STOP 1

-- D1 : un membre efface ses notifications, pas celles des autres.
begin;
do $$
declare u1 uuid; u2 uuid;
begin
  select id into u1 from public.profiles order by id limit 1;
  select id into u2 from public.profiles where id <> u1 order by id limit 1;
  insert into public.notifications (user_id, kind, title) values (u1, 'message', 'n1'), (u2, 'message', 'n2');
  perform set_config('test.u1', u1::text, true);
  perform set_config('test.u2', u2::text, true);
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.u1'), true);
delete from public.notifications where title in ('n1', 'n2');
reset role;
do $$ begin
  assert not exists (select 1 from public.notifications where title = 'n1'), 'D1 KO : n1 pas effacée';
  assert exists (select 1 from public.notifications where title = 'n2'), 'D1 KO : n2 d''un autre membre effacée';
  raise notice 'OK  D1 notifications';
end $$;
rollback;

-- D2 : supprimer une annonce active ; refus si commande en cours ; refus pour un autre membre.
begin;
do $$
declare l record; v uuid;
begin
  select id, seller_id into l from public.listings where status = 'active' and deleted_at is null limit 1;
  perform set_config('request.jwt.claim.sub', l.seller_id::text, true);
  perform public.delete_listing(l.id);
  assert (select status = 'removed' and deleted_at is not null from public.listings where id = l.id), 'D2 KO : non supprimée';

  select o.listing_id into v from public.orders o
   where o.status not in ('COMPLETED', 'CANCELLED', 'REFUNDED') limit 1;
  if v is not null then
    perform set_config('request.jwt.claim.sub', (select seller_id::text from public.listings where id = v), true);
    begin
      perform public.delete_listing(v);
      raise exception 'D2 KO : suppression acceptée pendant une commande';
    exception when raise_exception then
      if sqlerrm like 'D2 KO%' then raise; end if;
    end;
  end if;

  select id into v from public.listings where status = 'active' and seller_id <> l.seller_id limit 1;
  perform set_config('request.jwt.claim.sub', l.seller_id::text, true);
  begin
    perform public.delete_listing(v);
    raise exception 'D2 KO : annonce d''un autre membre supprimée';
  exception when raise_exception then
    if sqlerrm like 'D2 KO%' then raise; end if;
  end;
  raise notice 'OK  D2 annonces';
end $$;
rollback;

-- D3 : effacer une discussion la cache de mon côté seulement, elle revient au message suivant.
begin;
do $$
declare c record; n int;
begin
  select id, user_a, user_b into c from public.conversations limit 1;
  if c.id is null then raise notice 'D3 ignoré : aucune discussion'; return; end if;
  perform set_config('request.jwt.claim.sub', c.user_a::text, true);
  perform public.clear_conversation(c.id);
  set local role authenticated;
  select count(*) into n from public.my_conversations where id = c.id;
  assert n = 0, 'D3 KO : discussion encore visible';
  perform set_config('request.jwt.claim.sub', c.user_b::text, true);
  select count(*) into n from public.my_conversations where id = c.id;
  assert n = 1, 'D3 KO : discussion cachée pour l''autre membre';
  reset role;
  update public.conversations set last_message_at = clock_timestamp() + interval '1 second' where id = c.id;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c.user_a::text, true);
  select count(*) into n from public.my_conversations where id = c.id;
  assert n = 1, 'D3 KO : discussion pas revenue après un nouveau message';
  reset role;
  raise notice 'OK  D3 conversations';
end $$;
rollback;
