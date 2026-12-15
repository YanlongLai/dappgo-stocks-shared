/** ZoneMeter rules: zones, colours and label placement. Pure. */
import { VALUATION_METER_COLORS } from '../../mobile/valuation/zone-palette';
import { readableInk } from './contrast';
import type { UIColors } from './theme';

/** `direction` = fall / neutral / rise; `valuation` = low / fair / high. */
export type ZoneMeterKind = 'direction' | 'valuation';
export type MeterZone = 'low' | 'mid' | 'high';

const THIRD = 1 / 3;
const EPS = 1e-6;

/** Which third of the bar a 0..1 position is in; the borders belong to the middle. */
export function meterZone(position: number): MeterZone {
  if (position < THIRD - EPS) return 'low';
  if (position > 2 * THIRD + EPS) return 'high';
  return 'mid';
}

/** 0..1, or null for a value that cannot be drawn. */
export function clampPosition(position: number): number | null {
  return Number.isFinite(position) ? Math.min(1, Math.max(0, position)) : null;
}

/**
 * A price on the valuation meter: the range fills the middle third, with one
 * range width of room on each side, so the zone under the knob always agrees
 * with `priceBand`. Null for an unusable range.
 */
export function valuationMeterPosition(price: number, low: number, high: number): number | null {
  if (![price, low, high].every(Number.isFinite) || !(high > low)) return null;
  return clampPosition((price - low) / (high - low) / 3 + THIRD);
}

/** Bar colour of a zone, and the same colour readable as text on the card. */
export function meterColors(kind: ZoneMeterKind, zone: MeterZone, colors: UIColors): { fill: string; ink: string } {
  const fill = kind === 'valuation'
    ? VALUATION_METER_COLORS[zone === 'low' ? 'below' : zone === 'high' ? 'above' : 'within']
    : zone === 'low' ? colors.negative : zone === 'high' ? colors.positive : colors.textMuted;
  return { fill, ink: readableInk(fill, colors.card) };
}

/** Text width guess used until the label is measured: full-width glyphs 1 em, others 0.62 em. */
export function estimateTextWidth(text: string, fontSize: number): number {
  let em = 0;
  for (const ch of text) em += (ch.codePointAt(0) ?? 0) > 0x2e7f ? 1 : 0.62;
  return em * fontSize;
}

/** Left edge of a label centred on `position`, pushed back inside the bar (plus `overhang` on each side). */
export function labelLeft(position: number, barWidth: number, labelWidth: number, overhang = 0): number {
  const left = position * barWidth - labelWidth / 2;
  return Math.max(0 - overhang, Math.min(left, barWidth + overhang - labelWidth));
}

/** Whether the three words fit on one line with the middle one centred. */
export function tickLabelsFit(labels: { low: string; mid: string; high: string }, barWidth: number, fontSize: number, gap = 8): boolean {
  const [low, mid, high] = [labels.low, labels.mid, labels.high].map((t) => estimateTextWidth(t, fontSize));
  return Math.max(low, high) <= (barWidth - mid) / 2 - gap;
}

export interface PlacedMark { left: number; lane: number }

/**
 * Places labels over a bar. Labels keep their tick's position (only the label
 * is pushed in at the ends); one that would touch its neighbour goes up a
 * lane. Two lanes are enough unless three or more sit together.
 */
export function placeMarks(
  marks: readonly { position: number; width: number }[], barWidth: number, gap = 4,
): { placed: PlacedMark[]; lanes: number } {
  const placed: PlacedMark[] = new Array(marks.length);
  const laneRight: number[] = [];
  const order = marks.map((_, i) => i).sort((a, b) => marks[a].position - marks[b].position || a - b);
  for (const i of order) {
    const left = labelLeft(marks[i].position, barWidth, marks[i].width);
    let lane = laneRight.findIndex((right) => left >= right + gap);
    if (lane < 0) lane = laneRight.length;
    laneRight[lane] = left + marks[i].width;
    placed[i] = { left, lane };
  }
  return { placed, lanes: laneRight.length };
}
