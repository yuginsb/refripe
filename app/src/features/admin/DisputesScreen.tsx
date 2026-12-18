import { ScrollView, StyleSheet, View } from 'react-native';

import { admin } from '@/api/admin';
import { relative } from '@/lib/dates';
import { fcfa } from '@/lib/money';
import { useLoad } from '@/lib/useLoad';
import { radius } from '@/theme/tokens';
import { EmptyState, ErrorState, Loading, Photo, Text, useToast } from '@/ui';

import { DecisionButton, Item, Meta, StaffScreen, disputeLabel } from './common';
import { orderRef } from '@/lib/ref';

export function DisputesScreen() {
  const toast = useToast();
  const { data, error, loading, reload, setData } = useLoad(() => admin.openDisputes(), []);
  return (
    <StaffScreen title="Litiges" roles={['support', 'admin']} onRefresh={reload} refreshing={loading && !!data}>
      {() => {
        if (error && !data) return <ErrorState error={error} onRetry={reload} />;
        if (!data) return <Loading />;
        if (!data.length) return <EmptyState icon="checkmark-circle-outline" title="Aucun litige ouvert" />;
        const drop = (id: string) => setData(data.filter((d) => d.orderId !== id));
        return (
          <View>
            <Text variant="footnote" tone="dim">
              « Rembourser » passe la commande en « Remboursée » et ajoute le remboursement à la page Versements ; « Payer » ajoute le versement au vendeur.
            </Text>
            {data.map((d, i) => (
              <Item key={d.orderId} last={i === data.length - 1} testID={`disputes.${d.orderId}`}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {d.listingPhoto ? <Photo photo={d.listingPhoto} id={d.orderId} style={styles.thumb} /> : null}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="headline">{d.listingTitle}</Text>
                    <Text variant="price">{fcfa(d.itemPrice)}</Text>
                    <Meta label="Commande :" value={orderRef(d.orderId)} />
                    <Meta label="Acheteuse :" value={d.buyerUsername} />
                    <Meta label="Vendeuse :" value={d.sellerUsername} />
                  </View>
                </View>
                <Text variant="headline">{disputeLabel(d.reason)}</Text>
                {d.details ? <Text variant="callout">{d.details}</Text> : null}
                {d.photos.length ? (
                  <ScrollView horizontal contentContainerStyle={{ gap: 6 }}>
                    {d.photos.map((p, k) => <Photo key={k} photo={p} id={`${d.orderId}-${k}`} style={styles.photo} />)}
                  </ScrollView>
                ) : null}
                <Text variant="footnote" tone="dim">Ouvert {relative(d.openedAt)}</Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <DecisionButton title="Rembourser l'acheteuse" placeholder="Décision envoyée aux deux parties"
                    onConfirm={async (note) => { await admin.resolveDispute(d.orderId, 'buyer', note); toast('Commande remboursée'); drop(d.orderId); }}
                    testID={`disputes.buyer.${d.orderId}`} />
                  <DecisionButton title="Payer la vendeuse" kind="secondary" placeholder="Décision envoyée aux deux parties"
                    onConfirm={async (note) => { await admin.resolveDispute(d.orderId, 'seller', note); toast('Vente conclue'); drop(d.orderId); }}
                    testID={`disputes.seller.${d.orderId}`} />
                </View>
              </Item>
            ))}
          </View>
        );
      }}
    </StaffScreen>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 56, height: 72, borderRadius: radius.md },
  photo: { width: 96, height: 128, borderRadius: radius.md },
});
