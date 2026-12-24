import { useState } from 'react';
import { View } from 'react-native';

import { admin, type AdminSetting } from '@/api/admin';
import { PRELAUNCH } from '@/lib/prelaunch';
import { useLoad } from '@/lib/useLoad';
import { Button, ErrorState, Field, Loading, Text, useToast } from '@/ui';

import { FEE_KEYS } from './feeSettings';
import { FeesSection } from './FeesSection';
import { Item, StaffScreen, shortDate } from './common';

/** JSON shown and typed as text: 0.05, 3, true, ["arme", "drogue"]. */
const show = (v: unknown) => JSON.stringify(v);

export function SettingsAdminScreen() {
  const { data, error, loading, reload, setData } = useLoad(() => admin.settings(), []);
  return (
    <StaffScreen title="Réglages" roles={['admin']} onRefresh={reload} refreshing={loading && !!data}>
      {() => {
        if (error && !data) return <ErrorState error={error} onRetry={reload} />;
        if (!data) return <Loading />;
        const rest = PRELAUNCH ? data.filter((s) => !FEE_KEYS.has(s.key)) : data;
        return (
          <View>
            {PRELAUNCH ? (
              <>
                <FeesSection settings={data} onSaved={(key, value) => setData((d) => (d ?? data).map((x) => (x.key === key ? { ...x, value, updatedAt: new Date().toISOString() } : x)))} />
                <Text variant="title3">Autres réglages</Text>
              </>
            ) : null}
            <Text variant="footnote" tone="dim">Chaque changement est inscrit au journal avec l'ancienne valeur.</Text>
            {rest.map((s, i) => (
              <SettingItem key={s.key} s={s} last={i === rest.length - 1}
                onSaved={(n) => setData(data.map((x) => (x.key === n.key ? n : x)))} />
            ))}
          </View>
        );
      }}
    </StaffScreen>
  );
}

function SettingItem({ s, last, onSaved }: { s: AdminSetting; last: boolean; onSaved: (s: AdminSetting) => void }) {
  const toast = useToast();
  const [text, setText] = useState(show(s.value));
  const [busy, setBusy] = useState(false);
  const changed = text.trim() !== show(s.value);
  const save = async () => {
    let value: unknown;
    try { value = JSON.parse(text); } catch { toast('Valeur illisible'); return; }
    setBusy(true);
    try {
      await admin.setSetting(s.key, value);
      onSaved({ ...s, value, updatedAt: new Date().toISOString() });
      toast('Réglage enregistré');
    } catch (e) { toast(e instanceof Error ? e.message : 'Réessaie.'); } finally { setBusy(false); }
  };
  return (
    <Item last={last} testID={`adminSettings.${s.key}`}>
      <Text variant="headline">{s.key}</Text>
      {s.description ? <Text variant="footnote" tone="dim">{s.description}</Text> : null}
      <Field value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} multiline={text.length > 40} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text variant="footnote" tone="dim" style={{ flex: 1 }}>Modifié le {shortDate(s.updatedAt)}</Text>
        {changed ? <Button title="Enregistrer" small loading={busy} onPress={save} /> : null}
      </View>
    </Item>
  );
}
