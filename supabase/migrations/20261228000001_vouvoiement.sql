-- Vouvoiement : tous les textes vus par les membres passent du « tu » au « vous ».
-- Messages d'erreur des RPC, notifications (offres, commandes, parrainage, sanctions, versements),
-- conseils vendeur. Même technique que 20261208000001_v4_4.sql : chaque fonction de public / private
-- qui contient un des textes est relue (pg_get_functiondef), corrigée par replace() puis recréée,
-- ce qui part toujours de sa dernière définition.
-- Restent au tutoiement, volontairement : les messages réservés à l'équipe (require_staff,
-- admin_decide_appeal, admin_review_listing, admin_resolve_dispute…).

do $mig$
declare
  r record;
  d text;
  d0 text;
  -- [ancien, nouveau] : morceaux de texte tels qu'ils sont écrits dans le code des fonctions
  -- (une apostrophe droite y est doublée).
  pairs text[][] := array[
    -- Conseils vendeur (public.seller_recommendations, public.my_listing_stats)
    [$q$ h. Expédie vite : les fonds sont libérés plus tôt et ta note reste au top.$q$, $q$ h. Expédiez vite : les fonds sont libérés plus tôt et votre note reste au top.$q$],
    [$q$'Baisse le prix de « '$q$, $q$'Baissez le prix de « '$q$],
    [$q$'Ajoute des photos à « '$q$, $q$'Ajoutez des photos à « '$q$],
    [$q$C’est ton article le plus vu ($q$, $q$C’est votre article le plus vu ($q$],
    [$q$ vues) — un partage sur ton statut WhatsApp$q$, $q$ vues) — un partage sur votre statut WhatsApp$q$],
    [$q$'Continue à répondre aussi vite'$q$, $q$'Continuez à répondre aussi vite'$q$],
    [$q$Ton temps de réponse moyen$q$, $q$Votre temps de réponse moyen$q$],
    [$q$ min) améliore ta visibilité dans Découvrir.$q$, $q$ min) améliore votre visibilité dans Découvrir.$q$],
    [$q$'Réponds plus vite aux messages'$q$, $q$'Répondez plus vite aux messages'$q$],
    [$q$'Publie un nouvel article'$q$, $q$'Publiez un nouvel article'$q$],
    [$q$aucune offre : baisse de 10 % ou ajoute des photos.$q$, $q$aucune offre : baissez de 10 % ou ajoutez des photos.$q$],
    [$q$'Ajoute des photos : face, dos et détail.'$q$, $q$'Ajoutez des photos : face, dos et détail.'$q$],
    [$q$Peu de vues : change la photo principale ou le titre.$q$, $q$Peu de vues : changez la photo principale ou le titre.$q$],
    [$q$ : propose un petit prix aux intéressées.$q$, $q$ : proposez un petit prix aux intéressées.$q$],
    [$q$Continue à découvrir aujourd’hui pour garder ta série$q$, $q$Continuez à découvrir aujourd’hui pour garder votre série$q$],

    -- Compte, profil, inscription
    [$q$Connecte-toi pour continuer.$q$, $q$Connectez-vous pour continuer.$q$],
    [$q$Termine tes commandes en cours avant de supprimer ton compte.$q$, $q$Terminez vos commandes en cours avant de supprimer votre compte.$q$],
    [$q$Complète ton profil avant de publier.$q$, $q$Complétez votre profil avant de publier.$q$],
    [$q$Complète ton profil avant d’ajouter un numéro.$q$, $q$Complétez votre profil avant d’ajouter un numéro.$q$],
    [$q$Complète ton profil avant d’acheter.$q$, $q$Complétez votre profil avant d’acheter.$q$],
    [$q$Complète ton profil pour parrainer.$q$, $q$Complétez votre profil pour parrainer.$q$],
    [$q$Complète ton profil pour utiliser un code.$q$, $q$Complétez votre profil pour utiliser un code.$q$],
    [$q$Tu dois avoir au moins 18 ans.$q$, $q$Vous devez avoir au moins 18 ans.$q$],
    [$q$Tu dois confirmer avoir au moins 18 ans.$q$, $q$Vous devez confirmer avoir au moins 18 ans.$q$],
    [$q$Choisis ton pays.$q$, $q$Choisissez votre pays.$q$],
    [$q$Choisis ta ville.$q$, $q$Choisissez votre ville.$q$],
    [$q$account_banned: ton compte est fermé. Écris au support si tu penses que c’est une erreur.$q$, $q$account_banned: votre compte est fermé. Écrivez au support si vous pensez que c’est une erreur.$q$],
    [$q$account_suspended: ton compte est suspendu jusqu’au %.$q$, $q$account_suspended: votre compte est suspendu jusqu’au %.$q$],

    -- Annonces
    [$q$forbidden: ce n''est pas ton annonce.$q$, $q$forbidden: ce n''est pas votre annonce.$q$],
    [$q$une commande est en cours sur cet article, termine-la avant de supprimer$q$, $q$une commande est en cours sur cet article, terminez-la avant de supprimer$q$],
    [$q$defect_comment: décris le défaut (3 caractères minimum).$q$, $q$defect_comment: décrivez le défaut (3 caractères minimum).$q$],
    [$q$'Nouvel article dans ta taille'$q$, $q$'Nouvel article dans votre taille'$q$],

    -- Offres
    [$q$ || ' te propose ' || $q$, $q$ || ' vous propose ' || $q$],
    [$q$ ». Article réservé pour toi $q$, $q$ ». Article réservé pour vous $q$],
    [$q$ a refusé ton offre pour « $q$, $q$ a refusé votre offre pour « $q$],
    [$q$ ». Tu peux acheter maintenant.$q$, $q$ ». Vous pouvez acheter maintenant.$q$],
    [$q$Tu ne peux pas faire d’offre sur ta propre annonce.$q$, $q$Vous ne pouvez pas faire d’offre sur votre propre annonce.$q$],
    [$q$Ton offre doit être inférieure au prix affiché (%).$q$, $q$Votre offre doit être inférieure au prix affiché (%).$q$],
    [$q$Ton offre a déjà été acceptée : tu peux acheter au prix négocié.$q$, $q$Votre offre a déjà été acceptée : vous pouvez acheter au prix négocié.$q$],
    [$q$Ton offre a été déclinée. Tu peux toujours acheter au prix affiché.$q$, $q$Votre offre a été déclinée. Vous pouvez toujours acheter au prix affiché.$q$],
    [$q$Tu as déjà fait 3 offres sur cet article.$q$, $q$Vous avez déjà fait 3 offres sur cet article.$q$],
    [$q$Attends la réponse à ton offre avant d’en refaire une.$q$, $q$Attendez la réponse à votre offre avant d’en refaire une.$q$],
    [$q$Ta nouvelle offre doit dépasser la précédente (%).$q$, $q$Votre nouvelle offre doit dépasser la précédente (%).$q$],
    [$q$'Attends la prochaine offre.'$q$, $q$'Attendez la prochaine offre.'$q$],
    [$q$Les 3 offres ont été utilisées : accepte ou refuse.$q$, $q$Les 3 offres ont été utilisées : acceptez ou refusez.$q$],

    -- Commandes, avis, litiges
    [$q$Tu ne peux pas acheter à ce membre.$q$, $q$Vous ne pouvez pas acheter à ce membre.$q$],
    [$q$Tu ne peux pas acheter ta propre annonce.$q$, $q$Vous ne pouvez pas acheter votre propre annonce.$q$],
    [$q$Indique ton adresse de livraison.$q$, $q$Indiquez votre adresse de livraison.$q$],
    [$q$Choisis un moyen de paiement.$q$, $q$Choisissez un moyen de paiement.$q$],
    [$q$Tu as déjà des commandes en attente de paiement : règle-les ou annule-les d’abord.$q$, $q$Vous avez déjà des commandes en attente de paiement : réglez-les ou annulez-les d’abord.$q$],
    [$q$Trop de nouvelles conversations : réessaie dans un moment.$q$, $q$Trop de nouvelles conversations : réessayez dans un moment.$q$],
    [$q$Tu envoies trop de messages : patiente une minute.$q$, $q$Vous envoyez trop de messages : patientez une minute.$q$],
    [$q$Tu pourras laisser un avis une fois la commande terminée.$q$, $q$Vous pourrez laisser un avis une fois la commande terminée.$q$],
    [$q$Choisis une note de 1 à 5 étoiles.$q$, $q$Choisissez une note de 1 à 5 étoiles.$q$],
    [$q$Tu as déjà noté cette commande.$q$, $q$Vous avez déjà noté cette commande.$q$],
    [$q$Choisis le motif du litige.$q$, $q$Choisissez le motif du litige.$q$],
    [$q$Photos invalides : envoie-les dans le dossier de la commande.$q$, $q$Photos invalides : envoyez-les dans le dossier de la commande.$q$],

    -- Notifications de commande (private.orders_after_status_change)
    [$q$'Tes ' || v_total$q$, $q$'Vos ' || v_total$q$],
    [$q$ a été payé. Tu recevras $q$, $q$ a été payé. Vous recevrez $q$],
    [$q$ (frais ReFripe déduits). Prépare la remise.$q$, $q$ (frais ReFripe déduits). Préparez la remise.$q$],
    [$q$ est en route. À la réception, appuie sur « J’ai reçu l’article ».$q$, $q$ est en route. À la réception, appuyez sur « J’ai reçu l’article ».$q$],
    [$q$Le vendeur indique t’avoir remis $q$, $q$Le vendeur indique vous avoir remis $q$],
    [$q$. Confirme la réception, ou signale un problème sous $q$, $q$. Confirmez la réception, ou signalez un problème sous $q$],
    [$q$ est à toi. Tu peux laisser un avis.$q$, $q$ est à vous. Vous pouvez laisser un avis.$q$],
    [$q$ vont être versés sur ton numéro Mobile Money. Tu seras prévenu à l’envoi.$q$, $q$ vont être versés sur votre numéro Mobile Money. Vous serez prévenu à l’envoi.$q$],
    [$q$'Ton retour de '$q$, $q$'Votre retour de '$q$],
    [$q$ vont être remboursés sur ton numéro Mobile Money. Tu seras prévenu à l’envoi.$q$, $q$ vont être remboursés sur votre numéro Mobile Money. Vous serez prévenu à l’envoi.$q$],

    -- Parrainage
    [$q$Tu ne peux pas utiliser ton propre code.$q$, $q$Vous ne pouvez pas utiliser votre propre code.$q$],
    [$q$Tu as déjà un parrain.$q$, $q$Vous avez déjà un parrain.$q$],
    [$q$Le code de parrainage s’ajoute avant ton premier achat.$q$, $q$Le code de parrainage s’ajoute avant votre premier achat.$q$],
    [$q$Ajoute ton numéro de paiement pour utiliser un code.$q$, $q$Ajoutez votre numéro de paiement pour utiliser un code.$q$],
    [$q$ a utilisé ton code. Tu seras récompensé quand son premier achat sera reçu.$q$, $q$ a utilisé votre code. Vous serez récompensé quand son premier achat sera reçu.$q$],
    [$q$'Ton filleul'$q$, $q$'Votre filleul'$q$],
    [$q$ a fait son premier achat. Tu as déjà $q$, $q$ a fait son premier achat. Vous avez déjà $q$],
    [$q$ a reçu son premier achat. Tes $q$, $q$ a reçu son premier achat. Vos $q$],
    [$q$ a reçu son premier achat. Ton prochain achat est sans frais de protection$q$, $q$ a reçu son premier achat. Votre prochain achat est sans frais de protection$q$],

    -- Sanctions (notifications envoyées au membre et contestation)
    [$q$invalid_text: explique en quelques mots pourquoi tu contestes.$q$, $q$invalid_text: expliquez en quelques mots pourquoi vous contestez.$q$],
    [$q$'Ton compte est suspendu '$q$, $q$'Votre compte est suspendu '$q$],
    [$q$. Tu peux contester depuis Réglages, Avertissements et sanctions.$q$, $q$. Vous pouvez contester depuis Réglages, Avertissements et sanctions.$q$],
    [$q$'Ton compte a été fermé : '$q$, $q$'Votre compte a été fermé : '$q$],
    [$q$. En cas de récidive, ton compte peut être suspendu.$q$, $q$. En cas de récidive, votre compte peut être suspendu.$q$],
    [$q$'Ton compte est rouvert.'$q$, $q$'Votre compte est rouvert.'$q$],
    [$q$'Ta suspension est levée.'$q$, $q$'Votre suspension est levée.'$q$],

    -- Versements et remboursements (public.admin_settlement_done)
    [$q$'Ta vente est payée : '$q$, $q$'Votre vente est payée : '$q$],
    [$q$'Tu es remboursé : '$q$, $q$'Vous êtes remboursé : '$q$],
    [$q$ FCFA envoyés sur ton numéro de paiement.$q$, $q$ FCFA envoyés sur votre numéro de paiement.$q$]
  ];
  i int;
  left_over text;
  pat constant text := '(?:^|[^A-Za-zÀ-ÿ])(?:(?:[Tt]u|[Tt]on|[Tt]a|[Tt]es|[Tt]oi)(?:$|[^A-Za-zÀ-ÿ’])|t’)';
begin
  for r in
    select p.oid, p.oid::regprocedure::text as name
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and p.prokind = 'f'
       and not exists (select 1 from pg_depend dep where dep.objid = p.oid and dep.deptype = 'e')
  loop
    d0 := pg_get_functiondef(r.oid);
    d := d0;
    for i in 1 .. array_length(pairs, 1) loop
      d := replace(d, pairs[i][1], pairs[i][2]);
    end loop;
    if d <> d0 then
      execute d;
    end if;
  end loop;

  -- Contrôle : plus aucun des anciens textes dans les fonctions.
  for i in 1 .. array_length(pairs, 1) loop
    select string_agg(p.oid::regprocedure::text, ', ') into left_over
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and p.prokind = 'f'
       and position(pairs[i][1] in p.prosrc) > 0;
    if left_over is not null then
      raise exception 'vouvoiement : « % » non remplacé dans %', pairs[i][1], left_over;
    end if;
  end loop;

  -- Contrôle large : aucun « tu / ton / ta / tes / toi / t’ » dans le texte des fonctions (hors commentaires),
  -- sauf les messages réservés à l'équipe. Lettres accentuées exclues à la main (« êtes » n'est pas « tes »).
  select string_agg(p.oid::regprocedure::text || ' : '
           || substring(regexp_replace(p.prosrc, '--[^\n]*', '', 'g') from '[^\n]*' || pat || '[^\n]*'), ' | ')
    into left_over
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prokind = 'f'
     and not exists (select 1 from pg_depend dep where dep.objid = p.oid and dep.deptype = 'e')
     and p.proname not in ('require_staff', 'admin_decide_appeal', 'admin_review_listing', 'admin_resolve_dispute')
     and regexp_replace(p.prosrc, '--[^\n]*', '', 'g') ~ pat;
  if left_over is not null then
    raise exception 'vouvoiement : tutoiement restant : %', left_over;
  end if;
end
$mig$;

-- Notifications déjà envoyées : même passage, sur le texte enregistré (y compris d'anciennes formulations).
do $notif$
declare
  pairs text[][] := array[
    ['Nouvel article dans ta taille', 'Nouvel article dans votre taille'],
    [' te propose ', ' vous propose '],
    [' ». Article réservé pour toi ', ' ». Article réservé pour vous '],
    [' a refusé ton offre pour « ', ' a refusé votre offre pour « '],
    [' ». Tu peux acheter maintenant.', ' ». Vous pouvez acheter maintenant.'],
    [' a été payé. Tu recevras ', ' a été payé. Vous recevrez '],
    [' (frais ReFripe déduits). Prépare la remise.', ' (frais ReFripe déduits). Préparez la remise.'],
    [' est en route. À la réception, appuie sur « J’ai reçu l’article ».', ' est en route. À la réception, appuyez sur « J’ai reçu l’article ».'],
    [' est en route. Montre ton code de remise à la réception.', ' est en route. Montrez votre code de remise à la réception.'],
    ['Le vendeur indique t’avoir remis ', 'Le vendeur indique vous avoir remis '],
    [' t’a été remis. ', ' vous a été remis. '],
    ['. Confirme la réception, ou signale un problème sous ', '. Confirmez la réception, ou signalez un problème sous '],
    [' est à toi. Tu peux laisser un avis.', ' est à vous. Vous pouvez laisser un avis.'],
    [' est à toi. Tu peux noter la vendeuse.', ' est à vous. Vous pouvez laisser un avis.'],
    [' est à toi.', ' est à vous.'],
    [' vont être versés sur ton numéro Mobile Money. Tu seras prévenu à l’envoi.', ' vont être versés sur votre numéro Mobile Money. Vous serez prévenu à l’envoi.'],
    [' vont être remboursés sur ton numéro Mobile Money. Tu seras prévenu à l’envoi.', ' vont être remboursés sur votre numéro Mobile Money. Vous serez prévenu à l’envoi.'],
    [' sont libérés sur ton compte.', ' vont être versés sur votre numéro Mobile Money.'],
    [' recrédités sur ton numéro Mobile Money.', ' remboursés sur votre numéro Mobile Money.'],
    [' a utilisé ton code. Tu seras récompensé quand son premier achat sera reçu.', ' a utilisé votre code. Vous serez récompensé quand son premier achat sera reçu.'],
    [' a fait son premier achat. Tu as déjà ', ' a fait son premier achat. Vous avez déjà '],
    [' a reçu son premier achat. Tes ', ' a reçu son premier achat. Vos '],
    [' a reçu son premier achat. Ton prochain achat', ' a reçu son premier achat. Votre prochain achat'],
    ['. Tu peux contester depuis Réglages, Avertissements et sanctions.', '. Vous pouvez contester depuis Réglages, Avertissements et sanctions.'],
    ['. En cas de récidive, ton compte peut être suspendu.', '. En cas de récidive, votre compte peut être suspendu.'],
    [' FCFA envoyés sur ton numéro de paiement.', ' FCFA envoyés sur votre numéro de paiement.'],
    ['Continue à découvrir aujourd’hui pour garder ta série', 'Continuez à découvrir aujourd’hui pour garder votre série']
  ];
  -- Débuts de texte (remplacés seulement en tête).
  starts text[][] := array[
    ['Tes ', 'Vos '],
    ['Ton retour de ', 'Votre retour de '],
    ['Ton filleul ', 'Votre filleul '],
    ['Ton compte est suspendu ', 'Votre compte est suspendu '],
    ['Ton compte a été fermé : ', 'Votre compte a été fermé : '],
    ['Ton compte est rouvert.', 'Votre compte est rouvert.'],
    ['Ta suspension est levée.', 'Votre suspension est levée.'],
    ['Ta vente est payée : ', 'Votre vente est payée : '],
    ['Tu es remboursé : ', 'Vous êtes remboursé : ']
  ];
  i int;
begin
  for i in 1 .. array_length(pairs, 1) loop
    update public.notifications
       set title = replace(title, pairs[i][1], pairs[i][2]),
           body = replace(body, pairs[i][1], pairs[i][2])
     where position(pairs[i][1] in title) > 0 or position(pairs[i][1] in body) > 0;
  end loop;
  for i in 1 .. array_length(starts, 1) loop
    update public.notifications
       set body = starts[i][2] || substr(body, length(starts[i][1]) + 1)
     where left(body, length(starts[i][1])) = starts[i][1];
  end loop;
end
$notif$;
