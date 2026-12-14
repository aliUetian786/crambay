import { palette, type Palette, type ThemeName, type ThemePreference, type Tone } from '@noteloop/shared';
import * as SecureStore from 'expo-secure-store';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

const KEY = 'noteloop.theme';

interface ThemeState {
  /** The active palette — the ONLY place components may get colours from (three-colour rule). */
  c: Palette;
  name: ThemeName;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
  /** Soft background + readable text for a status tone (primary / accent / neutral). */
  tone: (t: Tone) => { bg: string; fg: string };
}

const Ctx = createContext<ThemeState | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPref] = useState<ThemePreference>('system');

  useEffect(() => {
    SecureStore.getItemAsync(KEY)
      .then((v) => v && setPref(v as ThemePreference))
      .catch(() => undefined);
  }, []);

  const setPreference = useCallback((p: ThemePreference) => {
    setPref(p);
    void SecureStore.setItemAsync(KEY, p);
  }, []);

  const value = useMemo<ThemeState>(() => {
    const name: ThemeName = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
    const c = palette[name];
    return {
      c,
      name,
      preference,
      setPreference,
      tone: (t) =>
        t === 'primary' ? { bg: c.primarySoft, fg: c.primaryInk } : t === 'accent' ? { bg: c.accentSoft, fg: c.accentInk } : { bg: c.subtle, fg: c.inkMuted },
    };
  }, [preference, system, setPreference]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme outside ThemeProvider');
  return v;
}
