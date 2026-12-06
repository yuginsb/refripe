import { usePathname, useRouter, type Href } from 'expo-router';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

import { AppearanceButton } from './AppearanceButton';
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
  const cols = !wide ? 2 : Math.max(3, Math.min(8, Math.floor((width - 2 * gutter) / 230)));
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

const LINKS: { href: Href; match: (p: string) => boolean; label: string; on: IconName; off: IconName }[] = [
  { href: '/', match: (p) => p === '/' || p.startsWith('/annonce') || p.startsWith('/membre') || p === '/filtres', label: 'Accueil', on: 'home', off: 'home-outline' },
  { href: '/favoris', match: (p) => p.startsWith('/favoris'), label: 'Favoris', on: 'heart', off: 'heart-outline' },
  { href: '/messages', match: (p) => /^\/(messages|conversation|notifications|commande|paiement|offre|litige|avis)/.test(p), label: 'Messages', on: 'chatbubble', off: 'chatbubble-outline' },
  { href: '/profil', match: (p) => /^\/(profil|stats|reglages|modifier-profil|bloques|mes-annonces|achats|ventes)/.test(p), label: 'Profil', on: 'person', off: 'person-outline' },
];

export function TopNav() {
  const { c } = useTheme();
  const router = useRouter();
  const goTab = useGoTab();
  const { gutter, width } = useWebLayout();
  const compact = width < 1100; // icons only, fewer buttons
  const pathname = usePathname();
  const { status } = useSession();
  const signedIn = status === 'ready';
  const ask = useAskSignIn();

  return (
    <View accessibilityRole="header" style={[styles.bar, { backgroundColor: c.paper, borderBottomColor: c.line, paddingHorizontal: gutter }]}>
      <View style={styles.inner}>
        <Pressable accessibilityRole="link" accessibilityLabel="Accueil ReFripe" onPress={() => goTab('/')}>
          <Wordmark size={22} />
        </Pressable>

        {(
          <View style={styles.links}>
            {LINKS.map((l) => {
              const active = l.match(pathname);
              return (
                <Pressable
                  key={l.label}
                  testID={`nav.${l.label.toLowerCase()}`}
                  accessibilityRole="link"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={l.label}
                  onPress={() => goTab(l.href)}
                  style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.link,
                    { backgroundColor: active ? c.accentTint : hovered ? c.paperDim : 'transparent' },
                  ]}>
                  <Icon name={active ? l.on : l.off} size={18} color={active ? c.accentText : c.text} />
                  {compact ? null : (
                    <Text variant="callout" style={{ color: active ? c.accentText : c.text, fontFamily: active ? 'DMSans_600SemiBold' : 'DMSans_500Medium' }}>
                      {l.label}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={styles.right}>
          <AppearanceButton compact testID="nav.appearance" />
          {signedIn ? (
            <Button testID="nav.vendre" title="Vendre" icon="add" small onPress={() => goTab('/vendre')} />
          ) : pathname === '/connexion' ? null : (
            <>
              {compact ? null : <Button testID="nav.how" title="Comment ça marche" kind="ghost" small onPress={() => router.navigate('/comment-ca-marche')} />}
              <Button testID="nav.signin" title="Se connecter" kind="secondary" small onPress={() => ask('login')} />
              <Button testID="nav.vendre" title="Vendre" icon="add" small onPress={() => ask('signup', '/vendre')} />
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.lg },
  inner: { width: '100%', alignSelf: 'center', minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.xl },
  links: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 40, borderRadius: radius.pill },
  right: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
