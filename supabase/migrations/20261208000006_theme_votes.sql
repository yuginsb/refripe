-- ReFripe, phase de test : vote pour le thème de couleurs (version web).
-- Un vote par membre, modifiable, avec un commentaire facultatif. Chacun lit son propre vote ;
-- le total des voix s'obtient par public.theme_vote_results() (membres connectés seulement).
create table public.theme_votes (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  theme      text not null check (theme in ('refripe', 'turquoise', 'lagon', 'mono')),
  comment    text not null default '' check (char_length(comment) <= 500),
  updated_at timestamptz not null default now()
);

alter table public.theme_votes enable row level security;

create policy theme_votes_select_own on public.theme_votes
  for select to authenticated using (user_id = (select auth.uid()));
create policy theme_votes_insert_own on public.theme_votes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy theme_votes_update_own on public.theme_votes
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.theme_votes from anon, authenticated;
grant select, insert, update on public.theme_votes to authenticated;
grant all on public.theme_votes to service_role;

create function public.theme_vote_results()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'total', (select count(*) from public.theme_votes),
    'counts', coalesce((select jsonb_object_agg(theme, n) from (
      select theme, count(*) as n from public.theme_votes group by theme
    ) as x), '{}'::jsonb)
  );
$$;

revoke all on function public.theme_vote_results() from public, anon;
grant execute on function public.theme_vote_results() to authenticated, service_role;

comment on table public.theme_votes is 'Phase de test : thème de couleurs préféré de chaque membre (web).';
