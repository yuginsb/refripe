// Web home banner: four slides that rotate (pause on hover), clothes-rack illustration on the right.
// Always on a navy ground, whatever the theme, like the web mock-up.
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { Icon, Text, useWebLayout } from '@/ui';

import { HeroFade } from './HeroFade';
import { HeroMark } from './HeroMark';

// The clothes rack of the web mock-up, used as is (arcs in ReFripe blue).
const RACK = require('../../../assets/web/hero-rack.webp');
// Same photo with the navy background replaced by the light one, for the day theme.
const RACK_LIGHT = require('../../../assets/web/hero-rack-light.webp');

export type HeroAction = 'shop' | 'sell' | 'how' | 'new';
type Slide = { eyebrow: string; before: string; hot: string; sub: string; brand?: boolean; cta: string; action: HeroAction };

const SLIDES: Slide[] = [
  { eyebrow: 'Mode durable, style unique', before: 'Donne une seconde vie à tes ', hot: 'vêtements\u00a0!', sub: 'Achète, vends, recycle avec ', brand: true, cta: 'Explorer la boutique', action: 'shop' },
  { eyebrow: 'Vide ton dressing', before: 'Tes vêtements dorment\u00a0? ', hot: 'Vends-les.', sub: 'Quelques photos, un prix, paiement par Wave ou Orange Money.', cta: 'Vendre un article', action: 'sell' },
  { eyebrow: 'Achat protégé', before: 'Paie en toute ', hot: 'sérénité.', sub: 'Ton argent reste bloqué jusqu’à la réception.', cta: 'Comment ça marche', action: 'how' },
  { eyebrow: 'Abidjan et Dakar', before: 'Des pièces uniques ', hot: 'près de chez toi.', sub: 'Point relais, main propre ou Yango.', cta: 'Voir les nouveautés', action: 'new' },
];

/** Night: navy like the photo's background. Day: the light ground of hero-rack-light. */
const NIGHT = { ground: '#0A1A31', ink: '#F2F5FA', dim: '#B7C2D8', blue: '#6EA0FF', border: 'rgba(255,255,255,0.08)' };
const DAY = { ground: '#F3F6FA', ink: '#15161A', dim: '#555B66', blue: '#1F5FD6', border: 'rgba(10,20,40,0.08)' };
const ORANGE = '#EA580C';
const HOT = '#FF6A2B';

export function WebHero({ onAction }: { onAction: (a: HeroAction) => void }) {
  const { wide, width } = useWebLayout();
  const { dark } = useTheme();
  const T = dark ? NIGHT : DAY;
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
  // Banner height grows with very large screens; the photo keeps its proportions.
  const H = big ? Math.round(Math.min(380, Math.max(300, width * 0.19))) : 280;

  return (
    <Pressable
      accessibilityRole="none"
      onHoverIn={() => setPaused(true)}
      onHoverOut={() => setPaused(false)}
      style={[styles.card, { backgroundColor: T.ground, borderColor: T.border }, wide && { height: H }]}
      testID="home.hero">
      <View style={[styles.text, wide ? { paddingTop: 30, paddingBottom: 52, paddingLeft: 36, paddingRight: 8 } : { padding: 22 }]}>
        <View style={styles.row}>
          {roomy ? (
            <View style={styles.mark}>
              <HeroMark size={78} color={T.ink} leaf={T.blue} ground={T.ground} />
            </View>
          ) : null}
          <View style={{ flex: 1, gap: 8 }}>
            <View style={styles.eyebrow}>
              <Text style={{ color: T.blue, fontFamily: fonts.medium, fontSize: 13.5, letterSpacing: 1, textTransform: 'uppercase' }}>{s.eyebrow}</Text>
              {wide ? <View style={[styles.line, { backgroundColor: T.blue }]} /> : null}
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: T.ink, fontSize: big ? 38 : wide ? 30 : 26, lineHeight: big ? 46 : wide ? 37 : 33 }]}>
              {s.before}<Text style={[styles.title, { color: HOT, fontSize: big ? 38 : wide ? 30 : 26, lineHeight: big ? 46 : wide ? 37 : 33 }]}>{s.hot}</Text>
            </Text>
            <Text style={[styles.sub, { color: T.dim, fontSize: wide ? 18 : 15 }]}>
              {s.sub}
              {s.brand ? <Text style={{ fontFamily: fonts.brand }}><Text style={{ color: T.blue, fontFamily: fonts.brand }}>Re</Text><Text style={{ color: HOT, fontFamily: fonts.brand }}>Fripe</Text>.</Text> : null}
            </Text>
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <Pressable testID="home.hero.cta" accessibilityRole="button" onPress={() => onAction(s.action)}
                style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => [styles.cta, { opacity: pressed ? 0.85 : 1, transform: [{ translateY: hovered ? -1 : 0 }] }]}>
                <Text style={styles.ctaText}>{s.cta}</Text>
                <Icon name="chevron-forward" size={18} color="#fff" />
              </Pressable>
            </View>
          </View>
        </View>
        <View style={[styles.dots, wide ? { position: 'absolute', left: 36, bottom: 24 } : { marginTop: 4 }]} accessibilityRole="tablist">
          {SLIDES.map((x, k) => (
            <Pressable key={k} accessibilityRole="tab" accessibilityLabel={`Bannière ${k + 1} sur ${SLIDES.length}`} accessibilityState={{ selected: k === i }}
              onPress={() => setI(k)} hitSlop={8} style={[styles.dot, { backgroundColor: k === i ? ORANGE : dark ? 'rgba(255,255,255,0.28)' : 'rgba(10,20,40,0.2)', width: k === i ? 22 : 9 }]} />
          ))}
        </View>
      </View>
      {wide ? (
        <View style={[styles.art, !roomy && { flex: 0.75 }]}>
          <Image source={dark ? RACK : RACK_LIGHT} accessibilityIgnoresInvertColors resizeMode="cover"
            style={[styles.rack, { height: H, width: H * (1094 / 552) }]} />
          <HeroFade color={T.ground} width={70} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl + 4, borderWidth: 1, overflow: 'hidden', flexDirection: 'row', marginTop: 18, cursor: 'auto' } as object,
  text: { flex: 1, justifyContent: 'space-between', gap: 22, minWidth: 0 },
  row: { flexDirection: 'row', gap: 22, alignItems: 'flex-start' },
  mark: { width: 80, paddingTop: 36 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { height: 1.5, width: 90, opacity: 0.7 },
  title: { fontFamily: fonts.bold },
  sub: { fontFamily: fonts.regular, lineHeight: 26, marginTop: -2 },
  cta: { backgroundColor: ORANGE, borderRadius: radius.lg + 2, minHeight: 50, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 10, shadowColor: ORANGE, shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  ctaText: { color: '#fff', fontFamily: fonts.medium, fontSize: 16 },
  dots: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dot: { height: 9, borderRadius: 5 },
  art: { flex: 1, minWidth: 0, alignSelf: 'stretch', overflow: 'hidden' },
  rack: { position: 'absolute', right: 0, top: 0 },
});
