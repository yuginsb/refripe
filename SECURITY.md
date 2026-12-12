# Sécurité de ReFripe

## Signaler une vulnérabilité

Merci de ne pas ouvrir d'issue publique. Écris à l'équipe ReFripe (adresse de contact sécurité à définir)
ou utilise « Report a vulnerability » (GitHub, onglet Security) ; réponse sous 72 h.

## Règles du dépôt

- Aucun secret dans git : clés Supabase, Wave, Orange Money, Apple et Google passent par les secrets
  GitHub ou `supabase secrets set`. Le dépôt est public : tout ce qui est commité est lisible par tous.
- Toute nouvelle table `public` : RLS activée, `revoke all ... from anon, authenticated`, puis droits
  colonne par colonne, et un test dans `supabase/tests/security_scenario.sql`.
- Toute RPC `security definer` : `set search_path = ''`, contrôle de `auth.uid()`, `revoke execute ... from anon`
  sauf besoin explicite.
- `PAYMENT_MODE` se règle dans la variable de dépôt `PAYMENT_MODE` (sandbox ou live), jamais en dur.

