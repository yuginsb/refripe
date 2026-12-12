// Shared pieces of the back-office (src/app/admin/*): role gate, labels, decision box, list item.
import { Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { admin, type SanctionKind, type StaffRole } from '@/api/admin';
import { REPORT_REASONS, DISPUTE_REASONS } from '@/lib/catalog';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, EmptyState, ErrorState, Field, Loading, Screen, Text, useToast } from '@/ui';

export const ROLE_LABEL: Record<StaffRole, string> = { moderateur: 'Modération', support: 'Support', admin: 'Admin' };
export const SANCTION_LABEL: Record<SanctionKind, string> = { warning: 'Avertissement', suspension: 'Suspension', ban: 'Compte fermé' };
export const reportLabel = (v: string) => REPORT_REASONS.find((r) => r.value === v)?.label ?? v;
export const disputeLabel = (v: string) => DISPUTE_REASONS.find((r) => r.value === v)?.label ?? v;

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function dateTime(iso: string): string {
  const d = new Date(iso);
  return `${shortDate(iso)} ${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Loads my staff role; children render only for allowed roles. The server checks again on every call. */
export function StaffScreen({ title, roles, children, onRefresh, refreshing }: {
  title: string; roles?: StaffRole[]; children: (role: StaffRole) => ReactNode;
  onRefresh?: () => void; refreshing?: boolean;
}) {
  const { data: role, error, loading, reload } = useLoad(() => admin.myStaffRole(), []);
  let body: ReactNode;
  if (loading && role === null) body = <Loading />;
  else if (error) body = <ErrorState error={error} onRetry={reload} />;
  else if (!role || (roles && !roles.includes(role))) {
    body = <EmptyState icon="lock-closed-outline" title="Accès réservé" message="Cet espace est réservé à l'équipe ReFripe." />;
  } else body = children(role);
  return (
    <Screen edges={['bottom']} onRefresh={role ? onRefresh : undefined} refreshing={refreshing}>
      <Stack.Screen options={{ title }} />
      <View style={{ paddingTop: space.md, gap: space.lg }}>{body}</View>
    </Screen>
  );
}

/** One item of a back-office list: thin separator, no box. */
export function Item({ children, last, testID }: { children: ReactNode; last?: boolean; testID?: string }) {
  const { c } = useTheme();
  return (
    <View testID={testID} style={[styles.item, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }]}>
      {children}
    </View>
  );
}

/** Small label + value line. */
export function Meta({ label, value }: { label: string; value: string }) {
  return (
    <Text variant="footnote" tone="dim">
      {label} <Text variant="footnote">{value}</Text>
    </Text>
  );
}

/**
 * Decision with a written reason: the reason field opens on the first press, the second press confirms.
 * `minLength` matches the server (motif de 5 caractères au moins).
 */
export function DecisionButton({ title, placeholder, kind = 'secondary', onConfirm, minLength = 5, testID }: {
  title: string; placeholder: string; kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  onConfirm: (reason: string) => Promise<void>; minLength?: number; testID?: string;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await onConfirm(text.trim());
      setOpen(false); setText('');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Réessaie.');
    } finally { setBusy(false); }
  };
  if (!open) {
    return <Button title={title} kind={kind} small onPress={() => setOpen(true)} testID={testID} />;
  }
  return (
    <View style={{ gap: 8, alignSelf: 'stretch' }}>
      <Field value={text} onChangeText={setText} placeholder={placeholder} multiline autoFocus testID={testID ? `${testID}.reason` : undefined} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Annuler" kind="ghost" small onPress={() => { setOpen(false); setText(''); }} style={{ flex: 1 }} />
        <Button title={title} small loading={busy} disabled={text.trim().length < minLength}
          onPress={submit} style={{ flex: 1 }} testID={testID ? `${testID}.confirm` : undefined} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { paddingVertical: 14, gap: 8 },
});
