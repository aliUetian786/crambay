/**
 * NoteLoop colour system — THE RULE:
 *   1. Only three colours exist: Neutral (ink/paper), Primary (indigo) and Accent (coral).
 *   2. Every colour has a light and a dark value. Dark values are softened (lower saturation,
 *      no pure white/black) so nothing glares; light values keep text at WCAG AA contrast.
 *   3. Meaning maps onto the three colours — never add a new hue for a status:
 *        success / approved / active / info  -> primary
 *        error / rejected / danger / warning -> accent
 *        pending / expired / revoked / idle  -> neutral
 *
 * This file is the single source of truth. apps/web/src/app/globals.css mirrors these values as CSS
 * variables, and the mobile app reads them directly through its ThemeProvider.
 */

export interface Palette {
  // Neutral
  canvas: string; // page background
  surface: string; // cards, inputs, sheets
  subtle: string; // quiet fills (chips, table hovers, toggles off)
  line: string; // borders and dividers
  ink: string; // primary text
  inkMuted: string; // secondary text
  inkSubtle: string; // placeholders, captions
  // Primary
  primary: string;
  onPrimary: string; // text/icons on a primary fill
  primarySoft: string; // tinted background
  primaryInk: string; // primary-coloured text on a soft/neutral background
  // Accent
  accent: string;
  onAccent: string;
  accentSoft: string;
  accentInk: string;
  // Overlay behind modals (neutral black at an alpha)
  scrim: string;
}

export const palette: { light: Palette; dark: Palette } = {
  light: {
    canvas: '#F6F6F9',
    surface: '#FFFFFF',
    subtle: '#EEEEF3',
    line: '#E2E2EA',
    ink: '#17171F',
    inkMuted: '#5D5D6E',
    inkSubtle: '#9494A3',
    primary: '#4F46E5',
    onPrimary: '#FFFFFF',
    primarySoft: '#EDEBFD',
    primaryInk: '#3B33C4',
    accent: '#CC4B3F',
    onAccent: '#FFFFFF',
    accentSoft: '#FCECE9',
    accentInk: '#A93A2F',
    scrim: 'rgba(15, 15, 20, 0.45)',
  },
  dark: {
    canvas: '#0F0F14',
    surface: '#17171E',
    subtle: '#1F1F28',
    line: '#2A2A35',
    ink: '#E8E8EE',
    inkMuted: '#A3A3B2',
    inkSubtle: '#6E6E7E',
    primary: '#8F8AF7',
    onPrimary: '#111027',
    primarySoft: '#24234A',
    primaryInk: '#B4B0FA',
    accent: '#F08C7F',
    onAccent: '#2A0F0B',
    accentSoft: '#3A2220',
    accentInk: '#F5A99F',
    scrim: 'rgba(0, 0, 0, 0.6)',
  },
};

export type ThemeName = keyof typeof palette;
export type ThemePreference = ThemeName | 'system';

/** Which of the three colours a status uses (rule 3). */
export type Tone = 'primary' | 'accent' | 'neutral';
export const STATUS_TONE: Record<string, Tone> = {
  APPROVED: 'primary',
  ACTIVE: 'primary',
  SELLER: 'primary',
  FEATURED: 'primary',
  ADMIN: 'primary',
  REJECTED: 'accent',
  BLOCKED: 'accent',
  PENDING: 'neutral',
  AWAITING_PAYMENT: 'neutral',
  EXPIRED: 'neutral',
  REVOKED: 'neutral',
  BUYER: 'neutral',
};
export const toneOf = (status: string): Tone => STATUS_TONE[status] ?? 'neutral';
