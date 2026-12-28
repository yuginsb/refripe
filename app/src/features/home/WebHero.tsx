// Web home banner: four slides that rotate (pause on hover), clothes-rack illustration on the right.
// Photo of the rack on the right: a night version and a day version, each on its own ground colour.
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { Icon, Text, useWebLayout } from '@/ui';

import { HeroFade } from './HeroFade';

// Le portant (image détourée, fond transparent) : la même de jour et de nuit, posée sur le fond du thème.
const RACK = require('../../../assets/web/hero-rack.webp');
const RACK_RATIO = 1774 / 887;

export type HeroAction = 'shop' | 'sell' | 'how' | 'new';
type Slide = { eyebrow: string; before: string; hot: string; sub: string; brand?: boolean; cta: string; action: HeroAction };

const SLIDES: Slide[] = [
  { eyebrow: 'Mode durable, style unique', before: 'Donnez une seconde vie à vos ', hot: 'vêtements\u00a0!', sub: 'Achetez, vendez, recyclez avec ', brand: true, cta: 'Explorer la boutique', action: 'shop' },
  { eyebrow: 'Videz votre dressing', before: 'Vos vêtements dorment\u00a0? ', hot: 'Vendez-les.', sub: 'Quelques photos, un prix, et vous êtes payé par Mobile Money.', cta: 'Vendre un article', action: 'sell' },
  { eyebrow: 'Achat protégé', before: 'Payez en toute ', hot: 'sérénité.', sub: 'Le vendeur est payé une fois votre article reçu.', cta: 'Comment ça marche', action: 'how' },
  { eyebrow: 'Entre particuliers', before: 'Des pièces uniques ', hot: 'près de chez vous.', sub: 'En main propre ou livré chez vous.', cta: 'Voir les nouveautés', action: 'new' },
];

// Colours come from the theme (theme/themes.ts): grounds match the photos' own backgrounds.

/** `sellFirst` : catalogue vide, la bannière s'ouvre sur la vente au lieu de « Explorer la boutique ». */
export function WebHero({ onAction, sellFirst = false }: { onAction: (a: HeroAction) => void; sellFirst?: boolean }) {
  const { wide, width } = useWebLayout();
  const { dark, hero: T, theme, c } = useTheme();
  const [i, setI] = useState(sellFirst ? SLIDES.findIndex((x) => x.action === 'sell') : 0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return undefined;
    const t = setTimeout(() => setI((x) => (x + 1) % SLIDES.length), 7000);
    return () => clearTimeout(t);
  }, [i, paused]);
  // Swipe (touch) or drag (mouse) to change slide.
  const startX = useRef<number | null>(null);
  const go = (d: number) => setI((x) => (x + d + SLIDES.length) % SLIDES.length);
  const swipeStart = (x: number) => { startX.current = x; setPaused(true); };
  const swipeEnd = (x: number) => {
    if (startX.current != null) {
      const dx = x - startX.current;
      if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
    }
    startX.current = null;
    setPaused(false);
  };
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
      onTouchStart={(e) => swipeStart(e.nativeEvent.touches[0]?.pageX ?? 0)}
      onTouchEnd={(e) => swipeEnd(e.nativeEvent.changedTouches[0]?.pageX ?? 0)}
      {...({ onMouseDown: (e: { pageX: number }) => swipeStart(e.pageX), onMouseUp: (e: { pageX: number }) => swipeEnd(e.pageX) } as object)}
      style={[styles.card, { backgroundColor: T.ground, borderColor: T.border }, wide && { height: H }]}
      testID="home.hero">
      <View style={[styles.text, wide ? { paddingTop: 30, paddingBottom: 52, paddingLeft: 36, paddingRight: 8 } : { padding: 22 }]}>
        <View style={styles.row}>
          <View style={{ flex: 1, gap: 8 }}>
            <View style={styles.eyebrow}>
              <Text style={{ color: T.eyebrow, fontFamily: fonts.medium, fontSize: 13.5, letterSpacing: 1, textTransform: 'uppercase' }}>{s.eyebrow}</Text>
              {wide ? <View style={[styles.line, { backgroundColor: T.eyebrow }]} /> : null}
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: T.ink, fontSize: big ? 38 : wide ? 30 : 26, lineHeight: big ? 46 : wide ? 37 : 33 }]}>
              {s.before}<Text style={[styles.title, { color: T.hot, fontSize: big ? 38 : wide ? 30 : 26, lineHeight: big ? 46 : wide ? 37 : 33 }]}>{s.hot}</Text>
            </Text>
            <Text style={[styles.sub, { color: T.dim, fontSize: wide ? 18 : 15 }]}>
              {s.sub}
              {s.brand ? <Text style={{ fontFamily: fonts.brand }}><Text style={{ color: c.logoRe, fontFamily: fonts.brand }}>Re</Text><Text style={{ color: c.brandOrange, fontFamily: fonts.brand }}>Fripe</Text>.</Text> : null}
            </Text>
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <Pressable testID="home.hero.cta" accessibilityRole="button" onPress={() => onAction(s.action)}
                style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => [styles.cta, { backgroundColor: T.cta, shadowColor: T.cta, opacity: pressed ? 0.85 : 1, transform: [{ translateY: hovered ? -1 : 0 }] }]}>
                <Text style={[styles.ctaText, { color: T.onCta }]}>{s.cta}</Text>
                <Icon name="chevron-forward" size={18} color={T.onCta} />
              </Pressable>
            </View>
          </View>
        </View>
        <View style={[styles.dots, wide ? { position: 'absolute', left: 36, bottom: 24 } : { marginTop: 4 }]} accessibilityRole="tablist">
          {SLIDES.map((x, k) => (
            <Pressable key={k} accessibilityRole="tab" accessibilityLabel={`Bannière ${k + 1} sur ${SLIDES.length}`} accessibilityState={{ selected: k === i }}
              onPress={() => setI(k)} hitSlop={8} style={[styles.dot, { backgroundColor: k === i ? T.dot : dark ? 'rgba(255,255,255,0.28)' : 'rgba(10,20,40,0.2)', width: k === i ? 22 : 9 }]} />
          ))}
        </View>
      </View>
      {wide ? (
        <View style={[styles.art, !roomy && { flex: 0.75 }]}>
          <Image source={RACK} accessibilityIgnoresInvertColors resizeMode="cover"
            style={[styles.rack, { height: H, width: H * RACK_RATIO }, (dark ? theme.photoFilterNight ?? theme.photoFilter : theme.photoFilter) ? ({ filter: dark ? theme.photoFilterNight ?? theme.photoFilter : theme.photoFilter } as object) : null]} />
          <HeroFade color={T.ground} width={70} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', flexDirection: 'row', marginTop: 18, cursor: 'auto' } as object,
  text: { flex: 1, justifyContent: 'space-between', gap: 22, minWidth: 0 },
  row: { flexDirection: 'row', gap: 22, alignItems: 'flex-start' },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { height: 1.5, width: 90, opacity: 0.7 },
  title: { fontFamily: fonts.bold },
  sub: { fontFamily: fonts.regular, lineHeight: 26, marginTop: -2 },
  cta: { borderRadius: radius.control, minHeight: 50, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 10, shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  ctaText: { fontFamily: fonts.medium, fontSize: 16 },
  dots: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dot: { height: 9, borderRadius: 5 },
  art: { flex: 1, minWidth: 0, alignSelf: 'stretch', overflow: 'hidden' },
  rack: { position: 'absolute', right: 0, top: 0 },
});
