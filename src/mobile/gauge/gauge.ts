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
