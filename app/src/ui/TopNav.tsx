import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { requestNewSale } from '@/features/selling/newSale';

import { repo } from '@/api';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { useTheme } from '@/theme/ThemeProvider';
import { filterStore, useFilters } from '@/features/catalog/filters';
import { fonts, radius, space } from '@/theme/tokens';

import { AppearanceButton } from './AppearanceButton';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { Wordmark } from './Wordmark';

/** Web on a large screen (tablet, laptop): top navigation bar instead of the bottom tab bar. */
export function useWideWeb(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= 768;
}

/**
 * Web pages use the whole window width. Side margin grows with the screen; the catalogue
 * gets as many ~230 px columns as fit (2 on phones, up to 8 on very large screens).
 */
export function useWebLayout() {
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= 768;
  const gutter = !wide ? space.gutter : width >= 1600 ? 56 : width >= 1200 ? 40 : 28;
  const cols = !wide ? 2 : Math.max(3, Math.min(8, Math.floor((width - 2 * gutter) / 285)));
  return { wide, gutter, cols, width };
}

/**
 * Jump to a tab from anywhere. From a screen stacked above the tabs (annonce, membre, commande…),
 * a plain navigate() only pops back to the last tab — so close the stacked screens first.
 */
function useGoTab() {
  const router = useRouter();
  return (href: Href) => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate(href);
  };
}

type IconLink = { href: Href; label: string; icon: IconName; iconOn: IconName; match: (p: string) => boolean; testID: string };
const ICONS: IconLink[] = [
  { href: '/notifications', label: 'Notifications', icon: 'notifications-outline', iconOn: 'notifications', match: (p) => p.startsWith('/notifications'), testID: 'nav.notifications' },
  { href: '/messages', label: 'Messages', icon: 'chatbubble-outline', iconOn: 'chatbubble', match: (p) => /^\/(messages|conversation|offre|litige)/.test(p), testID: 'nav.messages' },
  { href: '/favoris', label: 'Favoris', icon: 'heart-outline', iconOn: 'heart', match: (p) => p.startsWith('/favoris'), testID: 'nav.favoris' },
  { href: '/achats', label: 'Mes achats', icon: 'bag-handle-outline', iconOn: 'bag-handle', match: (p) => /^\/(achats|commande|paiement)/.test(p), testID: 'nav.achats' },
];

/**
 * Web header (large screens): logo, the search field in the middle, then icon shortcuts,
 * profile and « Vendre ». Visitors without an account see « Se connecter » instead.
 */
export function TopNav() {
  const { c } = useTheme();
  const router = useRouter();
  const goTab = useGoTab();
  const { gutter, width } = useWebLayout();
  const compact = width < 1100;
  const pathname = usePathname();
  const { status, profile } = useSession();
  const signedIn = status === 'ready';
  const ask = useAskSignIn();
  const filters = useFilters();

  // Search lives in the header: typing filters the catalogue (and brings you back to it).
  const [text, setText] = useState(filters.query);
  useEffect(() => { setText((t) => (t.trim() === filters.query.trim() ? t : filters.query)); }, [filters.query]);
  useEffect(() => {
    if (text === filters.query) return undefined;
    const t = setTimeout(() => {
      filterStore.patch({ query: text });
      if (text.trim() && pathname !== '/') goTab('/');
    }, 300);
    return () => clearTimeout(t);
  }, [text, filters.query, pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Red dot on the bell when something is unread.
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    if (!signedIn) { setUnread(false); return undefined; }
    let alive = true;
    repo.notifications().then((n) => { if (alive) setUnread(n.some((x) => !x.read)); }).catch(() => {});
    return () => { alive = false; };
  }, [signedIn, pathname]);

  const iconBtn = (l: IconLink) => {
    const active = l.match(pathname);
    return (
      <Pressable
        key={l.testID}
        testID={l.testID}
        accessibilityRole="link"
        accessibilityLabel={l.href === '/notifications' && unread ? 'Notifications, nouvelles' : l.label}
        accessibilityState={{ selected: active }}
        onPress={() => (signedIn ? goTab(l.href) : l.href === '/favoris' ? goTab(l.href) : ask('login', String(l.href)))}
        style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.iconBtn, { backgroundColor: active ? c.accentTint : hovered ? c.paperDim : 'transparent' }]}>
        <Icon name={active ? l.iconOn : l.icon} size={24} color={active ? c.accentText : c.text} />
        {l.href === '/notifications' && unread ? <View style={[styles.dot, { backgroundColor: c.danger, borderColor: c.paper }]} /> : null}
      </Pressable>
    );
  };

  return (
    <View accessibilityRole="header" style={[styles.bar, { backgroundColor: c.paper, borderBottomColor: c.line, paddingHorizontal: gutter }]}>
      <View style={styles.inner}>
        <Pressable accessibilityRole="link" accessibilityLabel="Accueil ReFripe" onPress={() => { filterStore.clear(true); setText(''); goTab('/'); }}>
          <Wordmark size={compact ? 28 : 34} />
        </Pressable>

        <View style={styles.searchWrap}>
          <View style={[styles.search, { backgroundColor: c.paperDim, borderColor: c.line }]}>
            <Icon name="search" size={22} color={c.textDim} />
            <TextInput
              testID="nav.search"
              value={text}
              onChangeText={setText}
              onSubmitEditing={() => { filterStore.patch({ query: text }); goTab('/'); }}
              placeholder="Rechercher un article..."
              placeholderTextColor={c.textDim}
              returnKeyType="search"
              autoCorrect={false}
              accessibilityLabel="Rechercher un article"
              style={[styles.searchInput, { color: c.text, fontFamily: fonts.regular }]}
            />
            {text ? (
              <Pressable onPress={() => { setText(''); filterStore.patch({ query: '' }); }} accessibilityRole="button" accessibilityLabel="Effacer la recherche" hitSlop={8}>
                <Icon name="close-circle" size={20} color={c.textDim} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.right}>
          <View style={{ marginRight: 8 }}>
            <Button testID="nav.vendre" title="Vendre" icon="add" small onPress={() => { if (!signedIn) { ask('signup', '/vendre'); return; } requestNewSale(); goTab('/vendre'); }} />
          </View>
          {signedIn ? ICONS.map(iconBtn) : iconBtn(ICONS[2])}
          {compact ? null : <AppearanceButton compact testID="nav.appearance" />}
          {signedIn ? (
            <Pressable testID="nav.profil" accessibilityRole="link" accessibilityLabel="Profil" onPress={() => goTab('/profil')}
              style={[styles.avatar, pathname.startsWith('/profil') && { borderColor: c.accent }]}>
              <Avatar profile={profile} size={34} />
            </Pressable>
          ) : pathname === '/connexion' ? null : (
            <Button testID="nav.signin" title="Se connecter" kind="secondary" small onPress={() => ask('login')} />
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.lg },
  inner: { width: '100%', alignSelf: 'center', minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: space.xl },
  searchWrap: { flex: 1, alignItems: 'center' },
  search: { width: '100%', maxWidth: 680, minHeight: 52, borderRadius: radius.control + 2, borderWidth: 1, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12 },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 12, outlineStyle: 'none' } as object,
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 9, right: 10, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  avatar: { borderRadius: 20, borderWidth: 2, borderColor: 'transparent', marginHorizontal: 4 },
});
