// Colour themes under test on the web (Réglages › Thème, page /themes for the vote).
// Same keys and roles as palette.light / webNight: only the colours change. The apps keep ReFripe.
import { palette, webNight, type Colors } from './tokens';

export type ThemeName = 'refripe' | 'turquoise' | 'lagon' | 'mono';
export const THEME_NAMES: ThemeName[] = ['refripe', 'turquoise', 'lagon', 'mono'];

/** Colours of the home banner (its photo has its own background, matched by `ground`). */
export interface HeroColors {
  ground: string; ink: string; dim: string; eyebrow: string; hot: string; cta: string; onCta: string; dot: string; border: string;
}

export interface Theme {
  name: ThemeName;
  label: string;
  blurb: string;
  swatches: string[];
  light: Colors;
  dark: Colors;
  hero: { day: HeroColors; night: HeroColors };
  /** CSS filter for the banner photo (mono: black and white). */
  photoFilter?: string;
}

const NAVY = '#0B1F3A';

const refripe: Theme = {
  name: 'refripe',
  label: 'ReFripe orange et bleu',
  blurb: 'Les couleurs actuelles : orange pour agir, bleu pour choisir, bleu nuit le soir.',
  swatches: ['#EA580C', '#1F5FD6', '#0A1328', '#FFFFFF'],
  light: palette.light,
  dark: webNight,
  hero: {
    night: { ground: '#0A1A31', ink: '#F2F5FA', dim: '#B7C2D8', eyebrow: '#6EA0FF', hot: '#FF6A2B', cta: '#EA580C', onCta: '#FFFFFF', dot: '#EA580C', border: 'rgba(255,255,255,0.08)' },
    day: { ground: '#F3F6FA', ink: '#15161A', dim: '#555B66', eyebrow: '#1F5FD6', hot: '#FF6A2B', cta: '#EA580C', onCta: '#FFFFFF', dot: '#EA580C', border: 'rgba(10,20,40,0.08)' },
  },
};

/** Turquoise and lagoon share everything but the action colour. */
function sea(name: ThemeName, label: string, blurb: string, act: string, actDark: string, actText: string, tint: string, dim: string): Theme {
  const light: Colors = {
    ...palette.light,
    paper: '#FFFFFF', paperDim: dim, card: '#FFFFFF',
    line: 'rgba(11,31,58,0.09)', lineStrong: 'rgba(11,31,58,0.18)',
    text: NAVY, textDim: '#5B6B80',
    accent: act, accentText: actText, onAccent: NAVY,
    brandOrange: act, brandBlue: NAVY, onBlue: '#FFFFFF', logoRe: NAVY,
    accentTint: tint, blueTint: 'rgba(11,31,58,0.07)',
    money: actText, moneyTint: tint,
    danger: '#D23C3C', dangerTint: 'rgba(210,60,60,0.10)', star: '#F2B544',
    ink: NAVY, onInk: '#FFFFFF', overlay: 'rgba(255,255,255,0.92)',
    teal: NAVY, tealText: NAVY, onTeal: '#FFFFFF',
  };
  const dark: Colors = {
    ...webNight,
    paper: NAVY, paperDim: '#16304F', card: '#13294B',
    line: 'rgba(255,255,255,0.09)', lineStrong: 'rgba(255,255,255,0.20)',
    text: '#F2F7FA', textDim: '#A3B4C8',
    accent: actDark, accentText: actDark, onAccent: NAVY,
    brandOrange: actDark, brandBlue: actDark, onBlue: NAVY, logoRe: '#FFFFFF',
    accentTint: 'rgba(46,211,198,0.16)', blueTint: 'rgba(46,211,198,0.14)',
    money: actDark, moneyTint: 'rgba(46,211,198,0.14)',
    danger: '#FF6B6B', dangerTint: 'rgba(255,107,107,0.16)', star: '#F5B556',
    ink: '#F2F7FA', onInk: NAVY, overlay: 'rgba(19,41,75,0.9)',
    teal: actDark, tealText: actDark, onTeal: NAVY,
  };
  return {
    name, label, blurb, swatches: [act, NAVY, actText, '#FFFFFF'], light, dark,
    hero: {
      night: { ground: '#0A1A31', ink: '#F2F7FA', dim: '#A3B4C8', eyebrow: actDark, hot: actDark, cta: act, onCta: NAVY, dot: act, border: 'rgba(255,255,255,0.08)' },
      day: { ground: '#F3F6FA', ink: NAVY, dim: '#5B6B80', eyebrow: actText, hot: actText, cta: act, onCta: NAVY, dot: actText, border: 'rgba(11,31,58,0.08)' },
    },
  };
}

const turquoise = sea('turquoise', 'Turquoise et bleu marine',
  'Blanc pour le fond, bleu marine pour lire, turquoise pour agir.',
  '#1BC6B8', '#2ED3C6', '#087C78', 'rgba(27,198,184,0.14)', '#EEF5F6');

const lagon = sea('lagon', 'Vert lagon et bleu marine',
  'Comme le turquoise, avec un vert plus vif et plus chaud.',
  '#12C9A4', '#2FD9B5', '#0A7F68', 'rgba(18,201,164,0.14)', '#EEF6F3');

const mono: Theme = {
  name: 'mono',
  label: 'Noir, gris et blanc',
  blurb: 'Sobre comme une boutique de mode : noir pour agir, gris pour le reste. Seuls le vert des prix et le rouge des erreurs restent en couleur.',
  swatches: ['#111111', '#6B6B6B', '#E9E9E9', '#FFFFFF'],
  light: {
    ...palette.light,
    paper: '#FFFFFF', paperDim: '#F2F2F2', card: '#FFFFFF',
    line: 'rgba(0,0,0,0.08)', lineStrong: 'rgba(0,0,0,0.18)',
    text: '#111111', textDim: '#6B6B6B',
    accent: '#111111', accentText: '#111111', onAccent: '#FFFFFF',
    brandOrange: '#111111', brandBlue: '#111111', onBlue: '#FFFFFF', logoRe: '#8C8C8C',
    accentTint: 'rgba(0,0,0,0.06)', blueTint: 'rgba(0,0,0,0.06)',
    money: '#2F6B4F', moneyTint: 'rgba(47,107,79,0.10)',
    ink: '#111111', onInk: '#FFFFFF', overlay: 'rgba(255,255,255,0.92)',
    teal: '#111111', tealText: '#111111', onTeal: '#FFFFFF',
  },
  dark: {
    ...webNight,
    paper: '#0E0E0F', paperDim: '#1C1C1E', card: '#161618',
    line: 'rgba(255,255,255,0.09)', lineStrong: 'rgba(255,255,255,0.20)',
    text: '#F5F5F5', textDim: '#A0A0A0',
    accent: '#F5F5F5', accentText: '#F5F5F5', onAccent: '#111111',
    brandOrange: '#FFFFFF', brandBlue: '#F5F5F5', onBlue: '#111111', logoRe: '#8C8C8C',
    accentTint: 'rgba(255,255,255,0.10)', blueTint: 'rgba(255,255,255,0.10)',
    money: '#6FCF97', moneyTint: 'rgba(111,207,151,0.14)',
    ink: '#F5F5F5', onInk: '#111111', overlay: 'rgba(22,22,24,0.9)',
    teal: '#F5F5F5', tealText: '#F5F5F5', onTeal: '#111111',
  },
  hero: {
    // Grounds = the banner photos once turned black and white.
    night: { ground: '#181818', ink: '#F5F5F5', dim: '#A0A0A0', eyebrow: '#A0A0A0', hot: '#8E8E93', cta: '#F5F5F5', onCta: '#111111', dot: '#F5F5F5', border: 'rgba(255,255,255,0.08)' },
    day: { ground: '#F6F6F6', ink: '#111111', dim: '#555555', eyebrow: '#6B6B6B', hot: '#7A7A7A', cta: '#111111', onCta: '#FFFFFF', dot: '#111111', border: 'rgba(0,0,0,0.08)' },
  },
  photoFilter: 'grayscale(1)',
};

export const THEMES: Record<ThemeName, Theme> = { refripe, turquoise, lagon, mono };
export const isThemeName = (v: unknown): v is ThemeName => typeof v === 'string' && (THEME_NAMES as string[]).includes(v);
