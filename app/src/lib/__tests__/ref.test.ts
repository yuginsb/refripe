import { isShortRef, orderRef, shortRef } from '../ref';

describe('identifiants courts', () => {
  it('calcule comme public.short_ref (supabase/tests/short_refs_scenario.sql)', () => {
    expect(shortRef('a0000000-0000-4000-8000-000000000001')).toBe('5000000001');
    expect(shortRef('603617c0-8e0f-4782-9afd-8d3e79fbbe67')).toBe('7d11q3pc38');
    expect(shortRef('00000000-0000-0000-0000-ffffffffffff')).toBe('7zzzzzzzzz');
    expect(shortRef('603617C0-8E0F-4782-9AFD-8D3E79FBBE67')).toBe('7d11q3pc38');
  });
  it('référence de commande et reconnaissance', () => {
    expect(orderRef('603617c0-8e0f-4782-9afd-8d3e79fbbe67')).toBe('RF-7D11Q3PC38');
    expect(isShortRef('7d11q3pc38')).toBe(true);
    expect(isShortRef('7D11Q3PC38')).toBe(true);
    expect(isShortRef('7d11q3pc3l')).toBe(false);
  });
});
