-- Nouveau type d'article : jouets et jeux (sans taille).
alter type public.item_type add value if not exists 'jouet';
