-- ReFripe v4.3 : jusqu'à 20 photos par annonce (au lieu de 8).
alter table public.listings drop constraint if exists listings_photos_check;
alter table public.listings add constraint listings_photos_check check (cardinality(photos) <= 20);

update public.app_settings
   set value = '20',
       description = 'Nombre maximum de photos par annonce (20 au plus : contrainte de la table listings)',
       updated_at = now()
 where key = 'max_photos';
