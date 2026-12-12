// Spotting a phone number in a chat message, to warn that paying outside ReFripe is not protected.
// Côte d'Ivoire: 10 digits starting with 0 (07 07 07 07 07), with or without +225 / 00225; other
// countries: 8 digits or more. Separators allowed between digits: space, dot, dash, slash.
// Prices stay below 8 digits (« 10 000 FCFA », « 1.500.000 »), so they are not taken for numbers.

const CANDIDATE = /(?:\+|00)?\d(?:[\s./-]?\d){7,}/g;

/** Phone numbers found in a text (digits only, e.g. « 0707070707 », « 2250707070707 »). */
export function findPhoneNumbers(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(CANDIDATE)) {
    const digits = m[0].replace(/\D/g, '');
    // Long runs of digits that are clearly not phones (order references, 16-digit card-like strings).
    if (digits.length > 15) continue;
    // A grouped amount like « 12 500 000 » (groups of 3 after the first) is a price, not a phone.
    if (/^\d{1,3}(?:[\s.]\d{3})+$/.test(m[0].trim())) continue;
    // Dates: « 12/12/2026 », « 01.02.2027 ».
    if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(m[0].trim())) continue;
    out.push(digits);
  }
  return out;
}

export const hasPhoneNumber = (text: string): boolean => findPhoneNumbers(text).length > 0;
