// Pré-lancement (déc. 2026) : recrutement des premiers vendeurs, sur le SITE seulement.
// Ce que l'interrupteur commande : page vendeurs à la place des panneaux « Vendre », inscription courte,
// accueil tourné vers la vente tant que le catalogue est vide, parrainage caché quand il est fermé.
// Pour l'étendre aux apps iOS et Android : mettre `true`. Pour revenir en arrière : `false`.
// Les tarifs, eux, ne sont pas ici : ils viennent du serveur (Espace équipe > Réglages).
import { Platform } from 'react-native';

export const PRELAUNCH = Platform.OS === 'web';
