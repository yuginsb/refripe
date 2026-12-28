// OWNER: ACHAT — Profil public d'un membre: dressing et avis. Readable signed out.
import { Stack, useRouter } from 'expo-router';
import { useRouteParams, withRouteRef } from '@/lib/routeRef';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Profile } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { CardGrid } from '@/features/catalog/components/CardGrid';
import { Stars, ratingText } from '@/features/catalog/components/Stars';
import { memberSince, relative } from '@/lib/dates';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Avatar, Button, EmptyState, ErrorState, Icon, Loading, Screen, Text } from '@/ui';
import { shortRef } from '@/lib/ref';

type Tab = 'dressing' | 'avis';

export default withRouteRef('profile', 'id', Membre);

function Membre() {
  const { id } = useRouteParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const { userId, status } = useSession();
  const [tab, setTab] = useState<Tab>('dressing');

  const { data, error, loading, reload } = useLoad(async () => {
    const [profile, listings, reviews, bought] = await Promise.all([
      repo.profile(id), repo.listingsBySeller(id), repo.reviews(id),
      status === 'ready' ? repo.orders('buyer').catch(() => []) : Promise.resolve([]),
    ]);
    const reviewers = await repo.profiles(reviews.map((r) => r.reviewerId)).catch((): Record<string, Profile> => ({}));
    // A finished purchase from this member that has no review yet.
    const toReview = bought.find((o) => o.sellerId === id && o.status === 'COMPLETED' && !reviews.some((r) => r.orderId === o.id)) ?? null;
    return { profile, listings: listings.filter((l) => l.status === 'active' || l.status === 'reserved'), reviews, reviewers, toReview };
  }, [id, status]);

  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorState error={error} onRetry={reload} /></Screen>;
  const { profile: p, listings, reviews, reviewers, toReview } = data;
  const me = userId === p.id;

  const stats = [
    p.reviewCount ? `★ ${ratingText(p.rating)} (${p.reviewCount} avis)` : null,
    `${p.salesCount} vente${p.salesCount > 1 ? 's' : ''}`,
    p.responseTimeMinutes != null ? `réponse ~${p.responseTimeMinutes < 60 ? `${p.responseTimeMinutes} min` : `${Math.round(p.responseTimeMinutes / 60)} h`}` : null,
  ].filter(Boolean).join(', ');

  return (
    <Screen onRefresh={reload} refreshing={loading} edges={[]}>
      <Stack.Screen
        options={{
          title: p.username,
          // Opened from a shared link: no history, offer a way home.
          // (Web: the layout's back arrow always shows and goes home without history.)
          ...(router.canGoBack() || Platform.OS === 'web' ? null : { headerLeft: () => (
            <Pressable onPress={() => router.replace('/')} accessibilityRole="button" accessibilityLabel="Accueil" style={styles.homeBtn}>
              <Icon name="home-outline" size={22} />
            </Pressable>
          ) }),
        }}
      />
      <View style={{ gap: space.lg, paddingTop: space.md }}>
        <View style={styles.head}>
          <Avatar profile={p} size={72} />
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Text variant="title3" numberOfLines={1}>{p.username}</Text>
              {p.verified ? <Icon name="checkmark-circle" size={18} color={c.brandBlue} /> : null}
            </View>
            <Text variant="callout" tone="dim">{[p.district, memberSince(p.memberSince)].filter(Boolean).join(', ')}</Text>
            <Text variant="footnote" tone="dim">{stats}</Text>
          </View>
        </View>
        {!me && toReview ? (
          <Button testID="member.review" title={`Donner votre avis sur ${p.username}`} icon="star-outline"
            onPress={() => router.push({ pathname: '/avis/[orderId]', params: { orderId: shortRef(toReview.id) } })} />
        ) : null}
        {/* No « Écrire » here: a message is always about an article (« Message » on its page). */}

        <View style={[styles.tabs, { borderBottomColor: c.line }]} accessibilityRole="tablist">
          {(['dressing', 'avis'] as Tab[]).map((t) => {
            const on = tab === t;
            const n = t === 'dressing' ? listings.length : reviews.length;
            return (
              <Pressable key={t} testID={`member.tab.${t}`} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(t)}
                style={[styles.tab, { borderBottomColor: on ? c.text : 'transparent' }]}>
                <Text variant="callout" style={{ color: on ? c.text : c.textDim, fontFamily: on ? fonts.semibold : fonts.regular }}>
                  {t === 'dressing' ? 'Dressing' : 'Avis'} {n}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'dressing' ? (
          listings.length ? <CardGrid listings={listings} /> : <EmptyState icon="shirt-outline" title="Rien en vente pour l'instant" />
        ) : reviews.length ? (
          <View style={{ gap: 0 }}>
            {reviews.map((r, i) => (
              <Pressable key={r.id} testID={`member.review.${i}`} accessibilityRole="link"
                onPress={() => reviewers[r.reviewerId] && router.push({ pathname: '/membre/[id]', params: { id: shortRef(r.reviewerId) } })}
                style={[styles.review, i > 0 && { borderTopColor: c.line, borderTopWidth: StyleSheet.hairlineWidth }]}>
                <Avatar profile={reviewers[r.reviewerId]} size={32} />
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text variant="subheadline" style={{ fontFamily: fonts.semibold }} numberOfLines={1}>{reviewers[r.reviewerId]?.username ?? 'Membre'}</Text>
                    <Text variant="footnote" tone="dim">{relative(r.createdAt)}</Text>
                  </View>
                  <Stars rating={r.rating} size={13} />
                  {r.comment ? <Text variant="callout">{r.comment}</Text> : null}
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <EmptyState icon="star-outline" title="Pas encore d'avis" />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tabs: { flexDirection: 'row', gap: 22, borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, marginBottom: -StyleSheet.hairlineWidth },
  homeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  review: { flexDirection: 'row', gap: 12, paddingVertical: 14, borderRadius: radius.sm },
});
