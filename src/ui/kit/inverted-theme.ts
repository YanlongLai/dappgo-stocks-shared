/**
 * The back of a FlipCard: the opposite palette (navy in the light app, near
 * white in the dark app). A whole UITheme, so kit components on the back need
 * no special props. Pure.
 */
import { contrastRatio, mixColors, readableInk, TEXT_CONTRAST } from './contrast';
import { KIT_PALETTES } from './palettes';
import type { UIColors, UITheme } from './theme';

// `card` is the end of the back's gradient where text reads worst, so anything readable on it reads everywhere.
const NAVY = {
  background: '#12152a', backgroundAlt: '#1d2240', card: '#1d2240', cardElevated: '#2a3052', surfaceCard: '#1d2240',
  text: '#d8dbe6', textMuted: '#aab0c2', textHeading: '#f3f4fa', border: '#333a5c',
} as const;

const PAPER = {
  background: '#e4e7f3', backgroundAlt: '#ffffff', card: '#eceef8', cardElevated: '#e1e4f2', surfaceCard: '#eceef8',
  text: '#2d3142', textMuted: '#575d6a', textHeading: '#1a1d2e', border: '#d9dcea',
} as const;

/** True when the palette paints rises red (Taiwan convention). */
export function risesInRed(colors: Pick<UIColors, 'positive'>): boolean {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})/i.exec(colors.positive);
  return m != null && parseInt(m[1], 16) > parseInt(m[2], 16);
}

/** The opposite palette, keeping the app's accent and its rise / fall convention, readable on the new card. */
export function invertedColors(theme: Pick<UITheme, 'app' | 'isDark' | 'colors'>): UIColors {
  const toDark = !theme.isDark;
  const base = toDark ? NAVY : PAPER;
  const brand = KIT_PALETTES[theme.app][toDark ? 'dark' : 'light'];
  // An app may run another accent than its palette (2.1.0: indigo in US and TW behind a switch). Then that one turns with the card.
  const ownAccent = theme.colors.accent.toLowerCase() === KIT_PALETTES[theme.app][theme.isDark ? 'dark' : 'light'].accent.toLowerCase();
  const accent = ownAccent ? brand.accent : theme.colors.accent;
  const market = KIT_PALETTES[risesInRed(theme.colors) ? 'tw' : theme.app === 'tw' ? 'us' : theme.app][toDark ? 'dark' : 'light'];
  const ink = (c: string) => readableInk(c, base.card);
  // The accent also sits in the header, on the tinted corner: leave it some margin.
  return { ...base, accent: readableInk(accent, base.card, 5.5), gold: ink(brand.gold), positive: ink(market.positive), negative: ink(market.negative) };
}

const cache = new WeakMap<UITheme, UITheme>();

/** One inverted theme object per theme, so themed style sheets are built once. */
export function invertedTheme(theme: UITheme): UITheme {
  let next = cache.get(theme);
  if (next == null) {
    next = { ...theme, isDark: !theme.isDark, colors: invertedColors(theme) };
    cache.set(theme, next);
  }
  return next;
}

/** Background of the back face: a diagonal, plus the accent in the top right corner. */
export function backSurface(colors: UIColors, isDark: boolean): { from: string; to: string; tint: string; tintOpacity: number } {
  const [from, to] = isDark ? [NAVY.card, NAVY.background] : ['#ffffff', PAPER.card];
  // The corner sits behind the card's header: as strong as the header text allows.
  let tintOpacity = isDark ? 0.28 : 0.16;
  const readable = (o: number) => [colors.textMuted, colors.accent].every((c) => (contrastRatio(c, mixColors(from, colors.accent, o)) ?? TEXT_CONTRAST) >= TEXT_CONTRAST);
  while (tintOpacity > 0.02 && !readable(tintOpacity)) tintOpacity -= 0.02;
  return { from, to, tint: colors.accent, tintOpacity };
}
