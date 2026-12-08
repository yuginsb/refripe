-- Nouveau type d'article : les livres (titre = titre du livre, auteur rangé dans « brand »).
alter type public.item_type add value if not exists 'livre';
