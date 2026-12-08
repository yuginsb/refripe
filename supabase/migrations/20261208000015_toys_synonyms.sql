-- Mots de recherche pour les jouets et jeux (fichier séparé : la valeur 'jouet' doit être validée avant).
insert into private.search_synonyms (word, item_type) values
  ('jouet', 'jouet'), ('jouets', 'jouet'), ('jeu', 'jouet'), ('jeux', 'jouet'), ('peluche', 'jouet'), ('peluches', 'jouet'),
  ('poupee', 'jouet'), ('poupees', 'jouet'), ('puzzle', 'jouet'), ('lego', 'jouet'), ('playstation', 'jouet'), ('console', 'jouet')
on conflict do nothing;
