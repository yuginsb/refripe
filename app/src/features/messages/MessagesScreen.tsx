import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import { relative } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Avatar, CountPin, EmptyState, ErrorState, Field, Icon, Loading, Photo, Screen, PIN_ORANGE, Text } from '@/ui';
import { confirm, notify } from '@/lib/confirm';

import { useNow } from '../transactions/components';
import { loadInbox, type Inbox, type TodoItem } from './inbox';
import { shortRef } from '@/lib/ref';

export function MessagesScreen() {
  const { c } = useTheme();
  const router = useRouter();
  const now = useNow();
  const [data, setData] = useState<Inbox | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  const load = useCallback(async () => {
    try {
      setData(await loadInbox());
      setError(null);
      repo.notifications().then((n) => setUnreadNotifs(n.filter((x) => !x.read).length)).catch(() => {});
    } catch (e) { setError(e); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const removeConversation = async (id: string) => {
    if (!(await confirm('Supprimer la discussion ?',
      'Elle disparaît de vos messages. L’autre membre la garde, et elle reviendra s’il vous écrit à nouveau.', 'Supprimer', true))) return;
    setData((d) => (d ? { ...d, conversations: d.conversations.filter((x) => x.id !== id) } : d));
    try { await repo.clearConversation(id); } catch { notify('Suppression impossible', 'Réessayez dans un instant.'); void load(); }
  };

  const openTodo = async (t: TodoItem) => {
    try {
      if (t.target.kind === 'order') router.push({ pathname: '/commande/[id]', params: { id: shortRef(t.target.orderId) } });
      else if (t.target.kind === 'pay') router.push({ pathname: '/paiement/[listingId]', params: { listingId: shortRef(t.target.listingId) } });
      else if (t.target.kind === 'review') router.push({ pathname: '/avis/[orderId]', params: { orderId: shortRef(t.target.orderId) } });
      else if (t.target.kind === 'offers') router.push({ pathname: '/offres/[listingId]', params: { listingId: shortRef(t.target.listingId) } });
      else {
        const conv = await repo.conversationWith(t.target.userId, t.target.listingId);
        router.push({ pathname: '/conversation/[id]', params: { id: shortRef(conv.id) } });
      }
    } catch (e) { notify('Oups', e instanceof Error ? e.message : undefined); }
  };

  const conversations = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return data.conversations;
    return data.conversations.filter((cv) => {
      const p = data.profiles[cv.otherUserId];
      const l = cv.listingId ? data.listings[cv.listingId] : undefined;
      return [p?.username, p?.firstName, cv.lastMessage, l?.title].some((s) => s?.toLowerCase().includes(q));
    });
  }, [data, query]);

  return (
    <Screen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      <View style={styles.header}>
        <Text variant="largeTitle">Messages</Text>
        <Pressable testID="messages.notifications" accessibilityRole="button" accessibilityLabel="Notifications" hitSlop={8}
          onPress={() => router.push('/notifications')} style={styles.bell}>
          <Icon name="notifications-outline" size={24} />
          <CountPin count={unreadNotifs} top={5} right={3} />
        </Pressable>
      </View>
      <Field testID="messages.search" placeholder="Rechercher" value={query} onChangeText={setQuery} returnKeyType="search" accessibilityLabel="Rechercher une conversation" />

      {error && !data ? <ErrorState error={error} onRetry={load} /> : !data ? <Loading /> : (
        <>
          {data.todo.length > 0 && !query ? (
            <View testID="messages.todo" style={{ gap: 8, marginTop: space.xl }}>
              <Text variant="headline">À faire</Text>
              <View style={[styles.group, { backgroundColor: c.card, borderColor: c.line }]}>
                {data.todo.map((t, i) => (
                  <Pressable key={t.key} testID={`todo.${i}`} accessibilityRole="button" onPress={() => openTodo(t)}
                    style={({ pressed }) => [styles.todoRow, i < data.todo.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }, pressed && { opacity: 0.7 }]}>
                    <View style={styles.todoIcon}><Icon name={t.icon} size={22} color={c.accentText} /></View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text variant="headline" numberOfLines={1}>{t.label}</Text>
                      <Text variant="footnote" tone="dim" numberOfLines={1}>{t.detail}</Text>
                    </View>
                    <Photo photo={t.photo} id={t.photoId} style={styles.todoThumb} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <Text variant="headline" style={{ marginTop: space.xl, marginBottom: 4 }}>Conversations</Text>
          {conversations.length === 0 ? (
            <EmptyState icon="chatbubbles-outline" title={query ? 'Aucun résultat' : 'Pas encore de message'} message={query ? undefined : 'Écrivez depuis une annonce pour poser une question.'} />
          ) : conversations.map((cv) => {
            const p = data.profiles[cv.otherUserId];
            const l = cv.listingId ? data.listings[cv.listingId] : undefined;
            const unread = cv.unreadCount > 0;
            return (
              <Pressable key={cv.id} testID={`conversation.row.${cv.id}`} accessibilityRole="button"
                onPress={() => router.push({ pathname: '/conversation/[id]', params: { id: shortRef(cv.id) } })}
                style={({ pressed }) => [styles.convRow, { borderBottomColor: c.line }, pressed && { opacity: 0.7 }]}>
                <Pressable testID={`conversation.avatar.${cv.id}`} accessibilityRole="button" accessibilityLabel={`Voir le profil de ${p?.username ?? 'ce membre'}`}
                  hitSlop={6} onPress={() => router.push({ pathname: '/membre/[id]', params: { id: shortRef(cv.otherUserId) } })}>
                  <Avatar profile={p} size={48} />
                </Pressable>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text variant="headline" numberOfLines={1} style={{ flexShrink: 1 }}>{p?.username ?? 'Membre'}</Text>
                    <Text variant="footnote" tone="dim">{relative(cv.lastMessageAt, now)}</Text>
                  </View>
                  <Text variant="callout" tone={unread ? 'default' : 'dim'} numberOfLines={1} style={unread ? { fontFamily: fonts.semibold } : undefined}>
                    {cv.lastMessage}
                  </Text>
                </View>
                {unread ? (
                  <View style={[styles.badge, { backgroundColor: PIN_ORANGE }]} accessibilityLabel={`${cv.unreadCount} non lu`}>
                    <Text variant="caption" style={{ color: '#FFFFFF' }}>{cv.unreadCount}</Text>
                  </View>
                ) : null}
                {l ? <Photo photo={l.photos[0]} id={l.id} style={styles.convThumb} /> : null}
                <Pressable testID={`conversation.delete.${cv.id}`} accessibilityRole="button" accessibilityLabel="Supprimer la discussion"
                  hitSlop={8} onPress={() => void removeConversation(cv.id)}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.del, (pressed || hovered) && { backgroundColor: c.paperDim }]}>
                  <Icon name="trash-outline" size={18} color={c.textDim} />
                </Pressable>
              </Pressable>
            );
          })}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  del: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.md, paddingBottom: space.md },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  todoRow: { minHeight: 60, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  todoIcon: { width: 26, alignItems: 'center' },
  todoThumb: { width: 40, height: 40, borderRadius: radius.sm },
  convRow: { minHeight: 72, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  convThumb: { width: 44, height: 44, borderRadius: radius.sm },
});
