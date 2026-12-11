import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { THEME, type HeroColors, type Theme } from './themes';
import { palette, type Colors } from './tokens';

const WEB = Platform.OS === 'web';

/** Réglages › Apparence, also offered at sign-up. */
export type AppearanceMode = 'system' | 'light' | 'dark';
export const APPEARANCE_LABEL: Record<AppearanceMode, string> = { system: 'Système', light: 'Clair', dark: 'Sombre' };
const KEY = 'appearanceMode';

interface ThemeValue {
  c: Colors;
  dark: boolean;
  mode: AppearanceMode;
  setMode: (m: AppearanceMode) => void;
  /** Web colours (sauge et crème); the apps keep their palette. */
  theme: Theme;
  hero: HeroColors;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  // The web site is dark by default (night mock-up); the apps follow the phone.
  const [mode, setModeState] = useState<AppearanceMode>(WEB ? 'dark' : 'system');

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setModeState(v);
    }).catch(() => {});
  }, []);

  const value = useMemo<ThemeValue>(() => {
    const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
    const theme = THEME;
    return {
      c: WEB ? (dark ? theme.dark : theme.light) : dark ? palette.dark : palette.light,
      dark,
      mode,
      theme,
      hero: dark ? theme.hero.night : theme.hero.day,
      setMode: (m) => {
        setModeState(m);
        AsyncStorage.setItem(KEY, m).catch(() => {});
      },
    };
  }, [mode, system]);

  useWebIcons(value.dark);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Web: favicon and home-screen icon follow the site's light / dark mode. */
function useWebIcons(dark: boolean) {
  useEffect(() => {
    if (!WEB || typeof document === 'undefined') return;
    const v = dark ? 'dark' : 'light';
    document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"], link[rel="apple-touch-icon"]').forEach((l) => {
      if (l.rel === 'apple-touch-icon') l.href = `/apple-touch-icon-${v}.png`;
      else l.href = l.sizes?.value === '48x48' ? `/favicon-${v}-48.png` : `/favicon-${v}.png`;
    });
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#161514' : '#FBFAF7');
  }, [dark]);
}

export function useTheme(): ThemeValue {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme outside ThemeProvider');
  return v;
}
