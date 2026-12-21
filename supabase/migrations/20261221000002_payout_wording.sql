-- « Fonds libérés » partait dès la fin de la commande, avant que l'équipe envoie l'argent (versement
-- manuel depuis /admin/versements, qui envoie ensuite « Paiement envoyé »). Idem pour le remboursement.
-- Les textes disent maintenant que l'argent arrive, sans dire qu'il est déjà parti.
do $$
declare d text;
begin
  d := pg_get_functiondef('private.orders_after_status_change()'::regprocedure);
  d := replace(d, $q$v_seller_title := 'Fonds libérés';$q$, $q$v_seller_title := 'Vente terminée';$q$);
  d := replace(d, $q$' sont libérés sur ton compte.'$q$, $q$' vont être versés sur ton numéro Mobile Money. Tu seras prévenu à l’envoi.'$q$);
  d := replace(d, $q$v_buyer_title := 'Remboursement effectué';$q$, $q$v_buyer_title := 'Remboursement validé';$q$);
  d := replace(d, $q$' recrédités sur ton numéro Mobile Money.'$q$, $q$' vont être remboursés sur ton numéro Mobile Money. Tu seras prévenu à l’envoi.'$q$);
  if position('Fonds libérés' in d) > 0 or position('Remboursement effectué' in d) > 0 then
    raise exception 'orders_after_status_change: textes non remplacés';
  end if;
  execute d;
end $$;

-- Notifications déjà envoyées : même texte.
update public.notifications
   set title = 'Vente terminée',
       body = replace(body, ' sont libérés sur ton compte.', ' vont être versés sur ton numéro Mobile Money. Tu seras prévenu à l’envoi.')
 where title = 'Fonds libérés';
