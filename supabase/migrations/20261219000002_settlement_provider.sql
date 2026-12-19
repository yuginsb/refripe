-- Versements : afficher chez quel prestataire (Jèko ou SasPay) l'acheteur a payé, pour envoyer
-- l'argent depuis le bon solde. Ajoute la clé « provider » à chaque ligne de admin_settlements.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.admin_settlements(boolean)'::regprocedure);
  d := replace(d,
    $q$'created_at', st.created_at, 'done_at', st.done_at, 'reference', st.reference$q$,
    $q$'created_at', st.created_at, 'done_at', st.done_at, 'reference', st.reference,
               'provider', coalesce((select pm.provider from public.payments pm
                                      where pm.order_id = st.order_id and pm.state = 'succeeded'
                                      order by pm.updated_at desc limit 1), '')$q$);
  if position($q$'provider'$q$ in d) = 0 then
    raise exception 'admin_settlements : motif introuvable';
  end if;
  execute d;
end $$;
