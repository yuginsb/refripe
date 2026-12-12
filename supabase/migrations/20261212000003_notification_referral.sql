-- Parrainage : type de notification dédié (migration séparée : une valeur d'enum
-- ajoutée ne peut pas servir dans la transaction qui la crée).
alter type public.notification_kind add value if not exists 'referral';
