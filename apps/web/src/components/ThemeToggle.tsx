'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/theme';

const ORDER = ['light', 'dark', 'system'] as const;
const LABEL = { light: 'Light theme', dark: 'Dark theme', system: 'Match system theme' };

/** Cycles light → dark → system. */
export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  const next = ORDER[(ORDER.indexOf(preference) + 1) % ORDER.length];
  const Icon = preference === 'light' ? Sun : preference === 'dark' ? Moon : Monitor;
  return (
    <button
      onClick={() => setPreference(next)}
      className="rounded-lg p-2 text-ink-muted transition hover:bg-subtle hover:text-ink"
      aria-label={`${LABEL[preference]} (switch to ${LABEL[next].toLowerCase()})`}
      title={LABEL[preference]}
    >
      <Icon className="size-5" />
    </button>
  );
}
