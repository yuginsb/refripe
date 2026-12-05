# App Expo (app/) — règles communes aux agents

L'app ReFripe est réécrite en Expo (SDK 58, Expo Router, TypeScript) pour iOS, Android et web, dans `app/`.
Le backend Supabase est conservé (`supabase/`), étendu par `docs/API-v4.md`. L'ancienne app Swift (`ReFripe/`)
est gelée : elle sert de **référence** (écrans, règles, appels Supabase exacts dans
`ReFripe/Data/Supabase/SupabaseRepository.swift` et `SupabaseDTOs.swift`, données de démo dans `ReFripe/Data/Demo/`).

## À lire avant d'écrire
- `app/AGENTS.md` (règles Expo : SDK 58, ne pas se fier à la mémoire ; docs : https://docs.expo.dev/versions/v58.0.0/ —
  depuis cette session, trouver une page avec WebSearch puis la lire avec WebFetch).
- `docs/API-v4.md` (contrat backend), `app/src/api/types.ts`, `app/src/api/repository.ts`,
  `app/src/api/demo/store.ts`, `app/src/api/supabase/shared.ts`, `app/src/ui/*`, `app/src/theme/*`,
  `app/src/lib/*` (catalog, money, dates, confirm, useLoad), `app/src/auth/*`, `app/src/app/_layout.tsx`, `app/src/app/(tabs)/_layout.tsx`.

## Fichiers partagés : ne pas modifier
`src/api/types.ts`, `src/api/repository.ts`, `src/api/index.ts`, `src/api/demo/{index,store,account}.ts`,
`src/api/supabase/{index,shared,account}.ts`, `src/ui/*`, `src/theme/*`, `src/lib/*`, `src/auth/*`, les deux `_layout.tsx`,
`app.json`, `package.json`. Besoin d'un ajout ? Mets-le dans ton dossier `src/features/<domaine>/` ; si un changement de
contrat est vraiment indispensable, ne le fais pas : décris-le précisément dans ton rapport final.
Nouvelle dépendance : interdite sauf nécessité absolue (alors `EXPO_OFFLINE=1 npx expo install <pkg>`, et le signaler).

## Règles de code
- Écrans dans `src/app/` (fichiers déjà créés comme espaces réservés : remplace-les), composants et logique dans
  `src/features/<domaine>/`. Navigation : `useRouter()` (jamais le `router` du module), hrefs complets
  (`router.push({ pathname: '/annonce/[id]', params: { id } })`), titres via `<Stack.Screen options={{ title }} />` dans l'écran.
- Données : uniquement via `repo` (`import { repo } from '@/api'`). Chaque méthode de ton domaine est implémentée DEUX fois :
  `src/api/demo/<domaine>.ts` (mémoire, même comportement que le serveur, données de démo dans `seed<Domaine>(db)`)
  et `src/api/supabase/<domaine>.ts` (contrat `docs/API-v4.md`, tables/colonnes réelles des migrations).
  Retourne un objet littéral avec toutes les méthodes (pas de Proxy : les dépôts sont fusionnés par `...spread`).
- Interface : composants `src/ui` (Text, Button, Chip, Field, Row/Group, Screen, Photo, Avatar, Icon, EmptyState,
  ErrorState, Loading, useToast, Wordmark). Couleurs seulement via `useTheme().c` (clair + bleu nuit), jamais de hex
  dans un écran (sauf couleurs d'article dans la vente). Icônes Ionicons via `<Icon>`. Texte via `<Text variant>`.
- Sélection = bleu (Chip), action = orange (Button primary). Cibles tactiles ≥ 44 px. `accessibilityLabel` sur les boutons-icônes.
- Textes : français, quelques mots, ton humain (« Confirmation », pas « Tout est OK, je confirme »). Pas de phrase
  d'explication sous les champs sauf nécessité.
- Web : tout doit marcher dans le navigateur (pas d'`Alert` seul → `src/lib/confirm.ts` ; pas d'API native sans repli web).
  Largeur max déjà gérée par `Screen`. Montants via `fcfa()`, dates via `src/lib/dates.ts`.
- Tests unitaires du dépôt démo de ton domaine : `src/features/<domaine>/__tests__/*.test.ts` (jest-expo),
  avec `createDemoRepo(() => fixedDate)` de `src/api/demo` ; positionne `db.me` pour te connecter.
- Ne commit pas, ne push pas.

## Vérifier avant de rendre
1. `cd app && npx tsc --noEmit` : 0 erreur.
2. `npx jest src/features/<domaine>` : vert.
3. Export web de démo dans TON dossier : `EXPO_OFFLINE=1 EXPO_PUBLIC_DEMO=1 CI=1 npx expo export --platform web --output-dir /tmp/dist-<domaine>`,
   servir avec `node /home/claude/tools/serve.js /tmp/dist-<domaine> <port à toi>` (en arrière-plan), puis captures
   Playwright (exemple : `/home/claude/tools/shots.js`, connexion démo : e-mail quelconque + code 123456 ; lancer avec
   `NODE_PATH=$(npm root -g) node …`). Regarde tes écrans en clair ET en sombre (`colorScheme: 'dark'`), à 390 px,
   corrige ce qui est moche ou cassé, et vérifie qu'il n'y a aucune erreur console.

## Propriétaires
- **ACHAT** : catalogue — `src/api/{demo,supabase}/catalog.ts`, `src/features/catalog/`, écrans `(tabs)/index`, `(tabs)/favoris`,
  `filtres`, `annonce/[id]`, `membre/[id]`.
- **TRANSACTIONS** : offres, commandes, messages — `src/api/{demo,supabase}/{offers,orders,messages}.ts`,
  `src/features/{transactions,messages}/`, écrans `(tabs)/messages`, `notifications`, `conversation/[id]`, `offre/[listingId]`,
  `paiement/[listingId]`, `commande/[id]`, `litige/[orderId]`, `avis/[orderId]`, `achats`, `ventes`.
- **COMPTE** : vente et profil — `src/api/{demo,supabase}/selling.ts`, `src/features/{selling,profile}/`, écrans
  `(tabs)/vendre`, `(tabs)/profil`, `stats`, `reglages`, `modifier-profil`, `bloques`, `mes-annonces`.
