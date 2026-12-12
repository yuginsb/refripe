import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { admin, type OpenReport, type PendingListing } from '@/api/admin';
import { relative } from '@/lib/dates';
import { fcfa } from '@/lib/money';
import { useLoad } from '@/lib/useLoad';
import { radius } from '@/theme/tokens';
import { Button, Chip, EmptyState, ErrorState, Loading, Photo, Text, useToast } from '@/ui';

import { DecisionButton, Item, Meta, StaffScreen, reportLabel } from './common';

type Tab = 'listings' | 'reports';

export function ModerationScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'reports' ? 'reports' : 'listings');
  const { data, error, loading, reload, setData } = useLoad(
    async () => {
      const [listings, reports] = await Promise.all([admin.pendingListings(), admin.openReports()]);
      return { listings, reports };
    }, [],
  );
  return (
    <StaffScreen title="Modération" roles={['moderateur', 'admin']} onRefresh={reload} refreshing={loading && !!data}>
      {() => {
        if (error && !data) return <ErrorState error={error} onRetry={reload} />;
        if (!data) return <Loading />;
        const dropListing = (id: string) => setData({ ...data, listings: data.listings.filter((l) => l.id !== id),
          reports: data.reports.filter((r) => r.listingId !== id) });
        const dropReport = (id: string) => setData({ ...data, reports: data.reports.filter((r) => r.id !== id) });
        return (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label="Annonces" count={data.listings.length} selected={tab === 'listings'} onPress={() => setTab('listings')} testID="moderation.tab.listings" />
              <Chip label="Signalements" count={data.reports.length} selected={tab === 'reports'} onPress={() => setTab('reports')} testID="moderation.tab.reports" />
            </View>
            {tab === 'listings' ? (
              data.listings.length ? data.listings.map((l, i) => (
                <PendingItem key={l.id} l={l} last={i === data.listings.length - 1} onDone={() => dropListing(l.id)} />
              )) : <EmptyState icon="checkmark-circle-outline" title="Rien à vérifier" />
            ) : (
              data.reports.length ? data.reports.map((r, i) => (
                <ReportItem key={r.id} r={r} last={i === data.reports.length - 1}
                  onDone={() => dropReport(r.id)} onListingRemoved={() => r.listingId && dropListing(r.listingId)} />
              )) : <EmptyState icon="checkmark-circle-outline" title="Aucun signalement ouvert" />
            )}
          </View>
        );
      }}
    </StaffScreen>
  );
}

function PendingItem({ l, last, onDone }: { l: PendingListing; last: boolean; onDone: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const approve = async () => {
    setBusy(true);
    try {
      await admin.reviewListing(l.id, true, '');
      toast('Annonce publiée');
      onDone();
    } catch (e) { toast(e instanceof Error ? e.message : 'Réessaie.'); setBusy(false); }
  };
  return (
    <Item last={last} testID={`moderation.listing.${l.id}`}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {l.photos.map((p, i) => <Photo key={i} photo={p} id={`${l.id}-${i}`} style={styles.photo} />)}
      </ScrollView>
      <Text variant="headline">{l.title}</Text>
      <Text variant="price">{fcfa(l.price)}{l.brand ? `, ${l.brand}` : ''}</Text>
      {l.description ? <Text variant="callout" numberOfLines={4}>{l.description}</Text> : null}
      <Meta label="Motif :" value={l.reason} />
      <Text variant="footnote" tone="dim" onPress={() => router.push({ pathname: '/admin/membres', params: { q: l.sellerUsername } })}>
        Par {l.sellerUsername} ({l.sellerListings} annonce{l.sellerListings > 1 ? 's' : ''}), {relative(l.createdAt)}
      </Text>
      {l.reports.map((r) => (
        <Text key={r.id} variant="footnote" tone="danger">
          {reportLabel(r.reason)}{r.details ? ` : ${r.details}` : ''}
        </Text>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button title="Publier" small onPress={approve} loading={busy} testID={`moderation.approve.${l.id}`} />
        <DecisionButton title="Retirer" kind="danger" placeholder="Motif envoyé à la vendeuse"
          onConfirm={async (reason) => { await admin.reviewListing(l.id, false, reason); toast('Annonce retirée'); onDone(); }}
          testID={`moderation.hide.${l.id}`} />
      </View>
    </Item>
  );
}

function ReportItem({ r, last, onDone, onListingRemoved }: {
  r: OpenReport; last: boolean; onDone: () => void; onListingRemoved: () => void;
}) {
  const toast = useToast();
  const router = useRouter();
  const close = async (actionTaken: boolean) => {
    try {
      await admin.closeReport(r.id, actionTaken, '');
      toast(actionTaken ? 'Signalement traité' : 'Signalement classé');
      onDone();
    } catch (e) { toast(e instanceof Error ? e.message : 'Réessaie.'); }
  };
  return (
    <Item last={last} testID={`moderation.report.${r.id}`}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {r.listingPhoto ? <Photo photo={r.listingPhoto} id={r.id} style={styles.thumb} /> : null}
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="headline">{reportLabel(r.reason)}</Text>
          {r.listingTitle ? <Meta label="Annonce :" value={r.listingTitle} /> : null}
          {r.userUsername ? <Meta label="Membre :" value={r.userUsername} /> : null}
          {r.details ? <Text variant="callout">{r.details}</Text> : null}
          <Text variant="footnote" tone="dim">
            Par {r.reporterUsername}, {relative(r.createdAt)}
            {r.sameTargetReports > 1 ? `. ${r.sameTargetReports} signalements sur la même cible` : ''}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {r.listingId && r.listingActive ? (
          <DecisionButton title="Retirer l'annonce" kind="danger" placeholder="Motif envoyé à la vendeuse"
            onConfirm={async (reason) => {
              await admin.reviewListing(r.listingId as string, false, reason);
              toast('Annonce retirée');
              onListingRemoved();
            }} testID={`moderation.report.hide.${r.id}`} />
        ) : null}
        {r.userUsername ? (
          <Button title="Voir le membre" kind="secondary" small
            onPress={() => router.push({ pathname: '/admin/membres', params: { q: r.userUsername as string } })} />
        ) : null}
        <Button title="Traité" kind="secondary" small onPress={() => close(true)} />
        <Button title="Classer" kind="ghost" small onPress={() => close(false)} testID={`moderation.report.dismiss.${r.id}`} />
      </View>
    </Item>
  );
}

const styles = StyleSheet.create({
  photo: { width: 96, height: 128, borderRadius: radius.md },
  thumb: { width: 56, height: 72, borderRadius: radius.md },
});
