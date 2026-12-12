import { findPhoneNumbers, hasPhoneNumber } from '../phone';

describe('phone numbers in chat messages', () => {
  it('finds Ivorian numbers in the usual spellings', () => {
    expect(findPhoneNumbers('appelle moi au 07 07 07 07 07')).toEqual(['0707070707']);
    expect(findPhoneNumbers('0707070707')).toEqual(['0707070707']);
    expect(findPhoneNumbers('+225 07.07.07.07.07 stp')).toEqual(['2250707070707']);
    expect(findPhoneNumbers('mon wave: 00225-05-44-33-22-11')).toEqual(['002250544332211']);
    expect(hasPhoneNumber('whatsapp 05 44 33 22 11 ou 01 02 03 04 05')).toBe(true);
    expect(findPhoneNumbers('whatsapp 05 44 33 22 11 ou 01 02 03 04 05')).toHaveLength(2);
  });

  it('ignores prices, sizes and short codes', () => {
    expect(hasPhoneNumber('4 500 FCFA, dernier prix 4000')).toBe(false);
    expect(hasPhoneNumber('Je te fais 12 500 000 ? non je rigole')).toBe(false);
    expect(hasPhoneNumber('taille 38, pointure 42, 3 pièces')).toBe(false);
    expect(hasPhoneNumber('rdv le 12/12 à 15h')).toBe(false);
    expect(hasPhoneNumber('code 4821')).toBe(false);
    expect(hasPhoneNumber('dispo le 12/12/2026 ou le 01.02.2027')).toBe(false);
  });
});
