/**
 * Model for the shared gauge: one scale, one marker, one word. A reading is a
 * position from 0 (weak, few, bearish) to 1 (strong, many, bullish) on five
 * equal segments. The direction is the same everywhere, so a user learns it
 * once. No React, no native modules.
 *
 * Only readings that really move belong on a gauge. Measured on 35 US report
 * days (2026-10-21 to 2026-12-08): the share of rising stocks reached all five
 * segments and the share above the 20-day average four of them, but the
 * market's bullish-minus-bearish signal count never left the middle (bearish
 * was 0 every day), so that one stays a number.
 */

export const GAUGE_SEGMENTS = 5;
export type GaugeSegment = 0 | 1 | 2 | 3 | 4;
export type GaugeTone = 'negative' | 'mild_negative' | 'neutral' | 'mild_positive' | 'positive';

export interface GaugeReading {
  /** 0–1 along the scale. */
  position: number;
  segment: GaugeSegment;
  tone: GaugeTone;
}

const TONES: readonly GaugeTone[] = ['negative', 'mild_negative', 'neutral', 'mild_positive', 'positive'];
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The segment a position falls in; cut points at 0.2, 0.4, 0.6 and 0.8 belong to the higher segment. */
export function gaugeSegment(position: number): GaugeSegment {
  const clamped = Math.max(0, Math.min(1, position));
  return Math.min(GAUGE_SEGMENTS - 1, Math.floor(clamped * GAUGE_SEGMENTS)) as GaugeSegment;
}

/** A reading from a 0–1 position; null when there is no number. */
export function gaugeAt(position: number | null | undefined): GaugeReading | null {
  if (!finite(position)) return null;
  const clamped = Math.max(0, Math.min(1, position));
  const segment = gaugeSegment(clamped);
  return { position: clamped, segment, tone: TONES[segment] };
}

/** A reading from a share, e.g. rising stocks out of rising plus falling. Null without a whole. */
export function shareGauge(part: number | null | undefined, whole: number | null | undefined): GaugeReading | null {
  if (!finite(part) || !finite(whole) || whole <= 0 || part < 0) return null;
  return gaugeAt(part / whole);
}

/** A reading from a percentage, 0–100. */
export function percentGauge(percent: number | null | undefined): GaugeReading | null {
  return finite(percent) ? gaugeAt(percent / 100) : null;
}

/** A reading from one of the five tones: the middle of that tone's segment. */
export function toneGauge(tone: GaugeTone | null | undefined): GaugeReading | null {
  const segment = tone ? TONES.indexOf(tone) : -1;
  return segment < 0 ? null : gaugeAt((segment + 0.5) / GAUGE_SEGMENTS);
}

const VERDICT_TONE: Record<string, GaugeTone> = {
  SELL: 'negative', AVOID: 'mild_negative', WATCH: 'neutral', HOLD: 'mild_positive', BUY: 'positive',
};

/** A reading from a stock's signal verdict (SELL … BUY); null for anything else. */
export function verdictGauge(verdict: string | null | undefined): GaugeReading | null {
  return toneGauge(verdict ? VERDICT_TONE[verdict.toUpperCase()] ?? null : null);
}

// ── Trend: where the reading was, and how fast it moved ─────────────────────

export type GaugeTrendDirection = 'up' | 'down' | 'steady';

export interface GaugeTrend {
  /** 0–1: where the marker was. */
  from: number;
  direction: GaugeTrendDirection;
  /** 0 steady, 1 moving, 2 moving fast. */
  pace: 0 | 1 | 2;
}

/**
 * Scale distance that counts as moving and as moving fast. Measured on the
 * share above the 20-day average over 35 US report days with a 5-day look
 * back: at 0.15 / 0.30 the label changed on 10 of 34 days (23 steady, 8
 * moving, 4 fast); at 0.10 / 0.20 it changed on 20 of 34, too jumpy to trust.
 */
export const GAUGE_TREND_TURN = 0.15;
export const GAUGE_TREND_FAST = 0.3;

/** How a reading moved from an earlier position to now; null without both. * Both inputs are positions 0–1 (as `GaugeReading.position`), not percents:
 * pass `pct / 100` for a share given in percent.
 */
export function gaugeTrend(
  now: number | null | undefined,
  before: number | null | undefined,
  thresholds: { turn?: number; fast?: number } = {},
): GaugeTrend | null {
  if (!finite(now) || !finite(before)) return null;
  const turn = thresholds.turn ?? GAUGE_TREND_TURN;
  const fast = thresholds.fast ?? GAUGE_TREND_FAST;
  const from = Math.max(0, Math.min(1, before));
  const delta = Math.max(0, Math.min(1, now)) - from;
  const size = Math.abs(delta);
  // A hair of tolerance so 0.15 computed as 0.15000000000000002 still counts.
  const pace = size + 1e-9 >= fast ? 2 : size + 1e-9 >= turn ? 1 : 0;
  return { from, direction: pace === 0 ? 'steady' : delta > 0 ? 'up' : 'down', pace };
}

/** A signal verdict's move: one step is moving, two or more is fast. Null unless both are known and differ. */
export function verdictTrend(from: string | null | undefined, to: string | null | undefined): GaugeTrend | null {
  const a = verdictGauge(from);
  const b = verdictGauge(to);
  if (!a || !b || a.segment === b.segment) return null;
  const steps = Math.abs(b.segment - a.segment);
  return { from: a.position, direction: b.segment > a.segment ? 'up' : 'down', pace: steps >= 2 ? 2 : 1 };
}

/** The trend as arrows along the scale: right is stronger. Empty when steady or unknown. */
export function gaugeTrendArrows(trend: GaugeTrend | null | undefined): '' | '›' | '››' | '‹' | '‹‹' {
  if (!trend || trend.pace === 0) return '';
  if (trend.direction === 'up') return trend.pace === 2 ? '››' : '›';
  return trend.pace === 2 ? '‹‹' : '‹';
}

/**
 * Share of stocks whose close is above their own average, as the engine's
 * breadth score counts it, `offset` trading days back (0 = latest). Each
 * stock needs `window` closes ending there. Null when no stock has enough.
 * On 35 US report days this matched the engine's number within 1 point.
 */
export function shareAboveAverage(closesBySymbol: readonly (readonly unknown[])[], offset = 0, window = 20): number | null {
  if (!Number.isInteger(offset) || offset < 0 || window < 1) return null;
  let counted = 0;
  let above = 0;
  for (const raw of closesBySymbol) {
    if (!Array.isArray(raw)) continue;
    const closes = raw.filter(finite);
    const end = closes.length - offset;
    if (end < window) continue;
    let sum = 0;
    for (let i = end - window; i < end; i += 1) sum += closes[i];
    counted += 1;
    if (closes[end - 1] > sum / window) above += 1;
  }
  return counted > 0 ? (above / counted) * 100 : null;
}
