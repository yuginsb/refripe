// Vitrine du vendeur : progression vers 5 annonces en ligne, affichée après une publication.

/** Nombre d'annonces en ligne pour une vitrine complète. */
export const SHOWCASE_GOAL = 5;

export interface ShowcaseProgress {
  /** Annonces en ligne (0 à SHOWCASE_GOAL pour la barre). */
  count: number;
  /** 0 à 1. */
  ratio: number;
  done: boolean;
  text: string;
}

const annonces = (n: number) => (n > 1 ? `${n} annonces` : `${n} annonce`);

/** Texte et barre selon le nombre d'annonces en ligne ; null s'il n'y en a aucune (annonce en vérification). */
export function showcaseProgress(online: number): ShowcaseProgress | null {
  const n = Math.max(0, Math.floor(online));
  if (n === 0) return null;
  if (n >= SHOWCASE_GOAL) {
    return { count: n, ratio: 1, done: true, text: 'Belle vitrine ! Partagez votre profil pour attirer plus d’acheteurs.' };
  }
  const left = SHOWCASE_GOAL - n;
  return {
    count: n, ratio: n / SHOWCASE_GOAL, done: false,
    text: `Vous avez ${annonces(n)} en ligne. Encore ${left} pour compléter votre vitrine.`,
  };
}

/** Annonces réellement visibles : en vente (ou réservées) et pas en vérification. */
export function onlineCount(listings: { status: string; moderation?: unknown }[]): number {
  return listings.filter((l) => (l.status === 'active' || l.status === 'reserved') && !l.moderation).length;
}
