# Back-office et modération

Migration : `supabase/migrations/20261212000006_admin_moderation.sql` (et `..._000005` pour la notification `moderation`).
Tests : `supabase/tests/admin_scenario.sql` (lancé par `run_local.sh`), `app/src/features/admin/__tests__/admin.test.ts`.
Écrans : `app/src/app/admin/*` (lien « Espace équipe » dans Réglages, visible seulement par l'équipe).

## Rôles

| Rôle | Peut faire |
| --- | --- |
| `moderateur` | file de vérification, signalements, avertissements, suspensions jusqu'à 30 jours, journal |
| `support` | litiges (rembourser l'acheteuse ou payer la vendeuse), fiches membres avec téléphone, journal |
| `admin` | tout, plus fermeture de compte, contestations, réglages |

Les rôles se donnent uniquement en SQL (SQL Editor de Supabase, rôle `postgres`). Aucune RPC ne permet de se
donner un rôle depuis l'app :

```sql
insert into public.staff (user_id, role)
select id, 'admin' from public.profiles where username = 'MonPseudo';
-- retirer : delete from public.staff where user_id = '<uuid>';
```

Chaque RPC `admin_*` vérifie le rôle côté serveur (`private.require_staff`). L'écran ne fait que cacher ce
qu'un rôle ne peut pas faire. Avec `mod_staff_require_aal2 = true`, les actions de l'équipe exigent en plus une
session Supabase à double authentification (`aal2`, MFA TOTP).

## Modération

Publication immédiate, contrôle après coup, avec trois filtres qui mettent une annonce « en vérification »
(`status = 'removed'`, `moderation_state = 'pending'`, donc invisible partout dans le catalogue) :

1. les `mod_review_first_listings` premières annonces d'un membre (3 par défaut, 0 pour désactiver) ;
2. un mot de `mod_banned_words` dans le titre, la description ou la marque (sans accents, mot entier) ;
3. `mod_report_hide_threshold` signalements ouverts de membres différents sur une annonce active (3 par défaut).

La vendeuse voit l'annonce « En vérification » dans Mon dressing, puis reçoit une notification à la décision.
Publier classe les signalements ouverts ; retirer exige un motif, envoyé à la vendeuse.

## Sanctions

Avertissement, suspension (durée en jours), fermeture de compte (admin). Une suspension ou une fermeture bloque
la création d'annonces, de conversations, de messages, d'offres et de commandes (trigger `restricted_guard`).
Une fermeture masque les annonces actives (`moderation_state = 'owner_banned'`) ; la réouverture les remet en ligne.
Le membre voit ses sanctions dans Réglages et peut contester chacune une fois, sous `mod_appeal_days` jours.
Un admin tranche ; s'il a lui-même décidé la sanction, un autre admin doit relire (quand il y en a un autre).
Personne ne peut sanctionner un membre de l'équipe.

## Journal

Chaque action (décision sur une annonce, signalement, sanction, contestation, litige, réglage avec ancienne
et nouvelle valeur) est inscrite dans `public.moderation_log`, lisible par toute l'équipe, jamais modifiable
depuis l'app.

## Réglages (`app_settings`, clés `mod_*` non lisibles par le public)

| Clé | Défaut |
| --- | --- |
| `mod_review_first_listings` | 3 |
| `mod_report_hide_threshold` | 3 |
| `mod_banned_words` | liste courte à compléter |
| `mod_max_suspension_days_moderator` | 30 |
| `mod_appeal_days` | 14 |
| `mod_staff_require_aal2` | false |

## Pas encore fait

- Analyse automatique des photos (nudité, violence) : à brancher en Edge Function sur l'upload.
- Avertissement dans le chat quand un numéro de téléphone est partagé.
- Remboursement réel chez l'agrégateur : le litige passe la commande en `REFUNDED`, le virement reste manuel.
