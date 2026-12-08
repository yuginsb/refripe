-- Mots de recherche pour les livres (fichier séparé : la valeur 'livre' doit être validée avant).
insert into private.search_synonyms (word, item_type) values
  ('livre', 'livre'), ('livres', 'livre'), ('roman', 'livre'), ('romans', 'livre'), ('bouquin', 'livre'),
  ('bd', 'livre'), ('manga', 'livre'), ('mangas', 'livre'), ('manuel', 'livre'), ('manuels', 'livre')
on conflict do nothing;
