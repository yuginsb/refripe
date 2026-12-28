import { useState } from 'react';
import { View } from 'react-native';

import { repo } from '@/api';
import type { Listing } from '@/api/types';
import { fcfa, parseFcfa } from '@/lib/money';
import { Button, Field, useToast } from '@/ui';

import { MIN_PRICE } from './rules';

/** Inline "Modifier le prix": field + save, calls repo.updatePrice. */
export function PriceEditor({ listingId, price, onSaved, onCancel, testID }: {
  listingId: string; price: number; onSaved: (l: Listing) => void; onCancel: () => void; testID?: string;
}) {
  const toast = useToast();
  const [value, setValue] = useState<number | null>(price);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = value != null && value >= MIN_PRICE && value !== price;
  const save = async () => {
    if (value == null) return;
    setBusy(true); setError(null);
    try {
      const l = await repo.updatePrice(listingId, value);
      toast('Prix mis à jour');
      onSaved(l);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Réessayez.');
    } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 8 }}>
      <Field testID={testID} keyboardType="number-pad" inputMode="numeric" suffix="FCFA" autoFocus
        value={value != null ? fcfa(value, false) : ''} onChangeText={(t) => setValue(parseFcfa(t))}
        error={error ?? (value != null && value < MIN_PRICE ? 'Minimum 100 FCFA' : null)}
        hint={value != null && value < price ? `Baisse de ${fcfa(price - value)}` : undefined} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Annuler" kind="ghost" small onPress={onCancel} style={{ flex: 1 }} />
        <Button title="Enregistrer" small disabled={!ok} loading={busy} onPress={save} style={{ flex: 1 }} testID={testID ? `${testID}.save` : undefined} />
      </View>
    </View>
  );
}
