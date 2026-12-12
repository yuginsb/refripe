import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { admin, type AdminMember, type Sanction, type StaffRole } from '@/api/admin';
import { confirm } from '@/lib/confirm';
import { Button, Chip, EmptyState, Field, Loading, Text, useToast } from '@/ui';

import { DecisionButton, Item, Meta, ROLE_LABEL, SANCTION_LABEL, StaffScreen, shortDate } from './common';

const DAYS = [1, 3, 7, 30];

export function MembersScreen() {
  return (
    <StaffScreen title="Membres">
      {(role) => <Members role={role} />}
    </StaffScreen>
  );
}

function Members({ role }: { role: StaffRole }) {
  const params = useLocalSearchParams<{ q?: string }>();
  const toast = useToast();
  const [query, setQuery] = useState(params.q ?? '');
  const [list, setList] = useState<AdminMember[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const search = async (q: string) => {
    try { setList(await admin.findMembers(q)); } catch (e) { toast(e instanceof Error ? e.message : 'Réessaie.'); }
  };
  useEffect(() => {
    const t = setTimeout(() => { void search(query); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <View style={{ gap: 8 }}>
      <Field value={query} onChangeText={setQuery} placeholder={role === 'moderateur' ? 'Pseudo ou prénom' : 'Pseudo, prénom ou téléphone'}
        autoCapitalize="none" autoCorrect={false} testID="members.search" />
      {!list ? <Loading /> : !list.length ? <EmptyState title="Aucun membre trouvé" /> : list.map((m, i) => (
        <Item key={m.id} last={i === list.length - 1} testID={`members.${m.id}`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text variant="headline" onPress={() => setOpen(open === m.id ? null : m.id)}>
                {m.username}{m.staffRole ? `  (${ROLE_LABEL[m.staffRole]})` : ''}
              </Text>
              <Text variant="footnote" tone="dim">
                {[m.firstName, m.district || m.city, `inscrit le ${shortDate(m.createdAt)}`].filter(Boolean).join(', ')}
              </Text>
            </View>
            <Button title={open === m.id ? 'Fermer' : 'Ouvrir'} kind="ghost" small onPress={() => setOpen(open === m.id ? null : m.id)} />
          </View>
          <Status m={m} />
          {open === m.id ? <MemberDetail m={m} role={role} onChanged={() => search(query)} /> : null}
        </Item>
      ))}
    </View>
  );
}

function Status({ m }: { m: AdminMember }) {
  const parts = [`${m.salesCount} ventes`, `${m.reportsReceived} signalement${m.reportsReceived > 1 ? 's' : ''} reçu${m.reportsReceived > 1 ? 's' : ''}`];
  if (m.sanctions) parts.push(`${m.sanctions} sanction${m.sanctions > 1 ? 's' : ''}`);
  return (
    <View style={{ gap: 2 }}>
      <Text variant="footnote" tone="dim">{parts.join(', ')}</Text>
      {m.bannedAt ? <Text variant="footnote" tone="danger">Compte fermé le {shortDate(m.bannedAt)}</Text>
        : m.suspendedUntil && new Date(m.suspendedUntil) > new Date()
          ? <Text variant="footnote" tone="danger">Suspendu jusqu'au {shortDate(m.suspendedUntil)}</Text> : null}
      {m.phone ? <Meta label="Téléphone :" value={m.phone} /> : null}
    </View>
  );
}

function MemberDetail({ m, role, onChanged }: { m: AdminMember; role: StaffRole; onChanged: () => void }) {
  const toast = useToast();
  const [history, setHistory] = useState<Sanction[] | null>(null);
  const [days, setDays] = useState(3);
  const load = () => admin.memberSanctions(m.id).then(setHistory).catch(() => setHistory([]));
  useEffect(() => { void load(); }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = (msg: string) => { toast(msg); void load(); onChanged(); };
  const canSanction = (role === 'moderateur' || role === 'admin') && !m.staffRole;

  const lift = async (s: Sanction) => {
    if (!(await confirm(`Lever : ${SANCTION_LABEL[s.kind].toLowerCase()} ?`, s.reason, 'Lever'))) return;
    try { await admin.liftSanction(s.id, ''); done('Sanction levée'); } catch (e) { toast(e instanceof Error ? e.message : 'Réessaie.'); }
  };

  return (
    <View style={{ gap: 12, paddingTop: 4 }}>
      {canSanction ? (
        <View style={{ gap: 8 }}>
          <DecisionButton title="Avertir" placeholder="Motif envoyé au membre"
            onConfirm={async (r) => { await admin.sanction(m.id, 'warning', r); done('Avertissement envoyé'); }} testID="members.warn" />
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {DAYS.map((d) => <Chip key={d} label={`${d} j`} selected={days === d} onPress={() => setDays(d)} />)}
          </View>
          <DecisionButton title={`Suspendre ${days} jours`} placeholder="Motif envoyé au membre"
            onConfirm={async (r) => { await admin.sanction(m.id, 'suspension', r, days); done('Membre suspendu'); }} testID="members.suspend" />
          {role === 'admin' && !m.bannedAt ? (
            <DecisionButton title="Fermer le compte" kind="danger" placeholder="Motif envoyé au membre"
              onConfirm={async (r) => { await admin.sanction(m.id, 'ban', r); done('Compte fermé'); }} testID="members.ban" />
          ) : null}
        </View>
      ) : null}

      <Text variant="subheadline" tone="dim">Historique</Text>
      {!history ? <Loading /> : !history.length ? <Text variant="footnote" tone="dim">Aucune sanction.</Text> : history.map((s) => (
        <View key={s.id} style={{ gap: 2 }}>
          <Text variant="callout">
            {SANCTION_LABEL[s.kind]} le {shortDate(s.createdAt)}{s.endsAt ? `, jusqu'au ${shortDate(s.endsAt)}` : ''}
            {s.liftedAt ? ' (levée)' : ''}
          </Text>
          <Text variant="footnote" tone="dim">{s.reason}{s.createdByUsername ? `, par ${s.createdByUsername}` : ''}</Text>
          {s.appealStatus === 'pending' ? <Text variant="footnote" tone="accent">Contestation en attente</Text> : null}
          {!s.liftedAt && s.kind !== 'warning' && (s.kind !== 'ban' || role === 'admin') && role !== 'support' ? (
            <Button title="Lever" kind="ghost" small onPress={() => lift(s)} style={{ alignSelf: 'flex-start' }} />
          ) : null}
        </View>
      ))}
    </View>
  );
}
