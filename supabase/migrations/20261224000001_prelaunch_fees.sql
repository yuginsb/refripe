-- Pré-lancement (décision du 24 décembre 2026) : aucune commission pour les vendeurs, parrainage fermé.
--
-- Les frais de protection de l'acheteur (3 %, 150 FCFA minimum) ne changent pas : ils servent à couvrir
-- les frais du prestataire de paiement (SasPay). Les commandes déjà créées gardent leur taux.
--
-- Cette migration ne passe qu'une fois : ensuite, tout se règle dans Espace équipe > Réglages
-- (commission, frais, ouverture et modalités du parrainage), sans nouveau déploiement.

update public.app_settings
   set value = '0',
       description = 'Commission ReFripe prélevée sur le prix de l’article (0.05 = 5 %, 0 = aucune), figée sur chaque commande à sa création',
       updated_at = now()
 where key = 'commission_rate';

update public.app_settings set value = '0', updated_at = now() where key = 'referral_enabled';
