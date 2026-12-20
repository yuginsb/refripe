// Site : la bulle « Une question ? » en bas à droite.
// Grand écran : elle ouvre l'assistant dans un panneau, sur toutes les pages sauf celles qui ont déjà
// une zone de saisie en bas (discussion, paiement) et l'espace équipe.
// Téléphone : seulement sur les pages d'information (ailleurs elle cacherait les boutons des annonces) ;
// elle ouvre /assistant, aussi accessible par Profil > Aide et le pied de page.
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Icon, Text, useWideWeb } from '@/ui';

import { AssistantChat } from './AssistantChat';
import { onOpenAssistant } from './assistantBus';

const HIDDEN_WIDE = /^\/(conversation|paiement|admin|assistant|connexion|offre|litige)(\/|$)/;
const SHOWN_NARROW = /^\/(aide|comment-ca-marche|a-propos)$/;

export function AssistantLauncher() {
  const { c, dark } = useTheme();
  const wide = useWideWeb();
  const router = useRouter();
  const pathname = usePathname() || '/';
  const [openWanted, setOpen] = useState(false);
  const open = openWanted && wide;

  // Le pied de page a son propre bouton « Une question ? » : il ouvre ce panneau (ou /assistant).
  useEffect(() => onOpenAssistant(() => (wide ? setOpen(true) : router.push('/assistant'))), [wide, router]);

  // Quand le pied de page est à l'écran, la bulle flottante s'efface : son bouton y est déjà.
  // null = pas encore regardé (au chargement) : la bulle attend la première vérification, sinon elle
  // apparaît un instant à côté du bouton du pied de page.
  const [footerVisible, setFooterVisible] = useState<boolean | null>(null);
  // (Le site garde en mémoire les pages déjà visitées, cachées : on ne compte qu'un pied de page affiché.)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const check = () => {
      const seen = Array.from(document.querySelectorAll('[data-testid="web.footer"]')).some((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.top < window.innerHeight - 40 && r.bottom > 0;
      });
      setFooterVisible((v) => (v === seen ? v : seen));
    };
    const first = requestAnimationFrame(check);
    const t = setInterval(check, 150);
    window.addEventListener('scroll', check, true);
    window.addEventListener('resize', check);
    return () => { cancelAnimationFrame(first); clearInterval(t); window.removeEventListener('scroll', check, true); window.removeEventListener('resize', check); };
  }, [pathname]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (wide ? HIDDEN_WIDE.test(pathname) : !SHOWN_NARROW.test(pathname)) return null;

  const shadow = { boxShadow: dark ? '0 10px 30px rgba(0,0,0,0.55)' : '0 10px 30px rgba(28,43,36,0.18)' } as object;
  return (
    <View pointerEvents="box-none" style={[styles.layer, { bottom: wide ? 24 : 20, right: wide ? 24 : 14 }]}>
      {open ? (
        <View style={[styles.panel, shadow, { backgroundColor: c.card, borderColor: c.line }]} accessibilityRole="dialog" accessibilityLabel="Assistant ReFripe">
          <View style={[styles.head, { borderBottomColor: c.line }]}>
            <View style={[styles.avatar, { backgroundColor: c.accent }]}>
              <Icon name="chatbubbles-outline" size={17} color={c.onAccent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="headline">Assistant ReFripe</Text>
              <Text variant="footnote" tone="dim">Réponses aux questions fréquentes</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={() => setOpen(false)} hitSlop={8} testID="assistant.close">
              <Icon name="close" size={20} color={c.textDim} />
            </Pressable>
          </View>
          <AssistantChat onNavigate={() => setOpen(false)} />
        </View>
      ) : null}
      {footerVisible !== false && !open ? null : (
      <Pressable accessibilityRole="button" accessibilityLabel={open ? "Fermer l'assistant" : 'Une question ? Ouvrir l’assistant'}
        onPress={() => (wide ? setOpen((o) => !o) : router.push('/assistant'))} testID="assistant.open"
        style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
          styles.fab, shadow, { backgroundColor: c.accent, opacity: pressed ? 0.85 : 1, transform: [{ scale: hovered ? 1.04 : 1 }] },
          !wide || open ? styles.round : null,
        ]}>
        <Icon name={open ? 'close' : 'chatbubbles-outline'} size={22} color={c.onAccent} />
        {wide && !open ? <Text variant="callout" style={{ color: c.onAccent, fontFamily: fonts.medium }}>Une question ?</Text> : null}
      </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'fixed' as 'absolute', alignItems: 'flex-end', gap: 12, zIndex: 50 },
  panel: { width: 380, height: 560, maxHeight: '80vh' as unknown as number, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  fab: { height: 50, borderRadius: 25, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: 50, paddingHorizontal: 0, justifyContent: 'center' },
});
