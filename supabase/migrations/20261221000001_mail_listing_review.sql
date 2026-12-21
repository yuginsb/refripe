-- Alerte e-mail à l'équipe quand une annonce passe « en vérification » (première annonce d'une nouvelle
-- vendeuse, mot à vérifier…). Le cas « photo signalée » a déjà son propre e-mail (mail_on_photo_flag).
create or replace function private.mail_on_listing_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.moderation_state = 'pending' and old.moderation_state is distinct from 'pending'
     and coalesce(new.moderation_reason, '') not like 'Photo à vérifier%' then
    perform private.enqueue_email('admin_alert', private.admin_alert_email(),
      jsonb_build_object('alert', 'review', 'title', new.title, 'details', new.moderation_reason, 'path', '/admin/moderation'),
      'alert:review:' || new.id || ':' || extract(epoch from now())::bigint);
    perform private.kick_email_sender();
  end if;
  return null;
end;
$$;
revoke all on function private.mail_on_listing_review() from public, anon, authenticated;

drop trigger if exists listings_mail_review on public.listings;
create trigger listings_mail_review after update of moderation_state on public.listings
  for each row execute function private.mail_on_listing_review();

-- Les annonces déjà en attente au moment du déploiement : une alerte chacune.
do $$
declare l record;
begin
  for l in select id, title, moderation_reason from public.listings
            where moderation_state = 'pending' and coalesce(moderation_reason, '') not like 'Photo à vérifier%' loop
    perform private.enqueue_email('admin_alert', private.admin_alert_email(),
      jsonb_build_object('alert', 'review', 'title', l.title, 'details', l.moderation_reason, 'path', '/admin/moderation'),
      'alert:review:' || l.id || ':init');
  end loop;
end $$;
