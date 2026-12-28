import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Listing } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { WEB_URL } from '@/lib/config';
import { memberSince } from '@/lib/dates';
import { PRELAUNCH } from '@/lib/prelaunch';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Avatar, Button, Group, Icon, Photo, Row, Screen, Text, useToast } from '@/ui';

import { shareLink } from '../selling/share';
import { rating1, responseTime } from './constants';
import { listingSlug, shortRef } from '@/lib/ref';

export function ProfileScreen() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { profile, config } = useSession();
  const [listings, setListings] = useState<Listing[] | null>(null);

  useFocusEffect(useCallback(() => {
    let alive = true;
    repo.myListings().then((l) => { if (alive) setListings(l); }).catch(() => { if (alive) setListings([]); });
    return () => { alive = false; };
  }, []));

  if (!profile) return <Screen><View /></Screen>;

  const stats = [
    profile.reviewCount > 0 ? `★ ${rating1(profile.rating)} (${profile.reviewCount} avis)` : 'Pas encore d\'avis',
    `${profile.salesCount} vente${profile.salesCount > 1 ? 's' : ''}`,
    responseTime(profile.responseTimeMinutes) ? `répond en ${responseTime(profile.responseTimeMinutes)}` : null,
  ].filter(Boolean).join(', ');

  const share = async () => {
    try {
      const r = await shareLink(`${WEB_URL}/membre/${shortRef(profile.id)}`, `Mon dressing ReFripe : ${profile.username}`);
      if (r === 'copied') toast('Lien copié');
    } catch { toast('Partage impossible'); }
  };
  const active = (listings ?? []).filter((l) => l.status === 'active');

  return (
    <Screen>
      <View style={styles.top}>
        <Text variant="title" style={{ flex: 1 }}>Profil</Text>
        <Pressable testID="profile.settings" accessibilityRole="button" accessibilityLabel="Réglages"
          onPress={() => router.push('/reglages')} hitSlop={6} style={styles.iconBtn}>
          <Icon name="settings-outline" size={24} />
        </Pressable>
      </View>

      <View style={{ gap: space.xl }}>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Avatar profile={profile} size={72} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text variant="title3" numberOfLines={1} style={{ flexShrink: 1 }}>{profile.username}</Text>
              {profile.verified ? (
                <View accessible accessibilityLabel="Profil vérifié"><Icon name="checkmark-circle" size={18} color={c.brandBlue} /></View>
              ) : null}
            </View>
            <Text variant="callout" tone="dim">{profile.district}, {memberSince(profile.memberSince)}</Text>
          </View>
        </View>
        <Text variant="callout" testID="profile.summary">{stats}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Modifier" kind="secondary" icon="create-outline" onPress={() => router.push('/modifier-profil')} style={{ flex: 1 }} testID="profile.edit" />
          <Button title="Partager" kind="secondary" icon="share-outline" onPress={share} style={{ flex: 1 }} testID="profile.share" />
        </View>

        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text variant="headline" style={{ flex: 1 }}>Mon dressing{active.length ? ` (${active.length})` : ''}</Text>
            {listings?.length ? (
              <Pressable accessibilityRole="button" onPress={() => router.push('/mes-annonces')} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }} testID="profile.dressing">
                <Text variant="callout" tone="blue">Tout voir</Text>
              </Pressable>
            ) : null}
          </View>
          {listings && listings.length === 0 ? (
            <View style={[styles.emptyDressing, { backgroundColor: c.paperDim }]}>
              <Text variant="callout" tone="dim" style={{ flex: 1 }}>Rien en vente pour l’instant</Text>
              <Button title="Vendre" small onPress={() => router.push('/vendre')} />
            </View>
          ) : (
            <View style={styles.dressing}>
              {[0, 1, 2].map((i) => {
                const l = listings?.[i];
                return (
                  <Pressable key={i} disabled={!l} accessibilityRole={l ? 'button' : undefined} accessibilityLabel={l?.title}
                    onPress={() => l && router.push({ pathname: '/annonce/[id]', params: { id: listingSlug(l) } })} style={{ flex: 1 }}>
                    <Photo photo={l?.photos[0]} id={l?.id ?? `p${i}`} style={styles.dressingPhoto} />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        <Group title="Mon activité">
          <Row testID="profile.purchases" icon="bag-handle-outline" title="Mes achats" onPress={() => router.push('/achats')} />
          <Row testID="profile.sales" icon="cash-outline" title="Mes ventes" onPress={() => router.push('/ventes')} />
          <Row testID="profile.stats" icon="stats-chart-outline" title="Statistiques" onPress={() => router.push('/stats')} />
          {PRELAUNCH && !config?.referral.enabled ? null : (
            <Row testID="profile.referral" icon="gift-outline" title="Parrainage" subtitle="Invitez vos proches" onPress={() => router.push('/parrainage')} />
          )}
          <Row testID="profile.help" icon="chatbubbles-outline" title="Aide" subtitle="Assistant, questions fréquentes" onPress={() => router.push('/assistant')} last />
        </Group>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', minHeight: 52, marginBottom: space.sm },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  dressing: { flexDirection: 'row', gap: 8 },
  dressingPhoto: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.lg },
  emptyDressing: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.lg },
});
