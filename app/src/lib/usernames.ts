import type { CountryCode } from '@/api/types';

import { dialCode } from './geo';

export const USERNAME_RE = /^[A-Za-z0-9_.]{3,30}$/;

/** Lowercase, no accents, only [a-z0-9] — same as private.slug_part on the server. */
export function slugPart(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Candidate handles in the server's order (public.suggest_usernames); the caller keeps the free ones. */
export function usernameCandidates(first: string, last: string, country: CountryCode): string[] {
  const f = slugPart(first).slice(0, 16);
  const l = slugPart(last).slice(0, 16);
  if (f.length < 2) return [];
  const code = dialCode(country) || '225';
  const out: string[] = [];
  if (l) out.push(`${f}.${l}`, `${f}${l}`, `${f}_${l[0]}`, `${f[0]}.${l}`);
  out.push(`${f}${code}`, `la.${f}`, `${f}.fripe`);
  const base = l ? `${f}.${l}` : f;
  for (let i = 1; i <= 12; i++) out.push(`${base}${String((f.length * 7 + l.length * 13 + i * 37) % 100).padStart(2, '0')}`);
  return [...new Set(out.map((c) => c.slice(0, 30)).filter((c) => c.length >= 3))];
}
