import type { ValuationHistoryPoint } from './valuation-v2';

/** Pure geometry for the price-against-range chart. No React, no SVG imports. */
export interface BandChartSize { width: number; height: number; padLeft?: number; padRight?: number; padTop?: number; padBottom?: number }
export interface BandChartLayout {
  /** Closed polygon between the low and high lines. */
  bandPath: string;
  medianPath: string;
  pricePath: string;
  yTicks: Array<{ y: number; value: number }>;
  xTicks: Array<{ x: number; date: string }>;
  points: Array<{ x: number; yPrice: number; point: ValuationHistoryPoint }>;
  plot: { left: number; right: number; top: number; bottom: number };
}

const round = (value: number) => Math.round(value * 10) / 10;

/** Last `weeks` weekly points (the chart's 1y / 3y / 5y switch). */
export function sliceHistory(history: readonly ValuationHistoryPoint[], weeks: number): ValuationHistoryPoint[] {
  return history.slice(-Math.max(2, weeks));
}

/** "Nice" tick values covering [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!(max > min)) return [min];
  const rawStep = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map(m => m * magnitude).find(candidate => candidate >= rawStep) ?? rawStep;
  const first = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let value = first; value <= max + step * 1e-9; value += step) ticks.push(Number(value.toPrecision(12)));
  return ticks;
}

const DAY_MS = 86_400_000;
/** Windows up to this many days label the axis with days; longer ones with month and year. */
export const DAY_LABEL_MAX_SPAN_DAYS = 120;

/**
 * Date parts for the x-axis labels. A short window (the 30-day preview) needs
 * the day, or every tick reads the same month. A long window shows the month
 * with a four-digit year: "Nov 26" reads as a day of the month.
 */
export function xTickDateParts(history: readonly ValuationHistoryPoint[]): Intl.DateTimeFormatOptions {
  const first = Date.parse(history[0]?.date ?? '');
  const last = Date.parse(history[history.length - 1]?.date ?? '');
  const spanDays = Number.isFinite(first) && Number.isFinite(last) ? (last - first) / DAY_MS : Infinity;
  return spanDays <= DAY_LABEL_MAX_SPAN_DAYS
    ? { month: 'short', day: 'numeric' }
    : { year: 'numeric', month: 'short' };
}

export function layoutBandChart(history: readonly ValuationHistoryPoint[], size: BandChartSize): BandChartLayout | null {
  if (history.length < 2 || size.width <= 0 || size.height <= 0) return null;
  const left = size.padLeft ?? 8; const right = size.width - (size.padRight ?? 44);
  const top = size.padTop ?? 8; const bottom = size.height - (size.padBottom ?? 20);
  if (right <= left || bottom <= top) return null;
  const values = history.flatMap(point => [point.price, point.low, point.high]);
  const lowest = Math.min(...values); const highest = Math.max(...values);
  const margin = (highest - lowest || highest || 1) * 0.06;
  const min = Math.max(0, lowest - margin); const max = highest + margin;
  const x = (index: number) => left + ((right - left) * index) / (history.length - 1);
  const y = (value: number) => bottom - ((bottom - top) * (value - min)) / (max - min);
  const line = (pick: (point: ValuationHistoryPoint) => number) =>
    history.map((point, index) => `${index === 0 ? 'M' : 'L'}${round(x(index))},${round(y(pick(point)))}`).join(' ');
  const upper = history.map((point, index) => `${index === 0 ? 'M' : 'L'}${round(x(index))},${round(y(point.high))}`).join(' ');
  const lower = [...history.keys()].reverse().map(index => `L${round(x(index))},${round(y(history[index].low))}`).join(' ');
  const tickEvery = Math.max(1, Math.floor((history.length - 1) / 3));
  return {
    bandPath: `${upper} ${lower} Z`,
    medianPath: line(point => point.base),
    pricePath: line(point => point.price),
    yTicks: niceTicks(min, max).map(value => ({ y: round(y(value)), value })),
    xTicks: history.flatMap((point, index) =>
      (index % tickEvery === 0 && index + tickEvery / 2 < history.length) || index === history.length - 1
        ? [{ x: round(x(index)), date: point.date }] : []),
    points: history.map((point, index) => ({ x: round(x(index)), yPrice: round(y(point.price)), point })),
    plot: { left, right, top, bottom },
  };
}

/** Index of the point nearest a touch at `touchX` (for the crosshair). */
export function nearestPointIndex(layout: BandChartLayout, touchX: number): number {
  const { left, right } = layout.plot;
  const clamped = Math.min(right, Math.max(left, touchX));
  return Math.round(((clamped - left) / (right - left)) * (layout.points.length - 1));
}

/**
 * Position (0–1) of a value on a horizontal scale that always shows the whole
 * range [min, max] plus the value itself, so a marker never leaves the track.
 */
export function scalePosition(value: number, min: number, max: number): number {
  const low = Math.min(min, value); const high = Math.max(max, value);
  return high > low ? (value - low) / (high - low) : 0.5;
}

/** Where a stock sits on the hub's "below ◄ range ► above" axis; gaps beyond ±cap pin to the edge. */
export function zoneMapPosition(gapPct: number, capPct = 60): number {
  const clamped = Math.min(capPct, Math.max(-capPct, gapPct));
  return (clamped + capPct) / (2 * capPct);
}
