
// Design tokens v4 (same values as the Swift app's Core/Theme.swift): white base, orange actions,
// blue selection, "bleu nuit" dark mode. Never hard-code a colour in a screen: use useTheme().c.

export const palette = {
  light: {
    paper: '#FFFFFF',        // screen background
    paperDim: '#F4F5F7',     // fields, chips, secondary fills
    card: '#FFFFFF',         // cards and grouped rows
    line: 'rgba(0,0,0,0.08)',
    lineStrong: 'rgba(0,0,0,0.16)',
    scrim: 'rgba(0,0,0,0.40)',
    text: '#15161A',
    textDim: '#6A6E76',
    accent: '#CC4309',       // orange — primary actions (white text ≥ 4.5:1)
    accentText: '#B33A07',   // orange text on background
    onAccent: '#FFFFFF',
    brandOrange: '#F26419',  // logo "Fripe"
    brandBlue: '#1F5FD6',    // links, selection
    onBlue: '#FFFFFF',       // text on brandBlue fills
    logoRe: '#1F5FD6',       // logo "Re"
    accentTint: 'rgba(204,67,9,0.10)',
    blueTint: 'rgba(31,95,214,0.10)',
    money: '#12805C',
    moneyTint: 'rgba(18,128,92,0.10)',
    danger: '#C62828',
    dangerTint: 'rgba(198,40,40,0.10)',
    star: '#F2A33D',
    ink: '#15161A',          // inverse surfaces (toasts)
    onInk: '#FFFFFF',
    overlay: 'rgba(255,255,255,0.92)', // round buttons over photos
    teal: '#1F5FD6',         // web: « Prix en baisse », secondary links (ReFripe blue)
    tealText: '#1F5FD6',
    onTeal: '#FFFFFF',
  },
  dark: {
    paper: '#0B1630',
    paperDim: '#15244A',
    card: '#13213F',
    line: 'rgba(255,255,255,0.10)',
    lineStrong: 'rgba(255,255,255,0.20)',
    scrim: 'rgba(0,0,0,0.60)',
    text: '#F2F5FA',
    textDim: '#A6B2CC',
    accent: '#E2621B',
    accentText: '#FF8F4D',
    onAccent: '#FFFFFF',
    brandOrange: '#FF7A33',
    brandBlue: '#6EA0FF',
    onBlue: '#FFFFFF',
    logoRe: '#6EA0FF',
    accentTint: 'rgba(226,98,27,0.20)',
    blueTint: 'rgba(110,160,255,0.18)',
    money: '#3CC48F',
    moneyTint: 'rgba(60,196,143,0.16)',
    danger: '#FF6B6B',
    dangerTint: 'rgba(255,107,107,0.16)',
    star: '#F5B556',
    ink: '#F2F5FA',
    onInk: '#0B1630',
    overlay: 'rgba(19,33,63,0.92)',
    teal: '#2F6FE0',
    tealText: '#6EA0FF',
    onTeal: '#FFFFFF',
  },
} as const;

export type Colors = { [K in keyof typeof palette.light]: string };

/**
 * Web « nuit » (from the web mock-up): deeper navy, vivid orange actions, ReFripe blue accents.
 * Same keys as palette.dark; applied on the web only.
 */
export const webNight: Colors = {
  ...palette.dark,
  paper: '#0A1328',
  paperDim: '#141F3A',
  card: '#111C36',
  line: 'rgba(255,255,255,0.09)',
  accent: '#EA580C',
  accentText: '#FF8A4C',
  brandOrange: '#FF6A2B',
  brandBlue: '#6EA0FF',
  accentTint: 'rgba(234,88,12,0.18)',
  overlay: 'rgba(10,19,40,0.88)',
};

const WEB_THUMBS = true; // site et apps : mêmes tons

/** Placeholder tile behind a photo, stable per id. */
export function thumbColor(id: string, dark: boolean): string {
  // Web (sauge et crème): warm creams by day, charcoal by night. Apps: their own palette for now.
  const light = WEB_THUMBS ? ['#F3F1EC', '#EFEDE7', '#F2EFE9', '#EEEBE4', '#F1EEE8', '#EDEBE5'] : ['#F1F2F4', '#EDEFF2', '#F3F1EE', '#EEF1F4', '#F2F0F3', '#EFF2EF'];
  const night = WEB_THUMBS ? ['#22211F', '#252422', '#201F1D', '#272624', '#232220', '#262523'] : ['#1A2A50', '#1C2C4F', '#1F2B4A', '#182B52', '#1E284C', '#1A2E4C'];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (dark ? night : light)[h % light.length];
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 22, xxl: 28, gutter: 16 } as const;
// `control`: buttons, chips, filters and fields (slightly rounded, not pills).
export const radius = { sm: 8, md: 10, lg: 12, xl: 18, sheet: 20, pill: 999, control: 6 } as const;

/**
 * Font family names registered in the root layout (@expo-google-fonts).
 * Web (fonts of the web mock-up): Inter for text, Poppins for titles, prices and the logo,
 * light on bold (« bold » is Poppins semi-bold, « semibold » is Inter medium). Apps: DM Sans.
 */
const WEB = true; // site et apps : mêmes polices (Inter, Poppins)
export const fonts = {
  regular: WEB ? 'Inter_400Regular' : 'DMSans_400Regular',
  medium: WEB ? 'Inter_500Medium' : 'DMSans_500Medium',
  semibold: WEB ? 'Inter_500Medium' : 'DMSans_600SemiBold',
  // Web: medium weight for titles and prices (less bold than before).
  bold: WEB ? 'Poppins_500Medium' : 'DMSans_700Bold',
  brand: WEB ? 'Poppins_700Bold' : 'Unbounded_900Black',
};

/** One family everywhere (see fonts); no tightened tracking. */
export const type = {
  largeTitle: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36 },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 30 },
  title3: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24 },
  headline: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  callout: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19 },
  subheadline: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  footnote: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  caption: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14 },
  button: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  price: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] as const },
  priceLarge: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 30, fontVariant: ['tabular-nums'] as const },
} as const;
export type TypeVariant = keyof typeof type;
