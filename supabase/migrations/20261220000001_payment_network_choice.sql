-- Choix du réseau dans ReFripe (Wave, Orange Money…) seulement quand Jèko encaisse : la page SasPay
-- redemande toujours le réseau. Réglage payment_network_choice (0 = pas de choix, la commande indique
-- « Mobile Money » ; 1 = choix affiché, transmis à Jèko). Modifiable dans Admin > Réglages.
alter type public.payment_method add value if not exists 'mobile_money';

insert into public.app_settings (key, value, description) values
  ('payment_network_choice', '0', 'Choix du réseau (Wave, Orange Money, MTN…) avant de payer : 1 quand Jèko encaisse (il en a besoin), 0 avec SasPay (sa page le demande déjà)')
on conflict (key) do nothing;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.app_config()'::regprocedure);
  d := replace(d, $q$'buyer_fee_min',     private.setting_num('buyer_fee_min')::int,$q$,
    $q$'buyer_fee_min',     private.setting_num('buyer_fee_min')::int,
    'payment_network_choice', coalesce(private.setting_num('payment_network_choice'), 0) <> 0,$q$);
  if position('payment_network_choice' in d) = 0 then
    raise exception 'app_config : motif introuvable';
  end if;
  execute d;
end $$;
