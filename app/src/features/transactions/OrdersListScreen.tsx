// Mes achats / Mes ventes.
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Order, OrderRole } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { EmptyState, ErrorState, Loading, Screen } from '@/ui';

import { OrderRow } from './components';

export function OrdersListScreen({ role }: { role: OrderRole }) {
  const router = useRouter();
  const { c } = useTheme();
  const [list, setList] = useState<Order[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setList(await repo.orders(role)); setError(null); } catch (e) { setError(e); }
  }, [role]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (error && !list) return <Screen edges={[]}><ErrorState error={error} onRetry={load} /></Screen>;
  if (!list) return <Screen edges={[]}><Loading /></Screen>;
  return (
    <Screen edges={[]} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      {list.length === 0 ? (
        role === 'buyer'
          ? <EmptyState icon="bag-outline" title="Pas encore d’achat" action="Découvrir" onAction={() => router.push('/')} />
          : <EmptyState icon="pricetags-outline" title="Pas encore de vente" action="Vendre un article" onAction={() => router.push('/vendre')} />
      ) : (
        <View style={[styles.group, { backgroundColor: c.card, borderColor: c.line }]}>
          {list.map((o, i) => (
            <OrderRow key={o.id} order={o} role={role} last={i === list.length - 1} onPress={() => router.push({ pathname: '/commande/[id]', params: { id: o.id } })} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', marginTop: space.md },
});
