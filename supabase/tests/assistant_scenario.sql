-- Assistant : quota par jour, coupure, droits.
\set ON_ERROR_STOP on
begin;
do $$
declare
  u uuid := gen_random_uuid();
  r jsonb;
  i int;
begin
  insert into auth.users (id, email) values (u, 'assistant@test.local');
  update public.app_settings set value = '3' where key = 'assistant_daily_limit';
  for i in 1..3 loop
    r := public.assistant_take(u);
    if not (r->>'ok')::boolean then raise exception 'question % refusée : %', i, r; end if;
  end loop;
  if (r->>'left')::int <> 0 then raise exception 'reste attendu 0 : %', r; end if;
  r := public.assistant_take(u);
  if (r->>'ok')::boolean or r->>'reason' <> 'quota' then raise exception 'quota non appliqué : %', r; end if;
  update public.app_settings set value = '0' where key = 'assistant_ai_enabled';
  r := public.assistant_take(gen_random_uuid());
  if (r->>'ok')::boolean or r->>'reason' <> 'disabled' then raise exception 'coupure non appliquée : %', r; end if;
  if has_function_privilege('authenticated', 'public.assistant_take(uuid)', 'execute') then
    raise exception 'assistant_take ne doit pas être ouverte aux membres';
  end if;
  raise notice 'assistant OK';
end $$;
rollback;
