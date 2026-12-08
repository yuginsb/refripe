-- Deux palettes de plus au banc de test : vert sauge et crème, bleu nuit et bleu électrique.
alter table public.theme_votes drop constraint theme_votes_theme_check;
alter table public.theme_votes add constraint theme_votes_theme_check
  check (theme in ('refripe', 'turquoise', 'lagon', 'mono', 'sauge', 'electrique'));
