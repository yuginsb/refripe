// Words that agree with a person's sex (profiles.sex). Unknown: both forms, or a neutral phrasing.
import type { Sex } from '@/api/types';

type Role = 'seller' | 'buyer';
const WORDS: Record<Role, { f: string; m: string }> = {
  seller: { f: 'vendeuse', m: 'vendeur' },
  buyer: { f: 'acheteuse', m: 'acheteur' },
};

/** « vendeuse » / « vendeur » / « vendeur ou vendeuse ». */
export function roleNoun(role: Role, sex: Sex | null | undefined): string {
  const w = WORDS[role];
  return sex === 'f' ? w.f : sex === 'm' ? w.m : `${w.m} ou ${w.f}`;
}

/** Elision before a vowel: « l’acheteur », « de l’acheteuse ». */
const vowel = (w: string) => /^[aeéèêiou]/i.test(w);
const the = (w: string, fem: boolean) => (vowel(w) ? `l’${w}` : `${fem ? 'la' : 'le'} ${w}`);
const of = (w: string, fem: boolean) => (vowel(w) ? `de l’${w}` : fem ? `de la ${w}` : `du ${w}`);

/** « la vendeuse » / « le vendeur » / « l’acheteur ou l’acheteuse ». */
export function theRole(role: Role, sex: Sex | null | undefined): string {
  const w = WORDS[role];
  return sex === 'f' ? the(w.f, true) : sex === 'm' ? the(w.m, false) : `${the(w.m, false)} ou ${the(w.f, true)}`;
}

/** « de la vendeuse » / « du vendeur » / « de l’acheteur ou de l’acheteuse ». */
export function ofRole(role: Role, sex: Sex | null | undefined): string {
  const w = WORDS[role];
  return sex === 'f' ? of(w.f, true) : sex === 'm' ? of(w.m, false) : `${of(w.m, false)} ou ${of(w.f, true)}`;
}

/** Past participle agreement: payé / payée. Unknown → masculine (generic French). */
export const agree = (word: string, sex: Sex | null | undefined) => (sex === 'f' ? `${word}e` : word);

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
