import { FEE_FIELDS, fromText, REFERRAL_FIELDS, toText } from '../feeSettings';

const rate = FEE_FIELDS[0];
const min = FEE_FIELDS[2];

describe('réglages des frais', () => {
  it('convertit les pourcentages dans les deux sens', () => {
    expect(toText(rate, 0.05)).toBe('5');
    expect(toText(rate, 0.025)).toBe('2,5');
    expect(fromText(rate, '2,5')).toBe(0.025);
    expect(fromText(rate, '0')).toBe(0);
    for (const t of ['0', '3', '5', '7,25', '12,5']) expect(toText(rate, fromText(rate, t))).toBe(t);
  });
  it('refuse les saisies douteuses', () => {
    for (const t of ['', '-1', 'abc', '51', '5 %', '1,234']) expect(fromText(rate, t)).toBeNull();
    expect(fromText(min, '1,5')).toBeNull();
    expect(fromText(min, '1 500')).toBe(1500);
    expect(fromText(REFERRAL_FIELDS[1], '366')).toBeNull();
  });
});
