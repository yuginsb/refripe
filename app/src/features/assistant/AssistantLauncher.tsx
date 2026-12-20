// Site : la bulle « Une question ? » en bas à droite, à la même place sur toutes les pages (sauf la page
// de l'assistant). Grand écran : elle ouvre l'assistant dans un panneau ; téléphone : la page /assistant.
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Icon, Text, useWideWeb } from '@/ui';

import { AssistantChat } from './AssistantChat';

// Partout, à la même place, sauf sur la page de l'assistant lui-même.
const HIDDEN = /^\/assistant(\/|$)/;

export function AssistantLauncher() {
  const { c, dark } = useTheme();
  const wide = useWideWeb();
  const router = useRouter();
  const pathname = usePathname() || '/';
  const [openWanted, setOpen] = useState(false);
  const open = openWanted && wide;

  // Une barre de boutons collée en bas (Acheter, Payer, saisie d'un message…) : la bulle se pose
  // juste au-dessus, pour ne jamais la cacher. Sinon, sa place habituelle.
  const base = wide ? 40 : 28;
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const check = () => {
      let top = Infinity;
      // Barre de boutons d'une page, ou barre d'onglets du téléphone (Accueil, Favoris, Vendre…).
      const bars: Element[] = Array.from(document.querySelectorAll('[data-testid="screen.bottom"]'));
      document.querySelectorAll('[data-testid^="tab."]').forEach((t) => { if (t.parentElement) bars.push(t.parentElement); });
      bars.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.bottom >= window.innerHeight - 2) top = Math.min(top, r.top);
      });
      const next = top === Infinity ? 0 : Math.max(0, Math.round(window.innerHeight - top + 12));
      setLift((v) => (v === next ? v : next));
    };
    const first = requestAnimationFrame(check);
    const t = setInterval(check, 300);
    window.addEventListener('resize', check);
    return () => { cancelAnimationFrame(first); clearInterval(t); window.removeEventListener('resize', check); };
  }, [pathname]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (HIDDEN.test(pathname)) return null;

  const shadow = { boxShadow: dark ? '0 10px 30px rgba(0,0,0,0.55)' : '0 10px 30px rgba(28,43,36,0.18)' } as object;
  return (
    <View pointerEvents="box-none" style={[styles.layer, { bottom: Math.max(base, lift), right: wide ? 24 : 14 }]}>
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
      <Pressable accessibilityRole="button" accessibilityLabel={open ? "Fermer l'assistant" : 'Une question ? Ouvrir l’assistant'}
        onPress={() => (wide ? setOpen((o) => !o) : router.push('/assistant'))} testID="assistant.open"
        style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
          styles.fab, shadow, { backgroundColor: c.accent, opacity: pressed ? 0.85 : 1, transform: [{ scale: hovered ? 1.04 : 1 }] },
          !wide || open ? styles.round : null,
        ]}>
        <Icon name={open ? 'close' : 'chatbubbles-outline'} size={22} color={c.onAccent} />
        {wide && !open ? <Text variant="callout" style={{ color: c.onAccent, fontFamily: fonts.medium }}>Une question ?</Text> : null}
      </Pressable>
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
