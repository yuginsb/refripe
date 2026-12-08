-- ReFripe v4.4
-- 1. profiles.sex ('f' | 'm', facultatif) : l'app écrit « vendeuse » ou « vendeur », « acheteuse » ou « acheteur ».
-- 2. Messages du serveur (erreurs, notifications) réécrits sans genre : ils parlent à tout le monde.

alter table public.profiles add column if not exists sex text check (sex in ('f', 'm'));
comment on column public.profiles.sex is 'f = femme, m = homme, null = non renseigné. Sert seulement aux accords dans les textes.';
grant select (sex) on public.profiles to anon, authenticated;
grant update (sex) on public.profiles to authenticated;

do $mig$
declare
  r record;
  def text;
  pairs text[][] := array[
    ['les fonds seront libérés à la vendeuse', 'le paiement sera versé'],
    ['L’acheteuse souhaite retourner ', 'Une demande de retour a été faite pour '],
    ['La vendeuse a décliné ton offre.', 'Ton offre a été déclinée.'],
    ['Attends la réponse de la vendeuse avant de refaire une offre.', 'Attends la réponse à ton offre avant d’en refaire une.'],
    ['Seule la vendeuse peut répondre à cette offre.', 'Seul le vendeur ou la vendeuse de l’article peut répondre.'],
    ['Attends la prochaine offre de l’acheteuse.', 'Attends la prochaine offre.'],
    ['L’acheteuse a utilisé ses 3 offres : accepte ou refuse.', 'Les 3 offres ont été utilisées : accepte ou refuse.'],
    ['L’acheteuse a payé il y a ', 'La commande a été payée il y a '],
    ['les acheteuses achètent bien plus souvent', 'les ventes se concluent bien plus souvent'],
    ['le code de remise de l’acheteuse', 'le code de remise de la commande'],
    ['pour une autre acheteuse', 'pour une autre personne'],
    ['Tu peux noter la vendeuse.', 'Tu peux laisser un avis.'],
    ['Seule l’acheteuse peut ouvrir un litige.', 'Seule la personne qui a acheté peut ouvrir un litige.'],
    ['Seule l’acheteuse peut noter la vendeuse.', 'Seule la personne qui a acheté peut laisser un avis.'],
    ['Tu pourras noter la vendeuse une fois la commande terminée.', 'Tu pourras laisser un avis une fois la commande terminée.'],
    ['Le code se donne à la vendeuse, au point relais ou au coursier.', 'Le code se donne au moment de la remise : en main propre, au point relais ou au coursier.'],
    ['annonce et la vendeuse', 'annonce et la personne qui vend']
  ];
  i int;
begin
  for r in
    select p.oid
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and p.prokind = 'f'
       and p.prosrc ~ '(vendeuse|acheteuse)'
  loop
    def := pg_get_functiondef(r.oid);
    for i in 1 .. array_length(pairs, 1) loop
      def := replace(def, pairs[i][1], pairs[i][2]);
    end loop;
    execute def;
  end loop;
end
$mig$;
