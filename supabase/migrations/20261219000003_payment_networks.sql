-- Moyens de paiement : l'acheteur choisit son réseau avant de payer (Jèko l'exige pour ouvrir la
-- demande de paiement), et la commande garde ce réseau (« Payé avec MTN MoMo »).
alter type public.payment_method add value if not exists 'mtn';
alter type public.payment_method add value if not exists 'moov';
alter type public.payment_method add value if not exists 'djamo';
