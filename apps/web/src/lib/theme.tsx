'use client';

import type { ThemeName, ThemePreference } from '@noteloop/shared';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';

const KEY = 'nl-theme';

/**
 * Runs before React hydrates (inlined in <head>) so the right theme is painted on the first frame —
 * no white flash in dark mode.
 */
export const themeInitScript = `(function(){try{var p=localStorage.getItem('${KEY}')||'system';var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

interface ThemeState {
  preference: ThemePreference;
  resolved: ThemeName;
  setPreference: (p: ThemePreference) => void;
}

const Ctx = createContext<ThemeState | null>(null);

function systemTheme(): ThemeName {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPref] = useState<ThemePreference>('system');
  const [resolved, setResolved] = useState<ThemeName>('light');

  useEffect(() => {
    setPref((localStorage.getItem(KEY) as ThemePreference | null) ?? 'system');
  }, []);

  useEffect(() => {
    const apply = () => {
      const r = preference === 'system' ? systemTheme() : preference;
      setResolved(r);
      document.documentElement.classList.toggle('dark', r === 'dark');
    };
    apply();
    if (preference !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [preference]);

  const setPreference = useCallback((p: ThemePreference) => {
    localStorage.setItem(KEY, p);
    setPref(p);
  }, []);

  return <Ctx.Provider value={{ preference, resolved, setPreference }}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTheme must be used inside ThemeProvider');
  return c;
}
