import { View } from 'react-native';

import { admin } from '@/api/admin';
import { relative } from '@/lib/dates';
import { useLoad } from '@/lib/useLoad';
import { EmptyState, ErrorState, Loading, Text, useToast } from '@/ui';

import { DecisionButton, Item, Meta, SANCTION_LABEL, StaffScreen, shortDate } from './common';

export function AppealsScreen() {
  const toast = useToast();
  const { data, error, loading, reload, setData } = useLoad(() => admin.pendingAppeals(), []);
  return (
    <StaffScreen title="Contestations" roles={['admin']} onRefresh={reload} refreshing={loading && !!data}>
      {() => {
        if (error && !data) return <ErrorState error={error} onRetry={reload} />;
        if (!data) return <Loading />;
        if (!data.length) return <EmptyState icon="checkmark-circle-outline" title="Aucune contestation" />;
        const drop = (id: string) => setData(data.filter((a) => a.id !== id));
        return (
          <View>
            {data.map((a, i) => (
              <Item key={a.id} last={i === data.length - 1} testID={`appeals.${a.id}`}>
                <Text variant="headline">{a.username} : {SANCTION_LABEL[a.kind].toLowerCase()}</Text>
                <Meta label="Motif :" value={a.reason} />
                <Text variant="footnote" tone="dim">
                  Décidée le {shortDate(a.createdAt)}{a.createdByUsername ? ` par ${a.createdByUsername}` : ''}
                  {a.endsAt ? `, jusqu'au ${shortDate(a.endsAt)}` : ''}
                </Text>
                <Text variant="callout">« {a.appealText} »</Text>
                <Text variant="footnote" tone="dim">Contestée {relative(a.appealAt)}</Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <DecisionButton title="Annuler la sanction" placeholder="Message au membre (facultatif)" minLength={0}
                    onConfirm={async (note) => { await admin.decideAppeal(a.id, true, note); toast('Sanction annulée'); drop(a.id); }} />
                  <DecisionButton title="Maintenir" kind="ghost" placeholder="Pourquoi la sanction est maintenue"
                    onConfirm={async (note) => { await admin.decideAppeal(a.id, false, note); toast('Sanction maintenue'); drop(a.id); }} />
                </View>
              </Item>
            ))}
          </View>
        );
      }}
    </StaffScreen>
  );
}
