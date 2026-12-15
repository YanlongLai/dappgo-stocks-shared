/** InfoCard rules: glow strength and shape, icon tile colours, shadow. Pure. */
import { mixColors, readableInk, withAlpha } from './contrast';
import type { ShadowPlatform, ShadowStyle } from './styles';
import { SECTION_GAP } from './styles';
import type { UIColors } from './theme';

/** Importance of a card on its page. 1 = the one 「先看」 card; 4 = no glow. */
export type CardRank = 1 | 2 | 3 | 4;

export const GLOW_OPACITY: Readonly<Record<CardRank, number>> = { 1: 0.3, 2: 0.18, 3: 0.1, 4: 0 };
export const INFO_CARD_RADIUS = 18;
export const INFO_CARD_PADDING = 16;

/** Standard deviation of the blur being imitated (CSS `blur(60px)`). */
const SIGMA = 60;
/** Room for the glow beside and below the card. */
export const GLOW_SPREAD = 110;
/**
 * Room above the card. React Native draws a later card over an earlier one, so
 * a glow reaching further up would tint the card before it: it ends in the gap.
 */
export const GLOW_SPREAD_TOP = SECTION_GAP;

function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}

/** Strength at `d` from the middle of a blurred bar of half-length `half`. */
function blurred(d: number, half: number): number {
  const k = SIGMA * Math.SQRT2;
  return (erf((half - d) / k) + erf((half + d) / k)) / 2;
}

export interface GlowStop { offset: number; opacity: number }

/** Ellipse and stops that look like the prototype's blurred block behind a width × height card. */
export function glowGeometry(width: number, height: number, rank: CardRank): { width: number; height: number; stops: GlowStop[] } {
  const boxWidth = width + GLOW_SPREAD * 2;
  const boxHeight = height + GLOW_SPREAD + GLOW_SPREAD_TOP;
  const peak = GLOW_OPACITY[rank] * blurred(0, width * 0.42);
  const steps = 10;
  const stops = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    // The blur never quite reaches zero; ease the last stretch so the box edge cannot show.
    const edge = t < 0.7 ? 1 : Math.cos(((t - 0.7) / 0.3) * (Math.PI / 2)) ** 2;
    return { offset: t, opacity: peak * blurred((t * boxHeight) / 2, height * 0.41) * edge };
  });
  return { width: boxWidth, height: boxHeight, stops };
}

export interface TileColors {
  /** Top and bottom of the tile's fill. */
  from: string;
  to: string;
  border: string | null;
  icon: string;
  shadow: boolean;
}

/** The icon tile: white glass for rank 1 and for a flipped card, accent tint for 2 and 3, grey for 4. */
export function iconTileColors(colors: UIColors, isDark: boolean, rank: CardRank, glass: boolean): TileColors {
  const { accent, card } = colors;
  if (rank === 1 || glass) {
    const [from, to] = isDark
      ? [mixColors(card, '#ffffff', 0.1), mixColors(card, '#ffffff', 0.04)]
      : ['#ffffff', mixColors('#ffffff', accent, 0.1)];
    return { from, to, border: withAlpha(accent, isDark ? 0.28 : 0.22), icon: readableInk(accent, isDark ? from : to), shadow: !isDark };
  }
  const fill = rank === 4 ? mixColors(card, colors.textMuted, isDark ? 0.14 : 0.1) : mixColors(card, accent, isDark ? 0.14 : 0.1);
  return { from: fill, to: fill, border: null, icon: readableInk(rank === 4 ? colors.textMuted : accent, fill), shadow: false };
}

/** Soft, low card shadow in light mode; dark cards are told apart by their edge. */
export function infoCardShadow(isDark: boolean, platform: ShadowPlatform): ShadowStyle {
  if (isDark) return {};
  if (platform === 'android') return { elevation: 2 };
  return { shadowColor: '#14183c', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.07, shadowRadius: 10 };
}
