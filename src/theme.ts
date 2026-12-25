import { createTheme } from '@kdgbduyu28/rn-kit/theme';

export type { Scheme } from '@kdgbduyu28/rn-kit/theme';

const shared = {
  primary: '#0369A1',
  primaryBright: '#0EA5E9',
  accent: '#F97316',
  /** Small white text sits on this one; the accent is too light for it. */
  badge: '#C2410C',
  good: '#15803D',
  warn: '#B45309',
  bad: '#B91C1C',
  grad: ['#0369A1', '#0EA5E9'] as const,
  /** Text and icons on brand-colored backgrounds. */
  onColor: '#FFFFFF',
};

const light = {
  ...shared,
  primarySoft: '#E0F2FE',
  /** Header bars and hero (always dark enough for white text). */
  brand: '#0369A1',
  /** Text on a primary-colored fill. */
  onPrimary: '#FFFFFF',
  accentSoft: '#FFEDD5',
  goodSoft: '#DCFCE7',
  warnSoft: '#FEF3C7',
  bg: '#F1F5F9',
  card: '#FFFFFF',
  surface: '#F1F5F9',
  text: '#0F172A',
  muted: '#5A687D',
  faint: '#5F6C82',
  line: '#E2E8F0',
  overlay: 'rgba(15,23,42,0.5)',
  link: '#0369A1',
};

export type Palette = typeof light;

const dark: Palette = {
  ...shared,
  primary: '#38BDF8',
  primarySoft: '#0C2A3D',
  brand: '#0C4A6E',
  onPrimary: '#06121F',
  accentSoft: '#3A2210',
  goodSoft: '#0F2A1A',
  warnSoft: '#33260C',
  good: '#4ADE80',
  warn: '#FBBF24',
  bad: '#F87171',
  bg: '#0B1220',
  card: '#131C2E',
  surface: '#1C2740',
  text: '#E2E8F0',
  muted: '#94A3B8',
  faint: '#8A98AE',
  line: '#22304A',
  overlay: 'rgba(0,0,0,0.65)',
  link: '#7DD3FC',
};

/** The active palette (`C`), per-scheme StyleSheets (`themed`) and the scheme switch.
 *  The root layout keys the tree on the scheme so every screen re-renders. */
export const { C, themed, setScheme, getScheme } = createTheme<Palette>({ light, dark });

export const MAX_WIDTH = 960;
export const RADIUS = 14;
