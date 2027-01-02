// Assistant ReFripe : les réponses aux questions de base.
// Pas d'import ici : scripts/sync-assistant-knowledge.mjs lit ce fichier avec Node pour écrire la copie
// donnée à l'Edge Function `assistant` (supabase/functions/_shared/assistant_knowledge.ts).
// Après une modification : `npm run assistant:sync` (un test vérifie que la copie est à jour).
//
// {commission}, {fee}, {feeMin}, {escrow} : remplacés par les réglages du serveur (app_config).

export interface Answer {
  id: string;
  /** La question telle qu'on l'affiche (suggestions). */
  q: string;
  /** La réponse (markdown léger : **gras**, [lien](/page)). */
  a: string;
  /** Mots et expressions qui désignent cette question (sans accents, en minuscules). */
  keys: string[];
  /** Un bouton vers l'écran utile. */
  link?: { label: string; href: string };
}

export interface FeeValues { commission: string; fee: string; feeMin: string; escrow: string }

export const DEFAULT_FEES: FeeValues = { commission: '5 %', fee: '3 %', feeMin: '150 FCFA', escrow: '72 h' };

export const ANSWERS: Answer[] = [
  // Acheter
  {
    id: 'compte', q: 'Faut-il un compte ?',
    a: "Non pour regarder les annonces. Oui pour acheter, faire une offre, écrire à un vendeur ou garder des favoris. L'inscription se fait avec votre numéro ou votre e-mail.",
    keys: ['compte', 'inscription', 'inscrire', 'creer un compte', 'connexion', 'connecter', 'se connecter', 'mot de passe', 'code de connexion'],
  },
  {
    id: 'acheter', q: 'Comment acheter un article ?',
    a: "Ouvrez l'article, appuyez sur **Acheter**, choisissez main propre ou livraison, puis payez par Mobile Money. L'article vous est réservé pendant le paiement. Ensuite tout se passe dans votre commande (Profil > Mes achats).",
    keys: ['acheter', 'achat', 'commander', 'commande', 'comment acheter', 'passer commande'],
  },
  {
    id: 'taille', q: 'Comment trouver ma taille ?',
    a: "Enregistrez vos tailles dans votre profil, puis utilisez le filtre « Ma taille » dans le catalogue. Chaque annonce indique la taille, l'état et les défauts éventuels. En cas de doute, demandez les mesures au vendeur par message.",
    keys: ['taille', 'mesure', 'mesures', 'pointure', 'ma taille', 'filtre'],
  },
  {
    id: 'negocier', q: 'Puis-je négocier le prix ?',
    a: "Oui si le vendeur accepte les offres : bouton **Faire une offre** sur l'article. S'il accepte, vous payez le prix convenu. Vous pouvez aussi lui écrire pour discuter.",
    keys: ['negocier', 'negociation', 'offre', 'faire une offre', 'reduction', 'moins cher', 'baisser le prix', 'remise', 'marchander'],
  },
  {
    id: 'payer', q: 'Comment payer ?',
    a: "Par Mobile Money (Wave, Orange Money, MTN, Moov), depuis la page de paiement de l'article. Vous validez sur une page de paiement sécurisée : ReFripe ne voit jamais vos codes. Le total comprend l'article, la livraison éventuelle et les frais de protection.",
    keys: ['payer', 'paie', 'regler', 'paiement', 'wave', 'moyen de paiement', 'orange money', 'mtn', 'moov', 'carte', 'mobile money', 'especes'],
  },
  {
    id: 'paiement-echec', q: 'Mon paiement a échoué, que faire ?',
    a: "Aucun argent n'est pris tant que le paiement n'est pas validé sur la page de paiement. Réessayez depuis l'article ou depuis votre commande (« Reprendre le paiement »). Si vous ne payez pas, la réservation est annulée toute seule et l'article redevient disponible.",
    keys: ['paiement echoue', 'echec', 'echoue', 'erreur paiement', 'pas pu demarrer', 'bloque', 'ne marche pas', 'debite', 'reprendre le paiement'],
  },
  {
    id: 'argent-vendeur', q: "Quand l'argent part-il au vendeur ?",
    a: "Seulement quand l'acheteur appuie sur « J'ai reçu l'article » dans sa commande. Sans réponse de sa part, la vente se termine seule {escrow} après la remise de l'article.",
    keys: ['argent bloque', 'sequestre', 'quand le vendeur est paye', 'argent part', 'liberer', 'protection acheteur', 'garantie'],
  },
  {
    id: 'reception', q: "J'ai reçu l'article, que faire ?",
    a: "Vérifiez-le, puis ouvrez votre commande et appuyez sur **J'ai reçu l'article**. Le vendeur est alors payé. Si quelque chose ne va pas, n'appuyez pas : utilisez « Un problème ? » dans la commande.",
    keys: ['reception', 'j ai recu', 'confirmer', 'confirmation', 'confirmer la reception', 'code de reception'],
  },
  {
    id: 'annuler', q: 'Comment annuler une commande ?',
    a: "Tant que le paiement n'est pas fait, ouvrez la commande et appuyez sur **Annuler la commande** : l'article est remis en vente. Une fois payé, écrivez au vendeur ; si vous ne trouvez pas d'accord, ouvrez un litige depuis la commande.",
    keys: ['annuler', 'annulation', 'annuler commande', 'changer d avis', 'retracter'],
  },
  {
    id: 'litige', q: "L'article ne correspond pas, que faire ?",
    a: "Ne confirmez pas la réception et ouvrez un litige depuis votre commande (« Un problème ? ») dans les {escrow}. Ajoutez des photos et expliquez le souci. L'argent reste bloqué pendant que l'équipe examine, et vous êtes remboursé si le litige vous donne raison.",
    keys: ['litige', 'probleme', 'abime', 'dechire', 'tache', 'pas conforme', 'ne correspond pas', 'arnaque', 'faux', 'mauvais etat', 'pas recu', 'jamais recu', 'retour', 'retourner'],
  },
  {
    id: 'rembourse', q: 'Comment être remboursé ?',
    a: "Si la commande est annulée ou si un litige vous donne raison, vous récupérez tout ce que vous avez payé, frais de protection compris, sur votre numéro Mobile Money.",
    keys: ['rembourse', 'remboursement', 'recuperer mon argent', 'rendre l argent'],
  },
  {
    id: 'frais-acheteur', q: 'Quels frais paie un acheteur ?',
    a: "Des frais de protection de {fee} du prix de l'article (au moins {feeMin}), ajoutés au total. Ils financent le paiement protégé et le remboursement en cas de problème. La livraison s'ajoute selon l'annonce.",
    keys: ['frais', 'frais de protection', 'frais acheteur', 'combien je paie', 'cout', 'tarif', 'prix total', 'pourquoi plus cher'],
  },
  // Vendre
  {
    id: 'vendre', q: 'Comment vendre un article ?',
    a: "Appuyez sur **Vendre** : des photos prises à la lumière du jour, le type d'article, la taille, l'état, les défauts éventuels et votre prix. L'équipe relit vos premières annonces avant de les afficher ; les suivantes sont en ligne tout de suite.",
    keys: ['vendre', 'publier', 'mettre en vente', 'annonce', 'deposer', 'poster', 'creer une annonce', 'vente'],
    link: { label: 'Vendre un article', href: '/(tabs)/vendre' },
  },
  {
    id: 'commission', q: 'Combien ça coûte de vendre ?',
    a: "Publier est gratuit. La commission de ReFripe sur le prix de vente est de {commission} en ce moment. Elle est toujours affichée avant la publication.",
    keys: ['commission', 'gratuit', 'combien ca coute', 'frais vendeur', 'pourcentage', 'cout de vente', 'payant'],
  },
  {
    id: 'paye-vendeur', q: 'Comment je reçois mon argent ?',
    a: "Sur votre numéro Mobile Money, une fois que l'acheteur a confirmé la réception, ou {escrow} après la remise sans réclamation. Vérifiez votre numéro de paiement dans votre profil.",
    keys: ['recevoir mon argent', 'etre paye', 'versement', 'virement', 'gains', 'toucher', 'numero de paiement', 'quand suis je paye'],
  },
  {
    id: 'modifier-annonce', q: 'Comment modifier ou retirer mon annonce ?',
    a: "Profil > **Mes annonces** : vous pouvez changer le prix ou retirer l'annonce. Pour changer les photos ou la description, retirez-la et publiez-la à nouveau.",
    keys: ['modifier', 'modifier annonce', 'changer le prix', 'retirer', 'supprimer annonce', 'mes annonces', 'enlever'],
    link: { label: 'Mes annonces', href: '/mes-annonces' },
  },
  {
    id: 'photos', q: 'Quelles photos mettre ?',
    a: "Au moins 1 photo nette (3 ou plus se vendent plus vite), à la lumière du jour, sur un fond simple : l'article entier, l'étiquette et les défauts s'il y en a. Les photos sont vérifiées automatiquement : nudité ou violence mettent l'annonce en vérification.",
    keys: ['photo', 'photos', 'image', 'images', 'combien de photos'],
  },
  {
    id: 'interdit', q: "Qu'est-ce que je peux vendre ?",
    a: "Des vêtements, chaussures, sacs, accessoires, pagnes, livres et jouets d'occasion qui vous appartiennent. Interdits : contrefaçons, articles volés, sous-vêtements et maillots de bain portés, articles sales ou dangereux, armes, médicaments, aliments ou cosmétiques entamés. Le détail est dans les [conditions d'utilisation](/cgu).",
    keys: ['vendre quoi', 'autorise', 'interdit', 'contrefacon', 'quels articles', 'categories', 'peut on vendre'],
  },
  {
    id: 'remise-article', q: "Comment remettre l'article à l'acheteur ?",
    a: "En main propre : fixez un rendez-vous par la messagerie, puis appuyez sur « Article remis » dans la commande. En livraison : confiez l'article au coursier et appuyez sur « Article confié au coursier ».",
    keys: ['remettre', 'remise', 'envoyer', 'expedier', 'expedition', 'article remis', 'confier', 'rendez vous'],
  },
  // Livraison
  {
    id: 'livraison', q: 'Comment se passe la livraison ?',
    a: "Deux possibilités, choisies par le vendeur : la **main propre** (lieu et heure à convenir avec le vendeur par la messagerie) ou la **livraison à domicile** par coursier. Pour la livraison, l'annonce indique si elle est offerte, à prix fixe ou à régler au coursier.",
    keys: ['livraison', 'livrer', 'livreur', 'coursier', 'main propre', 'domicile', 'yango', 'delai', 'quand vais je recevoir', 'frais de livraison', 'prix livraison'],
  },
  // Confiance
  {
    id: 'securite', q: 'Le paiement est-il sûr ?',
    a: "Oui : vous payez par Mobile Money sur une page de paiement sécurisée ; ReFripe garde le paiement et ne le verse au vendeur qu'après la réception. Restez sur ReFripe pour payer : un paiement en dehors n'est pas protégé.",
    keys: ['sur', 'securite', 'securise', 'confiance', 'fiable', 'arnaque', 'protege', 'risque'],
  },
  {
    id: 'hors-app', q: 'Un vendeur me demande de payer en dehors de ReFripe',
    a: "Refusez : un paiement en dehors de l'application n'est pas protégé et vous ne pourrez pas être remboursé. Signalez le membre depuis son profil ou l'annonce (menu « … »).",
    keys: ['payer en dehors', 'hors application', 'numero de telephone', 'whatsapp du vendeur', 'payer directement', 'transfert direct'],
  },
  {
    id: 'signaler', q: 'Comment signaler ou bloquer quelqu’un ?',
    a: "Chaque annonce et chaque membre peuvent être signalés depuis le menu « … ». Vous pouvez aussi bloquer un membre : il ne pourra plus vous écrire ni acheter vos articles.",
    keys: ['signaler', 'signalement', 'bloquer', 'harcelement', 'insulte', 'comportement', 'debloquer'],
  },
  // Compte
  {
    id: 'parrainage', q: 'Comment marche le parrainage ?',
    a: "Profil > **Parrainage** : partagez votre code. Votre filleul ne paie pas de frais de protection sur son premier achat. Quand il le reçoit, vous gagnez des ventes sans commission (si vous vendez) ou un achat sans frais.",
    keys: ['parrainage', 'parrain', 'filleul', 'code promo', 'code parrainage', 'inviter', 'invitation', 'bonus'],
    link: { label: 'Parrainage', href: '/parrainage' },
  },
  {
    id: 'profil', q: 'Comment modifier mon profil ?',
    a: "Profil > **Modifier le profil** : photo, nom, commune, tailles et numéro de paiement.",
    keys: ['profil', 'modifier profil', 'photo de profil', 'pseudo', 'nom', 'commune', 'changer mon numero'],
    link: { label: 'Modifier le profil', href: '/modifier-profil' },
  },
  {
    id: 'supprimer-compte', q: 'Comment supprimer mon compte ?',
    a: "Réglages > **Supprimer mon compte**. Vos annonces sont retirées et vos données effacées, sauf ce que la loi oblige à garder pour les ventes passées. Terminez d'abord vos commandes en cours.",
    keys: ['supprimer mon compte', 'supprimer compte', 'fermer mon compte', 'desinscrire', 'effacer mes donnees'],
    link: { label: 'Réglages', href: '/reglages' },
  },
  {
    id: 'donnees', q: 'Que faites-vous de mes données ?',
    a: "On garde le minimum pour faire marcher le site, sans publicité ni revente. Tout est expliqué dans la [protection de la vie privée](/confidentialite).",
    keys: ['donnees', 'vie privee', 'confidentialite', 'rgpd', 'cookies'],
  },
  {
    id: 'appli', q: 'Y a-t-il une application ?',
    a: "Les applications arrivent bientôt sur l'App Store et Google Play. En attendant, le site marche sur votre téléphone comme une application : ouvrez-le dans votre navigateur et ajoutez-le à votre écran d'accueil.",
    keys: ['application', 'appli', 'app store', 'play store', 'google play', 'iphone', 'android', 'telecharger'],
  },
  {
    id: 'contact', q: 'Comment contacter ReFripe ?',
    a: "Écrivez-nous sur WhatsApp depuis Réglages, rubrique Aide. On répond aux questions sur une commande, un compte ou un litige.",
    keys: ['contact', 'contacter', 'joindre', 'service client', 'support', 'humain', 'conseiller', 'equipe', 'parler a quelqu un'],
  },
  {
    id: 'refripe', q: "C'est quoi ReFripe ?",
    a: "La fripe d'Abidjan en ligne : des particuliers vendent les vêtements, chaussures, sacs, pagnes, livres et jouets qu'ils n'utilisent plus, d'autres les achètent à petit prix, avec un paiement protégé.",
    keys: ['refripe', 'c est quoi', 'qui etes vous', 'a propos', 'principe', 'comment ca marche'],
    link: { label: 'Comment ça marche', href: '/comment-ca-marche' },
  },
];

/** Les questions proposées à l'ouverture. */
export const STARTERS = ['acheter', 'payer', 'livraison', 'vendre', 'commission', 'litige'];

export function fillFees(text: string, v: FeeValues): string {
  return text.replace(/\{(commission|fee|feeMin|escrow)\}/g, (_, k: keyof FeeValues) => v[k]);
}

/** Texte de référence donné au modèle de l'Edge Function (questions hors base).
 *  Les {…} restent : la fonction les remplit avec les réglages du moment. */
export function knowledgeText(help: string, about: string): string {
  const faq = ANSWERS.map((x) => `Q : ${x.q}\nR : ${x.a}`).join('\n\n');
  return `# Questions fréquentes\n\n${faq}\n\n# Centre d'aide\n\n${help}\n\n# À propos\n\n${about}\n`;
}
