// Versements aux vendeurs et remboursements aux acheteurs : l'argent est sur le solde ReFripe chez le
// prestataire de paiement ; l'équipe l'envoie (tableau de bord Jèko ou SasPay), puis appuie sur « Fait ».
// Le membre est prévenu. Liste remplie par le serveur (migration 20261218000001_settlements.sql).
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { admin } from '@/api/admin';
import type { Settlement } from '@/api/adminTypes';
import { relative } from '@/lib/dates';
import { fcfa } from '@/lib/money';
import { orderRef } from '@/lib/ref';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { EmptyState, ErrorState, Icon, Loading, Photo, Text, useToast } from '@/ui';

import { DecisionButton, Item, Meta, StaffScreen, dateTime } from './common';

/** Prestataire qui a encaissé l'acheteur : le versement part de son solde. */
const PROVIDER_LABEL: Record<string, string> = { jeko: 'Jèko', saspay: 'SasPay', wave: 'Wave', orange_money: 'Orange Money' };

export function SettlementsScreen() {
  const { c } = useTheme();
  const toast = useToast();
  const [done, setDone] = useState(false);
  const { data, error, loading, reload, setData } = useLoad(() => admin.settlements(done), [done]);

  const copy = async (text: string, what: string) => {
    await Clipboard.setStringAsync(text).catch(() => {});
    toast(`${what} copié`);
  };

  return (
    <StaffScreen title="Versements" roles={['support', 'admin']} onRefresh={reload} refreshing={loading && !!data}>
      {() => (
        <View style={{ gap: 12 }}>
          <View style={styles.tabs}>
            {([['À faire', false], ['Faits', true]] as const).map(([label, value]) => (
              <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: done === value }}
                onPress={() => setDone(value)} testID={`settlements.tab.${value ? 'done' : 'due'}`}
                style={[styles.tab, done === value && { borderBottomColor: c.text }]}>
                <Text variant="callout" tone={done === value ? undefined : 'dim'}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {!done ? (
            <Text variant="footnote" tone="dim">
              Envoie l’argent depuis le tableau de bord Jèko ou SasPay (là où le paiement a été reçu) au numéro indiqué, puis appuie sur « Fait » :
              le membre est prévenu. Les ventes ne s’affichent ici qu’une fois terminées (réception confirmée ou 72 h).
            </Text>
          ) : null}
          {(() => {
            if (error && !data) return <ErrorState error={error} onRetry={reload} />;
            if (!data) return <Loading />;
            if (!data.length) {
              return <EmptyState icon="checkmark-circle-outline" title={done ? 'Aucun versement pour l’instant' : 'Rien à envoyer'} />;
            }
            const total = data.reduce((t, x) => t + x.amount, 0);
            return (
              <View>
                {!done ? <Text variant="headline" style={{ marginBottom: 4 }}>{`Total à envoyer : ${fcfa(total)}`}</Text> : null}
                {data.map((x: Settlement, i) => (
                  <Item key={x.id} last={i === data.length - 1} testID={`settlements.${x.id}`}>
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      {x.listingPhoto ? <Photo photo={x.listingPhoto} id={x.orderId} style={styles.thumb} /> : null}
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text variant="footnote" style={{ color: x.kind === 'payout' ? c.money : c.danger, fontFamily: fonts.medium }}>
                          {x.kind === 'payout' ? 'Payer le vendeur' : 'Rembourser l’acheteur'}
                        </Text>
                        <Text variant="title" style={{ fontFamily: fonts.medium }}>{fcfa(x.amount)}</Text>
                        <Text variant="callout">{x.username}</Text>
                        {x.provider ? <Text variant="footnote" tone="dim">{`Payé via ${PROVIDER_LABEL[x.provider] ?? x.provider} : envoyer depuis ce solde`}</Text> : null}
                        <Pressable accessibilityRole="button" accessibilityLabel="Copier le numéro"
                          onPress={() => (x.phone ? void copy(x.phone, 'Numéro') : undefined)}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text variant="callout" style={{ color: x.phone ? c.accentText : c.danger }}>
                            {x.phone || 'Aucun numéro de paiement : écris-lui avant d’envoyer'}
                          </Text>
                          {x.phone ? <Icon name="copy-outline" size={15} color={c.accentText} /> : null}
                        </Pressable>
                      </View>
                    </View>
                    <Meta label="Article :" value={x.listingTitle} />
                    <Meta label="Commande :" value={orderRef(x.orderId)} />
                    {done ? (
                      <>
                        <Meta label="Fait le :" value={x.doneAt ? dateTime(x.doneAt) : ''} />
                        {x.reference ? <Meta label="Référence :" value={x.reference} /> : null}
                      </>
                    ) : (
                      <>
                        <Text variant="footnote" tone="dim">{`À faire depuis ${relative(x.createdAt)}`}</Text>
                        <DecisionButton title="Fait, l'argent est envoyé" kind="primary" minLength={0}
                          placeholder="Référence de l'opération (facultatif)"
                          onConfirm={async (ref) => {
                            await admin.settlementDone(x.id, ref.trim());
                            toast(x.kind === 'payout' ? 'Vendeur prévenu' : 'Acheteur prévenu');
                            setData(data.filter((y) => y.id !== x.id));
                          }}
                          testID={`settlements.done.${x.id}`} />
                      </>
                    )}
                  </Item>
                ))}
              </View>
            );
          })()}
        </View>
      )}
    </StaffScreen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 20 },
  tab: { paddingVertical: 8, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  thumb: { width: 56, height: 72, borderRadius: radius.md },
});
