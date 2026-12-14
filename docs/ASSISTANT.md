# Assistant ReFripe

Bulle « Une question ? » sur le site (panneau sur grand écran), écran `/assistant` sur téléphone
(Profil > Aide, pied de page « Poser une question », pages Aide / Comment ça marche / À propos).

## Comment il répond

1. **Base locale** (`app/src/features/assistant/knowledge.ts`) : ~30 questions fréquentes avec leurs
   mots-clés. Réponse immédiate, sans réseau, pour tout le monde (visiteurs compris). Les frais
   (commission, frais de protection, délai de 72 h) viennent des réglages du serveur (`app_config`).
2. **Questions hors base**, membres connectés seulement : Edge Function `assistant` (OpenAI, secret
   `OPENAI_API_KEY`, modèle `ASSISTANT_MODEL`, par défaut `gpt-4o-mini`). Le modèle ne répond qu'à partir
   de la base + du centre d'aide, renvoie vers WhatsApp quand il ne sait pas ou quand la question porte sur
   une commande précise.
3. Sinon : questions proches + bouton « Écrire à l'équipe » (WhatsApp).

## Réglages (`app_settings`)

| Clé | Rôle | Défaut |
|---|---|---|
| `assistant_ai_enabled` | Réponses générées pour les questions hors base (0 = base locale seulement) | 1 |
| `assistant_daily_limit` | Questions générées par membre et par jour | 20 |

## Modifier les réponses

Éditer `knowledge.ts` (réponse + mots-clés), puis `npm run assistant:sync` dans `app/` pour mettre à jour la
copie du serveur (`supabase/functions/_shared/assistant_knowledge.ts`). Un test échoue si la copie n'est
pas à jour ; `src/features/assistant/__tests__/engine.test.ts` vérifie qu'une vingtaine de formulations
trouvent la bonne réponse.
