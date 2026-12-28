// Trouve la réponse à une question dans la base (knowledge.ts), sans réseau.
// Score = expressions-clés retrouvées dans la question (une expression de plusieurs mots compte plus)
// + mots de la question communs avec l'intitulé. En dessous du seuil : pas de réponse sûre.
import { ANSWERS, type Answer } from './knowledge';

/** Minuscules, sans accents ni ponctuation, apostrophes en espaces. */
export function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[’'`-]/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const STOP = new Set(('a au aux avec ce ces comment de des du elle en est et il je j la le les leur ma mais me mes '
  + 'mon ne on ou par pas pour qu que quel quelle quels qui sa se ses si son sur ta te tes ton tu un une vous '
  + 'votre vos y est ce c d l m n s t faire fait faut peut puis veux voudrais svp merci bonjour').split(' '));

/** Pluriels et terminaisons courantes ramenés à une forme simple (« livrées » → « livre »). */
function stem(w: string): string {
  let x = w;
  if (x.length > 4 && /(s|x)$/.test(x)) x = x.slice(0, -1);
  if (x.length > 5 && /(ee|er|ez|e)$/.test(x)) x = x.replace(/(ee|er|ez|e)$/, '');
  return x;
}

function words(s: string): string[] {
  return normalize(s).split(' ').filter((w) => w && !STOP.has(w)).map(stem);
}

export interface Match { answer: Answer; score: number }

export function rank(question: string): Match[] {
  const qn = ` ${normalize(question)} `;
  const qw = new Set(words(question));
  if (!qw.size && !qn.trim()) return [];
  const out: Match[] = [];
  for (const answer of ANSWERS) {
    let score = 0;
    for (const key of answer.keys) {
      const kw = key.split(' ').filter((w) => !STOP.has(w)).map(stem);
      if (qn.includes(` ${key} `)) score += 1 + key.split(' ').length;
      else if (kw.length && kw.every((w) => qw.has(w))) score += 0.8 + kw.length * 0.7;
    }
    for (const w of new Set(words(answer.q))) if (w.length > 2 && qw.has(w)) score += 0.5;
    if (score > 0) out.push({ answer, score });
  }
  return out.sort((a, b) => b.score - a.score);
}

export type Reply =
  | { kind: 'answer'; answer: Answer; related: Answer[] }
  | { kind: 'smalltalk'; text: string }
  | { kind: 'unknown'; suggestions: Answer[] };

const GREET = /^(bonjour|bonsoir|salut|hello|coucou|hey|yo|cc|slt|bjr|allo)\b/;
const THANKS = /^(merci|ok|okay|d accord|daccord|super|parfait|top|cool|ca marche|nickel|genial)\b/;
const BYE = /^(au revoir|bye|bonne journee|bonne soiree|a plus|a bientot)\b/;

/** Seuil : une expression-clé d'un mot retrouvée telle quelle (2) ou mieux. */
const MIN_SCORE = 2;

export function reply(question: string): Reply {
  const qn = normalize(question);
  const ranked = rank(question);
  const best = ranked[0];
  if (!best || best.score < MIN_SCORE) {
    const short = qn.split(' ').length <= 4;
    if (short && GREET.test(qn)) return { kind: 'smalltalk', text: 'Bonjour ! Posez-moi votre question sur ReFripe : acheter, vendre, payer, la livraison…' };
    if (short && THANKS.test(qn)) return { kind: 'smalltalk', text: "Avec plaisir ! Autre chose ?" };
    if (short && BYE.test(qn)) return { kind: 'smalltalk', text: 'À bientôt sur ReFripe !' };
    return { kind: 'unknown', suggestions: ranked.slice(0, 3).map((m) => m.answer) };
  }
  const related = ranked.slice(1, 3).filter((m) => m.score >= MIN_SCORE).map((m) => m.answer);
  return { kind: 'answer', answer: best.answer, related };
}
