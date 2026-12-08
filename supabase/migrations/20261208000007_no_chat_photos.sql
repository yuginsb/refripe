-- Plus d'envoi de photos dans les messages : seul le texte peut être inséré par les membres.
-- Les photos déjà envoyées restent lisibles.
revoke insert (photo_url) on public.messages from authenticated;
