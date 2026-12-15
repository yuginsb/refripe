-- Identifiants courts : même calcul que l'app (app/src/lib/__tests__/ref.test.ts).
\set ON_ERROR_STOP on
do $$
begin
  assert public.short_ref('a0000000-0000-4000-8000-000000000001') = '5000000001', public.short_ref('a0000000-0000-4000-8000-000000000001');
  assert public.short_ref('603617c0-8e0f-4782-9afd-8d3e79fbbe67') = '7d11q3pc38', public.short_ref('603617c0-8e0f-4782-9afd-8d3e79fbbe67');
  assert public.short_ref('00000000-0000-0000-0000-ffffffffffff') = '7zzzzzzzzz', public.short_ref('00000000-0000-0000-0000-ffffffffffff');
  assert (select count(*) from public.listings where ref <> public.short_ref(id)) = 0, 'ref des annonces';
  assert has_column_privilege('anon', 'public.listings', 'ref', 'select'), 'ref lisible';
  raise notice 'short_refs OK';
end $$;
