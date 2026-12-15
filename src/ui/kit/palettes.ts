/**
 * Brand palettes for the three apps, as the kit sees them. One accent per app:
 * Options indigo, US orange, TW gold. TW keeps the local convention of red for
 * up and green for down. Each app's own colors.ts must match these keys
 * (guarded by a test in each app).
 */
import type { UIColors } from './theme';
import type { DappGoApp } from './theme';

const DARK_BASE = {
  background: '#0d1117',
  card: '#15191f',
  cardElevated: '#1a1f28',
  surfaceCard: '#15191f',
  text: '#c9d1d9',
  textMuted: '#8b949e',
  textHeading: '#f0f6fc',
  border: '#2a3038',
} as const;

const STOCKS_LIGHT_BASE = {
  background: '#f6f8fa',
  backgroundAlt: '#ffffff',
  card: '#ffffff',
  cardElevated: '#f0f3f6',
  surfaceCard: '#ffffff',
  text: '#24292f',
  textMuted: '#57606a',
  textHeading: '#0d1117',
  border: '#d0d7de',
} as const;

export const KIT_PALETTES: Record<DappGoApp, { light: UIColors; dark: UIColors }> = {
  options: {
    dark: { ...DARK_BASE, backgroundAlt: '#161b22', accent: '#5b6cf7', gold: '#f5b740', positive: '#00d966', negative: '#ff4d57' },
    light: {
      background: '#f5f6fa', backgroundAlt: '#ffffff', card: '#ffffff', cardElevated: '#f0f2ff', surfaceCard: '#ffffff',
      text: '#2d3142', textMuted: '#6e7681', textHeading: '#1a1d2e', border: '#e4e6ee',
      accent: '#4f5bd5', gold: '#d4970a', positive: '#00a551', negative: '#e03030',
    },
  },
  us: {
    dark: { ...DARK_BASE, backgroundAlt: '#15191f', accent: '#f5b740', gold: '#f5b740', positive: '#00d966', negative: '#ff4d57' },
    light: { ...STOCKS_LIGHT_BASE, accent: '#d4821a', gold: '#d4821a', positive: '#1a7f37', negative: '#cf222e' },
  },
  tw: {
    dark: { ...DARK_BASE, backgroundAlt: '#15191f', accent: '#f5b740', gold: '#f5b740', positive: '#ff4d57', negative: '#00d966' },
    light: { ...STOCKS_LIGHT_BASE, accent: '#c98f24', gold: '#c98f24', positive: '#d1242f', negative: '#1a7f37' },
  },
};

export const UI_COLOR_KEYS = Object.keys(KIT_PALETTES.options.light) as (keyof UIColors)[];

/** The kit's view of an app palette: only the keys kit components read. */
export function pickUIColors(colors: UIColors): UIColors {
  const out = {} as UIColors;
  for (const key of UI_COLOR_KEYS) out[key] = colors[key];
  return out;
}

/** 2.1.0: all three stock apps share the indigo accent. US and TW switch to it together with the new screens; gold stays gold. */
export function withIndigoAccent(colors: UIColors, isDark: boolean): UIColors {
  return { ...colors, accent: KIT_PALETTES.options[isDark ? 'dark' : 'light'].accent };
}
