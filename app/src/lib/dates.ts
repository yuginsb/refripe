const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** "à l'instant", "il y a 5 min", "il y a 3 h", "hier", "12 juil." */
export function relative(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const s = Math.max(0, (now.getTime() - d.getTime()) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 172800) return 'hier';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "14:05" */
export function hourMinute(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "2 j 14 h", "3 h 20 min", "12 min" until a date (0 if past). */
export function countdown(iso: string, now: Date = new Date()): string {
  const s = Math.max(0, (new Date(iso).getTime() - now.getTime()) / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} j ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

/** "depuis 8 mois" */
export function memberSince(iso: string, now: Date = new Date()): string {
  const months = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / (30.44 * 86400000)));
  if (months < 1) return 'nouveau membre';
  if (months < 12) return `${months} mois`;
  const y = Math.floor(months / 12);
  return `${y} an${y > 1 ? 's' : ''}`;
}
