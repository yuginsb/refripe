// Birth date typed as JJ/MM/AAAA.

/** Keeps digits and inserts the slashes while typing: « 0503199 » → « 05/03/199 ». */
export function maskBirth(t: string): string {
  const d = t.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join('/');
}

/** « 05/03/1995 » → « 1995-03-05 », or null if it isn't a real date. */
export function parseBirth(t: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t.trim());
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day || year < 1900) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** « 1995-03-05 » → « 05/03/1995 ». */
export const formatBirth = (iso: string | null | undefined) => (iso ? iso.split('-').reverse().join('/') : '');

export function ageOf(iso: string, now = new Date()): number {
  const [y, m, d] = iso.split('-').map(Number);
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age;
}
