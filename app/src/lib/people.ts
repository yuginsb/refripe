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

/** « la vendeuse » / « le vendeur » / « le vendeur ou la vendeuse ». */
export function theRole(role: Role, sex: Sex | null | undefined): string {
  const w = WORDS[role];
  return sex === 'f' ? `la ${w.f}` : sex === 'm' ? `le ${w.m}` : `le ${w.m} ou la ${w.f}`;
}

/** « de la vendeuse » / « du vendeur » / « du vendeur ou de la vendeuse ». */
export function ofRole(role: Role, sex: Sex | null | undefined): string {
  const w = WORDS[role];
  return sex === 'f' ? `de la ${w.f}` : sex === 'm' ? `du ${w.m}` : `du ${w.m} ou de la ${w.f}`;
}

/** Past participle agreement: payé / payée. Unknown → masculine (generic French). */
export const agree = (word: string, sex: Sex | null | undefined) => (sex === 'f' ? `${word}e` : word);

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
