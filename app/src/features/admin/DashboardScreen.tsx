import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { admin, type AdminStats, type StaffMember, type StaffRole } from '@/api/admin';
import { fcfa } from '@/lib/money';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { ErrorState, Group, Loading, Row, Text } from '@/ui';

import { ROLE_LABEL, StaffScreen } from './common';

export function DashboardScreen() {
  return (
    <StaffScreen title="Espace équipe">
      {(role) => <Dashboard role={role} />}
    </StaffScreen>
  );
}

function Dashboard({ role }: { role: StaffRole }) {
  const router = useRouter();
  const { c } = useTheme();
  const { data, error, reload } = useLoad(
    async (): Promise<[AdminStats, StaffMember[]]> => Promise.all([admin.stats(), admin.staff()]), [],
  );
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const [s, team] = data;
  const go = (href: Href) => router.push(href);
  const mod = role === 'moderateur' || role === 'admin';
  const support = role === 'support' || role === 'admin';

  return (
    <View style={{ gap: 28 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 }}>
        <Figure label="Membres" value={String(s.members)} sub={`+${s.members7d} cette semaine`} />
        <Figure label="Annonces en ligne" value={String(s.listingsActive)} sub={`+${s.listings7d} cette semaine`} />
        <Figure label="Ventes sur 30 jours" value={String(s.orders30d)} sub={fcfa(s.salesVolume30d)} />
        <Figure label="Revenus ReFripe, 30 jours" value={fcfa(s.commission30d)} sub="commissions et frais" />
      </View>

      <Group title="À traiter">
        {mod ? (
          <>
            <Row icon="eye-outline" title="Annonces en vérification" value={String(s.pendingListings)}
              onPress={() => go('/admin/moderation')} testID="admin.pending" />
            <Row icon="flag-outline" title="Signalements" value={String(s.openReports)}
              onPress={() => go({ pathname: '/admin/moderation', params: { tab: 'reports' } })} testID="admin.reports" />
          </>
        ) : null}
        {support ? (
          <>
            <Row icon="cash-outline" title="Versements et remboursements" value={String(s.settlementsDue)}
              onPress={() => go('/admin/versements')} testID="admin.settlements" />
            <Row icon="alert-circle-outline" title="Litiges" value={String(s.openDisputes)}
              onPress={() => go('/admin/litiges')} testID="admin.disputes" />
          </>
        ) : null}
        {role === 'admin' ? (
          <Row icon="chatbubbles-outline" title="Contestations" value={String(s.pendingAppeals)}
            onPress={() => go('/admin/contestations')} testID="admin.appeals" />
        ) : null}
        <Row icon="people-outline" title="Membres" value={s.suspendedMembers ? `${s.suspendedMembers} sanctionnés` : undefined}
          onPress={() => go('/admin/membres')} testID="admin.members" last={role !== 'admin'} />
        {role === 'admin' ? (
          <Row icon="options-outline" title="Réglages" onPress={() => go('/admin/reglages')} testID="admin.settings" last />
        ) : null}
      </Group>

      <Group title="Équipe">
        {team.map((m) => (
          <Row key={m.userId} title={m.username} value={ROLE_LABEL[m.role]} />
        ))}
        <Row icon="time-outline" title="Journal des actions" onPress={() => go('/admin/journal')} testID="admin.log" last />
      </Group>

      <Text variant="footnote" tone="dim" style={{ color: c.textDim }}>
        Ton rôle : {ROLE_LABEL[role]}. Les rôles se donnent depuis Supabase.
      </Text>
    </View>
  );
}

function Figure({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <View style={{ width: '50%', paddingRight: 12, gap: 2 }}>
      <Text variant="footnote" tone="dim">{label}</Text>
      <Text variant="title">{value}</Text>
      <Text variant="footnote" tone="dim">{sub}</Text>
    </View>
  );
}
