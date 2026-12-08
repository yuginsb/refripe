-- « Pour qui : Tout » (accessoires, sacs, pièces unisexes) : nouvelle valeur de genre.
-- Seule dans son fichier : une valeur d'enum ajoutée ne peut servir que dans une transaction suivante.
alter type public.gender add value if not exists 'mixte';
