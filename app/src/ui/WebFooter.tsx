// Web footer: apps to download, social accounts, then legal links (privacy, cookies, terms, guide).
import { useRouter, type Href } from 'expo-router';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { openAssistant } from '@/features/assistant/assistantBus';
import { APP_LINKS, SOCIAL_LINKS } from '@/content/links';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';

import { Icon } from './Icon';
import { Text } from './Text';
import { useWebLayout } from './TopNav';
import { Wordmark } from './Wordmark';

/** Link columns, as on the big marketplaces, for our context. */
const COLUMNS: { title: string; links: { label: string; href: Href }[] }[] = [
  { title: 'ReFripe', links: [
    { label: 'À propos de ReFripe', href: '/a-propos' },
    { label: 'La seconde main, c’est durable', href: '/a-propos#la-seconde-main-c-est-durable' as Href },
    { label: 'Nous contacter', href: '/a-propos#contact' as Href },
  ] },
  { title: 'Découvrir', links: [
    { label: 'Comment ça marche ?', href: '/comment-ca-marche' },
    { label: 'Applications mobiles', href: '/a-propos#applications-mobiles' as Href },
    { label: 'Vendre un article', href: '/vendre' },
  ] },
  { title: 'Aide', links: [
    { label: 'Centre d’aide', href: '/aide' },
    { label: 'Poser une question', href: '/assistant' as Href },
    { label: 'Acheter', href: '/aide#acheter' as Href },
    { label: 'Vendre', href: '/aide#vendre' as Href },
    { label: 'Paiement et livraison', href: '/aide#paiement-et-livraison' as Href },
    { label: 'Confiance et sécurité', href: '/aide#confiance-et-securite' as Href },
    { label: 'support@refripe.ci', href: 'mailto:support@refripe.ci' as Href },
    { label: 'contact@refripe.ci', href: 'mailto:contact@refripe.ci' as Href },
  ] },
];

const LEGAL: { label: string; href: Href }[] = [
  { label: 'Protection de la vie privée', href: '/confidentialite' },
  { label: 'Politique de cookies', href: '/cookies' },
  { label: 'Paramètres des cookies', href: '/cookies#parametres' as Href },
  { label: "Conditions d'utilisation", href: '/cgu' },
  { label: 'Notre plateforme', href: '/comment-ca-marche' },
];

/**
 * `inset`: the parent's side padding, cancelled so the footer spans the full width.
 * `after`: the parent's bottom padding, cancelled so the footer ends the page (no band under it).
 */
export function WebFooter({ inset, after = space.xxl }: { inset?: number; after?: number }) {
  const { c } = useTheme();
  const router = useRouter();
  const { wide, gutter } = useWebLayout();
  if (Platform.OS !== 'web') return null;
  // Default: inside a <Screen wide> (padding = gutter on large screens, space.gutter on phones).
  inset = inset ?? (wide ? gutter : space.gutter);
  const open = (url: string) => { if (url) void Linking.openURL(url); };
  const socials = SOCIAL_LINKS.filter((x) => x.url);
  return (
    <View testID="web.footer" accessibilityRole={'contentinfo' as never} style={[styles.foot, inset ? { marginHorizontal: -inset, width: 'auto' } : null, after ? { marginBottom: -after } : null, { borderTopColor: c.line, backgroundColor: c.paperDim, paddingHorizontal: wide ? gutter : 16 }]}>
      <View style={[styles.top, !wide && { flexDirection: 'column', gap: 28 }]}>
        <View style={{ gap: 8, maxWidth: 300 }}>
          <Wordmark size={24} />
          <Text variant="callout" tone="dim">La fripe en ligne, entre particuliers, à Abidjan. Paiement protégé jusqu&apos;à la réception.</Text>
        </View>

        {COLUMNS.map((col) => (
          <View key={col.title} style={{ gap: 10, minWidth: 170 }}>
            <Text variant="headline" style={{ fontFamily: fonts.regular, color: c.textDim }}>{col.title}</Text>
            {col.links.map((l) => (
              <Pressable key={l.label} accessibilityRole="link" onPress={() => (String(l.href).startsWith('mailto:') ? open(String(l.href)) : router.push(l.href))}>
                {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
                  <Text variant="callout" tone="dim" style={hovered ? { textDecorationLine: 'underline', color: c.text } : undefined}>{l.label}</Text>
                )}
              </Pressable>
            ))}
          </View>
        ))}
      </View>

      <View style={[styles.second, { borderTopColor: c.line }, !wide && { flexDirection: 'column', gap: 24 }]}>
        <View style={{ gap: 12 }}>
          <Text variant="subheadline" style={{ fontFamily: fonts.medium }}>Télécharge l&apos;app</Text>
          <View style={styles.stores}>
            {APP_LINKS.map((a) => (
              <Pressable key={a.key} testID={`footer.app.${a.key}`} disabled={!a.url} onPress={() => open(a.url)} accessibilityRole="link"
                accessibilityLabel={a.url ? `${a.line1} ${a.store}` : `${a.store}, bientôt disponible`}
                style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.store, { borderColor: c.lineStrong, backgroundColor: hovered && a.url ? c.paper : 'transparent', opacity: a.url ? 1 : 0.75 }]}>
                <Icon name={a.icon} size={22} color={c.text} />
                <View>
                  <Text variant="caption" tone="dim">{a.url ? a.line1 : 'Bientôt sur'}</Text>
                  <Text variant="callout" style={{ fontFamily: fonts.medium, lineHeight: 18 }}>{a.store}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>

        {/* « Une question ? » : ouvre l'assistant (la bulle flottante s'efface quand le pied de page est visible). */}
        <View style={[{ justifyContent: 'flex-end' }, wide && { marginLeft: 'auto', alignItems: 'flex-end' }]}>
          <Pressable testID="footer.assistant" accessibilityRole="button" accessibilityLabel="Une question ? Ouvrir l’assistant" onPress={openAssistant}
            style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => [styles.ask, { backgroundColor: c.accent, opacity: pressed ? 0.85 : 1, transform: [{ scale: hovered ? 1.03 : 1 }] }]}>
            <Icon name="chatbubbles-outline" size={20} color={c.onAccent} />
            <Text variant="callout" style={{ color: c.onAccent, fontFamily: fonts.medium }}>Une question ?</Text>
          </Pressable>
        </View>
        {/* Only the networks that have a page (links.ts); nothing until there is one. */}
        {socials.length ? (
        <View style={{ gap: 12 }}>
          <Text variant="subheadline" style={{ fontFamily: fonts.medium }}>Suis-nous</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {socials.map((s) => (
              <Pressable key={s.key} testID={`footer.social.${s.key}`} disabled={!s.url} onPress={() => open(s.url)} accessibilityRole="link"
                accessibilityLabel={`ReFripe sur ${s.label}`}
                style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.social, { borderColor: c.lineStrong, backgroundColor: hovered && s.url ? c.paper : 'transparent', opacity: s.url ? 1 : 0.75 }]}>
                <Icon name={s.icon} size={20} color={c.text} />
              </Pressable>
            ))}
          </View>
        </View>
        ) : null}
      </View>

      <View style={[styles.bottom, { borderTopColor: c.line }, !wide && { flexDirection: 'column', alignItems: 'flex-start' }]}>
        <Text variant="footnote" tone="dim">© {new Date().getFullYear()} ReFripe</Text>
        <View style={styles.legal}>
          {LEGAL.map((l) => (
            <Pressable key={l.label} accessibilityRole="link" onPress={() => (String(l.href).startsWith('mailto:') ? open(String(l.href)) : router.push(l.href))}>
              {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
                <Text variant="footnote" tone="dim" style={hovered ? { textDecorationLine: 'underline', color: c.text } : undefined}>{l.label}</Text>
              )}
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ask: { height: 46, borderRadius: 23, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  // marginTop auto: on a short page the footer still sits at the bottom of the window (no band under it).
  foot: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 36, paddingBottom: 28, marginTop: 'auto', width: '100%' },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: 32, flexWrap: 'wrap' },
  stores: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  store: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 14, paddingVertical: 8, minWidth: 150 },
  social: { width: 40, height: 40, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  second: { marginTop: 28, paddingTop: 24, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', gap: 32, flexWrap: 'wrap' },
  bottom: { marginTop: 28, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'center' },
  legal: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 8, flexShrink: 1 },
});
