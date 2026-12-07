// Web home banner: four slides that rotate (pause on hover), clothes-rack illustration on the right.
// Always on a navy ground, whatever the theme, like the web mock-up.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { fonts, radius } from '@/theme/tokens';
import { Hanger, Icon, Text, useWebLayout } from '@/ui';

import { HeroArt } from './HeroArt';

export type HeroAction = 'shop' | 'sell' | 'how' | 'new';
type Slide = { eyebrow: string; before: string; hot: string; after?: string; sub: string; cta: string; action: HeroAction };

const SLIDES: Slide[] = [
  { eyebrow: 'Mode durable, style unique', before: 'Donne une seconde vie à tes ', hot: 'vêtements\u00a0!', sub: 'Achète, vends, fais tourner la fripe avec ReFripe.', cta: 'Explorer la boutique', action: 'shop' },
  { eyebrow: 'Vide ton dressing', before: 'Ce que tu ne portes plus ', hot: 'vaut de l’argent.', sub: 'Quelques photos, un prix, et tu es payée par Wave ou Orange Money.', cta: 'Vendre un article', action: 'sell' },
  { eyebrow: 'Achat protégé', before: 'Ton argent reste bloqué ', hot: 'jusqu’à la réception.', sub: 'La vendeuse est payée seulement quand tu as l’article en main.', cta: 'Comment ça marche', action: 'how' },
  { eyebrow: 'Abidjan et Dakar', before: 'Des pièces uniques ', hot: 'près de chez toi.', sub: 'Point relais, main propre ou Yango : tu choisis.', cta: 'Voir les nouveautés', action: 'new' },
];

const NAVY = '#0E1A38';
const INK = '#F2F5FA';
const DIM = '#B7C2D8';
const ORANGE = '#EA580C';
const HOT = '#FF6A2B';
const TEAL = '#2CC7B9';

export function WebHero({ onAction }: { onAction: (a: HeroAction) => void }) {
  const { wide, width } = useWebLayout();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return undefined;
    const t = setTimeout(() => setI((x) => (x + 1) % SLIDES.length), 7000);
    return () => clearTimeout(t);
  }, [i, paused]);
  const s = SLIDES[i];
  const big = width >= 1200;
  const roomy = width >= 1100;

  return (
    <Pressable
      accessibilityRole="none"
      onHoverIn={() => setPaused(true)}
      onHoverOut={() => setPaused(false)}
      style={[styles.card, { minHeight: wide ? 300 : undefined }]}
      testID="home.hero">
      <View style={[styles.text, wide ? { paddingVertical: 40, paddingLeft: 40 } : { padding: 22 }]}>
        <View style={styles.row}>
          {roomy ? (
            <View style={styles.mark}>
              <Hanger size={64} color={INK} />
              <View style={styles.leaf}><Icon name="leaf" size={26} color={TEAL} /></View>
            </View>
          ) : null}
          <View style={{ flex: 1, gap: 10 }}>
            <View style={styles.eyebrow}>
              <Text variant="callout" style={{ color: TEAL, fontFamily: fonts.semibold }}>{s.eyebrow}</Text>
              <View style={[styles.line, { backgroundColor: TEAL }]} />
            </View>
            <Text accessibilityRole="header" style={[styles.title, { fontSize: big ? 40 : wide ? 32 : 26, lineHeight: big ? 50 : wide ? 40 : 33 }]}>
              {s.before}<Text style={[styles.title, { color: HOT, fontSize: big ? 40 : wide ? 32 : 26, lineHeight: big ? 50 : wide ? 40 : 33 }]}>{s.hot}</Text>
            </Text>
            <Text style={[styles.sub, { fontSize: wide ? 18 : 15 }]}>{s.sub}</Text>
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              <Pressable testID="home.hero.cta" accessibilityRole="button" onPress={() => onAction(s.action)}
                style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => [styles.cta, { opacity: pressed ? 0.85 : 1, transform: [{ translateY: hovered ? -1 : 0 }] }]}>
                <Text style={styles.ctaText}>{s.cta}</Text>
                <Icon name="chevron-forward" size={18} color="#fff" />
              </Pressable>
            </View>
          </View>
        </View>
        <View style={[styles.dots, wide && { marginLeft: 0 }]} accessibilityRole="tablist">
          {SLIDES.map((x, k) => (
            <Pressable key={k} accessibilityRole="tab" accessibilityLabel={`Bannière ${k + 1} sur ${SLIDES.length}`} accessibilityState={{ selected: k === i }}
              onPress={() => setI(k)} hitSlop={8} style={[styles.dot, { backgroundColor: k === i ? ORANGE : 'rgba(255,255,255,0.28)', width: k === i ? 22 : 9 }]} />
          ))}
        </View>
      </View>
      {wide ? (
        <View style={[styles.art, !roomy && { flex: 0.75 }, { maxHeight: 340 }]}>
          <HeroArt variant={i} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: NAVY, borderRadius: radius.xl + 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', flexDirection: 'row', marginTop: 18, cursor: 'auto' } as object,
  text: { flex: 1, justifyContent: 'space-between', gap: 22, minWidth: 0 },
  row: { flexDirection: 'row', gap: 22, alignItems: 'flex-start' },
  mark: { width: 76, paddingTop: 48 },
  leaf: { position: 'absolute', left: 34, top: 76 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { height: 1.5, width: 90, opacity: 0.7 },
  title: { color: INK, fontFamily: fonts.bold },
  sub: { color: DIM, fontFamily: fonts.regular, lineHeight: 26 },
  cta: { backgroundColor: ORANGE, borderRadius: radius.lg + 2, minHeight: 50, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 10, shadowColor: ORANGE, shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  ctaText: { color: '#fff', fontFamily: fonts.semibold, fontSize: 16 },
  dots: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dot: { height: 9, borderRadius: 5 },
  art: { flex: 1.05, minWidth: 0, alignSelf: 'stretch' },
});
