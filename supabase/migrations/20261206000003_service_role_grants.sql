-- ReFripe v4.3 : droits explicites pour service_role (Edge Functions payment-init,
-- payment-webhook, delete-account). Les projets Supabase récents n'accordent plus
-- automatiquement les tables du schéma public à service_role : sans ces droits,
-- payment-init échouait avec « permission denied for table orders ».
-- service_role ignore déjà la RLS ; il lui faut seulement les privilèges SQL.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Tables, séquences et fonctions créées plus tard par les migrations (rôle postgres).
alter default privileges for role postgres in schema public grant all on tables to service_role;
alter default privileges for role postgres in schema public grant all on sequences to service_role;
alter default privileges for role postgres in schema public grant execute on functions to service_role;

-- Retour à 8 photos maximum par annonce (stockage maîtrisé) ; la contrainte suit.
update public.app_settings
   set value = '8',
       description = 'Nombre maximum de photos par annonce (8 au plus : contrainte de la table listings)',
       updated_at = now()
 where key = 'max_photos';
alter table public.listings drop constraint if exists listings_photos_check;
alter table public.listings add constraint listings_photos_check check (cardinality(photos) <= 8) not valid;
