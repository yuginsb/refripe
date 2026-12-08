-- ReFripe v4.5 (suite) : mots de recherche pour les nouveaux types (fichier séparé : les valeurs
-- ajoutées à l'enum item_type doivent être validées avant d'être utilisées).
insert into private.search_synonyms (word, item_type) values
  ('tshirt', 'tshirt'), ('tee', 'tshirt'), ('polo', 'tshirt'), ('maillot', 'tshirt'), ('debardeur', 'tshirt'),
  ('pull', 'pull'), ('sweat', 'pull'), ('hoodie', 'pull'), ('gilet', 'pull'),
  ('veste', 'veste'), ('manteau', 'veste'), ('blouson', 'veste'), ('blazer', 'veste'),
  ('boubou', 'traditionnel'), ('bazin', 'traditionnel'), ('kaftan', 'traditionnel'), ('caftan', 'traditionnel'),
  ('dashiki', 'traditionnel'), ('agbada', 'traditionnel'), ('kente', 'traditionnel'), ('complet', 'traditionnel'),
  ('short', 'short'), ('bermuda', 'short'), ('culotte', 'short'),
  ('sandale', 'sandales'), ('sandales', 'sandales'), ('claquette', 'sandales'), ('claquettes', 'sandales'), ('tong', 'sandales'),
  ('chemisier', 'chemise'), ('blouse', 'chemise')
on conflict do nothing;
