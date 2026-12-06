import { slugPart, USERNAME_RE, usernameCandidates } from '../usernames';

describe('usernames', () => {
  it('strips accents and symbols', () => {
    expect(slugPart('Koné')).toBe('kone');
    expect(slugPart("N'Guessan-Aké")).toBe('nguessanake');
  });
  it('follows the server order', () => {
    expect(usernameCandidates('Awa', 'Koné', 'CI').slice(0, 7)).toEqual(['awa.kone', 'awakone', 'awa_k', 'a.kone', 'awa225', 'la.awa', 'awa.fripe']);
    expect(usernameCandidates('Fatou', '', 'SN')[0]).toBe('fatou221');
  });
  it('only yields valid handles', () => {
    for (const c of usernameCandidates('Jean-Éric', 'De La Fontaine Très Longue', 'CI')) expect(c).toMatch(USERNAME_RE);
    expect(usernameCandidates('A', 'B', 'CI')).toEqual([]);
  });
});
