-- Remboursement : « recrédités sur ton numéro Mobile Money » (le paiement passe par SasPay :
-- Wave, Orange Money, MTN ou Moov), au lieu de « sur ton compte Wave ».
do $$
declare d text;
begin
  d := pg_get_functiondef('private.orders_after_status_change()'::regprocedure);
  d := replace(d,
    $q$' recrédités sur ton compte ' || case new.payment when 'wave' then 'Wave' else 'Orange Money' end || '.'$q$,
    $q$' recrédités sur ton numéro Mobile Money.'$q$);
  if position('recrédités sur ton compte' in d) > 0 then
    raise exception 'orders_after_status_change: texte de remboursement non remplacé';
  end if;
  execute d;
end $$;
