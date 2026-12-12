-- ReFripe : type de notification « moderation » (annonce retirée, avertissement, suspension…).
-- Seul dans sa migration : une valeur d'enum ajoutée ne peut pas servir dans la même transaction.
alter type public.notification_kind add value if not exists 'moderation';
