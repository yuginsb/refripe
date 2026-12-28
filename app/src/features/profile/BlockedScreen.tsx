import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Profile } from '@/api/types';
import { useLoad } from '@/lib/useLoad';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { Avatar, Button, EmptyState, ErrorState, Group, Loading, Screen, Text, useToast } from '@/ui';

export function BlockedScreen() {
  const { c } = useTheme();
  const toast = useToast();
  const { data, error, loading, reload, setData } = useLoad(async (): Promise<Profile[]> => {
    const ids = await repo.blockedUserIds();
    if (!ids.length) return [];
    const map = await repo.profiles(ids);
    return ids.map((id) => map[id]).filter((p): p is Profile => !!p);
  }, []);

  const unblock = async (p: Profile) => {
    try {
      await repo.unblock(p.id);
      setData((data ?? []).filter((x) => x.id !== p.id));
      toast(`${p.username} débloqué`);
    } catch (e) { toast(e instanceof Error ? e.message : 'Réessayez.'); }
  };

  let body;
  if (loading && !data) body = <Loading />;
  else if (error && !data) body = <ErrorState error={error} onRetry={reload} />;
  else if (!data?.length) body = <EmptyState icon="ban-outline" title="Aucun membre bloqué" />;
  else {
    body = (
      <Group>
        {data.map((p, i) => (
          <View key={p.id} style={[styles.row, i < data.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }]}>
            <Avatar profile={p} size={36} />
            <View style={{ flex: 1 }}>
              <Text variant="body" numberOfLines={1}>{p.username}</Text>
              {p.district ? <Text variant="footnote" tone="dim">{p.district}</Text> : null}
            </View>
            <Button title="Débloquer" kind="secondary" small onPress={() => unblock(p)} testID={`blocked.unblock.${p.id}`} />
          </View>
        ))}
      </Group>
    );
  }
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Membres bloqués' }} />
      <View style={{ paddingTop: space.md }}>{body}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 56 },
});
