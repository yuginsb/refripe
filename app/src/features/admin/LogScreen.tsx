import { View } from 'react-native';

import { admin } from '@/api/admin';
import { useLoad } from '@/lib/useLoad';
import { EmptyState, ErrorState, Loading, Text } from '@/ui';

import { Item, StaffScreen, dateTime } from './common';

const ACTION: Record<string, string> = {
  listing_approved: 'a publié une annonce',
  listing_hidden: 'a retiré une annonce',
  report_reviewed: 'a traité un signalement',
  report_dismissed: 'a classé un signalement',
  sanction_warning: 'a averti un membre',
  sanction_suspension: 'a suspendu un membre',
  sanction_ban: 'a fermé un compte',
  sanction_lifted: 'a levé une sanction',
  appeal_sent: 'a contesté une sanction',
  appeal_accepted: 'a accepté une contestation',
  appeal_rejected: 'a refusé une contestation',
  dispute_resolved: 'a tranché un litige',
  setting_changed: 'a changé un réglage',
};

export function LogScreen() {
  const { data, error, loading, reload } = useLoad(() => admin.log(200), []);
  return (
    <StaffScreen title="Journal" onRefresh={reload} refreshing={loading && !!data}>
      {() => {
        if (error && !data) return <ErrorState error={error} onRetry={reload} />;
        if (!data) return <Loading />;
        if (!data.length) return <EmptyState icon="time-outline" title="Aucune action pour l'instant" />;
        return (
          <View>
            {data.map((e, i) => {
              const extra = e.action === 'setting_changed'
                ? `${e.targetId} : ${JSON.stringify(e.details.old)} → ${JSON.stringify(e.details.new)}` : e.reason;
              return (
                <Item key={e.id} last={i === data.length - 1}>
                  <Text variant="callout">{e.actorUsername ?? 'Système'} {ACTION[e.action] ?? e.action}</Text>
                  {extra ? <Text variant="footnote">{extra}</Text> : null}
                  <Text variant="footnote" tone="dim">{dateTime(e.createdAt)}</Text>
                </Item>
              );
            })}
          </View>
        );
      }}
    </StaffScreen>
  );
}
