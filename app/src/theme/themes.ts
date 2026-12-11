// ReFripe colours on the web: vert sauge et crème (chosen after the test vote).
// Same keys and roles as palette.light / webNight. The apps keep their own palette for now.
import { webNight, palette, type Colors } from './tokens';

export type ThemeName = 'sauge';

/** Colours of the home banner (its photo has its own background, matched by `ground`). */
export interface HeroColors {
  ground: string; ink: string; dim: string; eyebrow: string; hot: string; cta: string; onCta: string; dot: string; border: string;
}

export interface Theme {
  name: ThemeName;
  label: string;
  light: Colors;
  dark: Colors;
  hero: { day: HeroColors; night: HeroColors };
  /** CSS filter for the banner photo, by day and by night. */
  photoFilter?: string;
  photoFilterNight?: string;
}

/**
 * Vert sauge et crème : vert foncé #244B3C pour les
 * boutons principaux et l'identité, vert sauge #8DAA91 pour le secondaire, crème éclairci #F9F7F2 en fond,
 * blanc pour les cartes. La nuit : charbon chaud, texte crème, sauge pour agir.
 */
// Cream whitened a little (was #F5F1E8).
const SAUGE = { dark: '#244B3C', sage: '#8DAA91', cream: '#F9F7F2', white: '#FFFFFF' };
// Night: warm charcoal instead of green, cream text, sage for actions.
const COAL = { paper: '#161514', dim: '#201F1D', card: '#1D1C1A', text: '#F3F0E8', textDim: '#A8A49B' };
const sauge: Theme = {
  name: 'sauge',
  label: 'Vert sauge et crème',
  light: {
    ...palette.light,
    paper: SAUGE.cream, paperDim: '#F0EDE5', card: SAUGE.white,
    line: 'rgba(36,75,60,0.12)', lineStrong: 'rgba(36,75,60,0.24)',
    text: '#1C2B24', textDim: '#5E6B62',
    accent: SAUGE.dark, accentText: SAUGE.dark, onAccent: SAUGE.white,
    brandOrange: SAUGE.dark, brandBlue: SAUGE.dark, onBlue: SAUGE.white, logoRe: SAUGE.sage,
    accentTint: 'rgba(141,170,145,0.28)', blueTint: 'rgba(141,170,145,0.24)',
    money: SAUGE.dark, moneyTint: 'rgba(141,170,145,0.24)',
    ink: SAUGE.dark, onInk: SAUGE.white, overlay: 'rgba(255,255,255,0.92)',
    teal: SAUGE.sage, tealText: SAUGE.dark, onTeal: '#13231C',
  },
  dark: {
    ...webNight,
    paper: COAL.paper, paperDim: COAL.dim, card: COAL.card,
    line: 'rgba(243,240,232,0.09)', lineStrong: 'rgba(243,240,232,0.20)',
    text: COAL.text, textDim: COAL.textDim,
    accent: SAUGE.sage, accentText: '#A9C3AC', onAccent: '#141413',
    brandOrange: COAL.text, brandBlue: SAUGE.sage, onBlue: '#141413', logoRe: SAUGE.sage,
    accentTint: 'rgba(141,170,145,0.18)', blueTint: 'rgba(141,170,145,0.16)',
    money: '#A9C3AC', moneyTint: 'rgba(141,170,145,0.16)',
    ink: COAL.text, onInk: '#141413', overlay: 'rgba(22,21,20,0.92)',
    teal: SAUGE.sage, tealText: '#A9C3AC', onTeal: '#141413',
  },
  hero: {
    night: { ground: '#121212', ink: COAL.text, dim: COAL.textDim, eyebrow: SAUGE.sage, hot: SAUGE.sage, cta: SAUGE.sage, onCta: '#141413', dot: SAUGE.sage, border: 'rgba(243,240,232,0.08)' },
    day: { ground: '#F4F2EC', ink: '#1C2B24', dim: '#5E6B62', eyebrow: SAUGE.dark, hot: SAUGE.sage, cta: SAUGE.dark, onCta: SAUGE.white, dot: SAUGE.dark, border: 'rgba(36,75,60,0.10)' },
  },
  photoFilterNight: 'saturate(0) brightness(0.62) contrast(1.05)',
};

export const THEME: Theme = sauge;
