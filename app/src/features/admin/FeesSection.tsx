// Espace équipe > Réglages : commissions, frais et parrainage, sans toucher aux noms de clés.
import { useState } from 'react';
import { View } from 'react-native';

import { admin, type AdminSetting } from '@/api/admin';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Text, useToast } from '@/ui';

import { FEE_FIELDS, fromText, REFERRAL_FIELDS, REFERRAL_SWITCH, toText, type FeeField } from './feeSettings';

export function FeesSection({ settings, onSaved }: { settings: AdminSetting[]; onSaved: (key: string, value: unknown) => void }) {
  const toast = useToast();
  const current = (key: string) => settings.find((s) => s.key === key);
  const known = (list: FeeField[]) => list.filter((f) => current(f.key));
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const all = known([...FEE_FIELDS, ...REFERRAL_FIELDS]);
  const textOf = (f: FeeField) => texts[f.key] ?? toText(f, current(f.key)!.value);
  const dirty = all.filter((f) => textOf(f) !== toText(f, current(f.key)!.value));
  const invalid = dirty.some((f) => fromText(f, textOf(f)) === null);

  // Un réglage après l'autre : chacun est inscrit au journal, et une erreur n'annule pas les précédents.
  const send = async (changes: { key: string; value: number }[], done: string) => {
    setBusy(true);
    try {
      for (const ch of changes) {
        await admin.setSetting(ch.key, ch.value);
        onSaved(ch.key, ch.value);
        setTexts((t) => { const n = { ...t }; delete n[ch.key]; return n; });
      }
      toast(done);
    } catch (e) { toast(e instanceof Error ? e.message : 'Réessaie.'); } finally { setBusy(false); }
  };

  const field = (f: FeeField) => (
    <Field key={f.key} testID={`fees.${f.key}`} label={f.label} value={textOf(f)} suffix={f.suffix} hint={f.hint}
      onChangeText={(t) => setTexts((x) => ({ ...x, [f.key]: t }))} inputMode={f.kind === 'percent' ? 'decimal' : 'numeric'}
      error={fromText(f, textOf(f)) === null ? `Nombre entre 0 et ${f.max}` : null} />
  );

  const sw = current(REFERRAL_SWITCH);
  const open = Number(sw?.value) !== 0;
  return (
    <View testID="fees" style={{ gap: space.lg, paddingBottom: space.xl }}>
      <Text variant="title3">Commissions et frais</Text>
      {known(FEE_FIELDS).map(field)}
      <Text variant="title3" style={{ marginTop: space.md }}>Parrainage</Text>
      {sw ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {([[true, 'Ouvert'], [false, 'Fermé']] as const).map(([v, label]) => (
              <Chip key={label} testID={`fees.referral.${v ? 'on' : 'off'}`} label={label} selected={open === v}
                onPress={() => { if (open !== v && !busy) void send([{ key: REFERRAL_SWITCH, value: v ? 1 : 0 }], v ? 'Parrainage ouvert' : 'Parrainage fermé'); }} />
            ))}
          </View>
          <Text variant="footnote" tone="dim">Fermé : plus de nouveau code ni de nouvelle récompense. Les avantages déjà gagnés restent valables.</Text>
        </View>
      ) : null}
      {known(REFERRAL_FIELDS).map(field)}
      <Button testID="fees.save" title="Enregistrer" disabled={!dirty.length || invalid} loading={busy}
        onPress={() => void send(dirty.map((f) => ({ key: f.key, value: fromText(f, textOf(f))! })), 'Réglages enregistrés')} />
    </View>
  );
}
