/**
 * The two lines of 「關鍵價位」: the 63-day high and the 50-day average. They
 * are places on the chart, never support or resistance. Pure.
 */
import type { CardMessage } from '../i18n/card-text';

export const HIGH_DAYS = 63;
export const AVERAGE_DAYS = 50;
/** A level further than this from the price says nothing about today and is not drawn. */
export const MAX_LEVEL_DISTANCE_PCT = 15;
/** About one month of sessions. */
export const KEY_LEVEL_LINE_DAYS = 22;
/** Closer than this, the price is at the level. */
const AT_PCT = 0.05;

export type KeyLevelKind = 'high63' | 'ma50';

export interface KeyLevel {
  kind: KeyLevelKind;
  value: number;
  /** From the price to the level, in percent of the price: +0.6 = the level is 0.6% higher. */
  distancePct: number;
  /** Where the price is against the level. */
  price: 'below' | 'at' | 'above';
}

export interface KeyLevelsModel {
  price: number;
  /** Closes of the line, oldest first. */
  line: number[];
  /** Highest level first; only the ones near enough to draw. */
  levels: KeyLevel[];
  /** Only when both lines are drawn and the price is between them, or clear of both. */
  summary: 'between' | 'above_both' | 'below_both' | null;
  /** Why nothing is drawn: both lines are too far away, or the history is too short to have them. */
  none?: 'far' | 'short' | null;
}

export interface KeyLevelBar { close: number; high?: number | null }

const usable = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/**
 * From finished daily bars, oldest first. A level needs its whole window:
 * with 40 bars there is no 50-day average and no 63-day high. Levels the
 * engine already computed can be passed in `known`. Null without two closes.
 */
export function keyLevels(
  bars: readonly KeyLevelBar[],
  { known = {}, lineDays = KEY_LEVEL_LINE_DAYS }: { known?: Partial<Record<KeyLevelKind, number | null>>; lineDays?: number } = {},
): KeyLevelsModel | null {
  const clean = bars.filter((b) => b != null && usable(b.close));
  if (clean.length < 2) return null;
  const price = clean[clean.length - 1].close;
  const high = clean.length < HIGH_DAYS ? null : Math.max(...clean.slice(-HIGH_DAYS).map((b) => (usable(b.high) ? Math.max(b.high, b.close) : b.close)));
  const average = clean.length < AVERAGE_DAYS ? null : clean.slice(-AVERAGE_DAYS).reduce((sum, b) => sum + b.close, 0) / AVERAGE_DAYS;
  const levels = ([['high63', known.high63 ?? high], ['ma50', known.ma50 ?? average]] as const).flatMap(([kind, value]): KeyLevel[] => {
    if (!usable(value)) return [];
    const distancePct = (value / price - 1) * 100;
    if (Math.abs(distancePct) > MAX_LEVEL_DISTANCE_PCT + 1e-9) return [];
    return [{ kind, value, distancePct, price: Math.abs(distancePct) < AT_PCT ? 'at' : distancePct > 0 ? 'below' : 'above' }];
  }).sort((a, b) => b.value - a.value);
  const sides = levels.map((l) => l.price);
  const summary = levels.length < 2 || sides.includes('at') ? null
    : sides.every((s) => s === 'above') ? 'above_both' : sides.every((s) => s === 'below') ? 'below_both' : 'between';
  const none = levels.length > 0 ? null : usable(known.high63 ?? high) || usable(known.ma50 ?? average) ? 'far' : 'short';
  return { price, line: clean.slice(-Math.max(2, lineDays)).map((b) => b.close), levels, summary, none };
}

export const KEY_LEVEL_KEYS = [
  'keyLevels.now', 'keyLevels.days', 'keyLevels.a11y', 'keyLevels.none', 'keyLevels.short',
  'keyLevels.name.high63', 'keyLevels.name.ma50',
  'keyLevels.high63.below', 'keyLevels.high63.at', 'keyLevels.high63.above',
  'keyLevels.ma50.below', 'keyLevels.ma50.at', 'keyLevels.ma50.above',
  'keyLevels.move.up', 'keyLevels.move.down', 'keyLevels.move.none',
  'keyLevels.summary.between', 'keyLevels.summary.above_both', 'keyLevels.summary.below_both',
] as const;

/** What crossing the level would mean, e.g. 「站上就是近 3 個月新高」. */
export function keyLevelMessage(level: KeyLevel): CardMessage {
  return { key: `keyLevels.${level.kind}.${level.price}` };
}

/** How far the price must move to get there, e.g. 「再漲 12.1% 才到」. */
export function keyLevelMove({ price, distancePct }: KeyLevel): CardMessage {
  if (price === 'at') return { key: 'keyLevels.move.none' };
  return { key: price === 'below' ? 'keyLevels.move.up' : 'keyLevels.move.down', params: { absPct: Math.abs(distancePct) } };
}
