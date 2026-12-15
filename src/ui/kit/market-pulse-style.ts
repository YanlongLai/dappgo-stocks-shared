/** Colours of the market indicators card, readable on the surface they are drawn on. Pure. */
import { mixColors, readableInk } from './contrast';
import type { UIColors } from './theme';

/** Second line where the app's accent and gold are the same colour (US, TW). Not a rise / fall colour. */
const SECOND_FALLBACK = '#5b8def';

function distance(a: string, b: string): number {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot(...x.map((v, i) => v - y[i]));
}

export interface TrendColors { line: string; second: string; warn: string; text: string; muted: string; surface: string }

/** Chart colours. Never the rise / fall colours: breadth and fear are not price changes. */
export function trendColors(colors: UIColors): TrendColors {
  const ink = (c: string) => readableInk(c, colors.card);
  const line = ink(colors.accent);
  const gold = ink(colors.gold);
  return {
    line, warn: gold, second: distance(line, gold) < 80 ? ink(SECOND_FALLBACK) : gold,
    text: colors.textHeading, muted: ink(colors.textMuted), surface: colors.card,
  };
}

export interface PulseColors {
  /** Fill of a tile, a "then" cell and the segmented control's groove. */
  well: string;
  text: string;
  muted: string;
  accent: string;
  positive: string;
  negative: string;
  /** Label on the selected segment, whose fill is `accent`. */
  onAccent: string;
}

export function pulseColors(colors: UIColors, isDark: boolean): PulseColors {
  const well = mixColors(colors.card, isDark ? '#ffffff' : colors.textHeading, isDark ? 0.05 : 0.04);
  const ink = (c: string) => readableInk(c, well);
  const accent = ink(colors.accent);
  return {
    well, text: ink(colors.textHeading), muted: ink(colors.textMuted), accent,
    positive: ink(colors.positive), negative: ink(colors.negative), onAccent: readableInk(colors.card, accent),
  };
}
