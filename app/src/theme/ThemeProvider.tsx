import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { palette, webNight, type Colors } from './tokens';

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
    return {
      c: dark ? (WEB ? webNight : palette.dark) : palette.light,
      dark,
      mode,
      setMode: (m) => {
        setModeState(m);
        AsyncStorage.setItem(KEY, m).catch(() => {});
      },
    };
  }, [mode, system]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme outside ThemeProvider');
  return v;
}
