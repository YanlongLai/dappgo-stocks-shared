import type { ValuationHistoryPoint } from './valuation-v2';
import { layoutBandChart, nearestPointIndex, niceTicks, scalePosition, sliceHistory, xTickDateParts, zoneMapPosition } from './band-chart';

const history: ValuationHistoryPoint[] = Array.from({ length: 5 }, (_, index) => ({
  date: `2026-01-0${index + 1}`, price: 100 + index * 10, low: 90, base: 100, high: 110, zone: 'within',
}));
const size = { width: 300, height: 200 };

test('lays out the band, median and price inside the plot area', () => {
  const layout = layoutBandChart(history, size)!;
  expect(layout.plot).toEqual({ left: 8, right: 256, top: 8, bottom: 180 });
  expect(layout.points).toHaveLength(5);
  expect(layout.points[0].x).toBe(8);
  expect(layout.points[4].x).toBe(256);
  // A rising price moves up the screen (smaller y).
  expect(layout.points[4].yPrice).toBeLessThan(layout.points[0].yPrice);
  for (const point of layout.points) {
    expect(point.yPrice).toBeGreaterThanOrEqual(layout.plot.top);
    expect(point.yPrice).toBeLessThanOrEqual(layout.plot.bottom);
  }
  expect(layout.bandPath.startsWith('M8,')).toBe(true);
  expect(layout.bandPath.endsWith('Z')).toBe(true);
  expect(layout.bandPath.match(/[ML]/g)).toHaveLength(10);
  expect(layout.pricePath.match(/[ML]/g)).toHaveLength(5);
  expect(layout.xTicks.at(-1)!.date).toBe('2026-01-05');
  expect(layout.yTicks.length).toBeGreaterThanOrEqual(2);
});

test('refuses a chart it cannot draw', () => {
  expect(layoutBandChart(history.slice(0, 1), size)).toBeNull();
  expect(layoutBandChart(history, { width: 0, height: 200 })).toBeNull();
  expect(layoutBandChart(history, { width: 40, height: 20 })).toBeNull();
});

test('a flat series still gets a drawable scale', () => {
  const flat = history.map(point => ({ ...point, price: 100, low: 100, base: 100, high: 100 }));
  const layout = layoutBandChart(flat, size)!;
  expect(Number.isFinite(layout.points[0].yPrice)).toBe(true);
  expect(layout.pricePath).not.toContain('NaN');
});

test('the crosshair snaps to the nearest week and stays inside the plot', () => {
  const layout = layoutBandChart(history, size)!;
  expect(nearestPointIndex(layout, -50)).toBe(0);
  expect(nearestPointIndex(layout, 9999)).toBe(4);
  expect(nearestPointIndex(layout, 132)).toBe(2);
  expect(nearestPointIndex(layout, 100)).toBe(1);
});

test('time range switch keeps the most recent weeks', () => {
  expect(sliceHistory(history, 3).map(point => point.date)).toEqual(['2026-01-03', '2026-01-04', '2026-01-05']);
  expect(sliceHistory(history, 999)).toHaveLength(5);
  expect(sliceHistory(history, 0)).toHaveLength(2);
});

test('ticks are round numbers inside the range', () => {
  expect(niceTicks(0, 100)).toEqual([0, 25, 50, 75, 100]);
  expect(niceTicks(87, 163)).toEqual([100, 120, 140, 160]);
  expect(niceTicks(5, 5)).toEqual([5]);
  for (const tick of niceTicks(0.31, 0.47)) expect(tick).toBeGreaterThanOrEqual(0.31);
});

test('a marker outside its range widens the scale instead of leaving the track', () => {
  expect(scalePosition(15, 10, 20)).toBe(0.5);
  expect(scalePosition(30, 10, 20)).toBe(1);
  expect(scalePosition(5, 10, 20)).toBe(0);
  expect(scalePosition(7, 7, 7)).toBe(0.5);
});

test('the zone map pins extreme gaps to its edges', () => {
  expect(zoneMapPosition(0)).toBe(0.5);
  expect(zoneMapPosition(-60)).toBe(0);
  expect(zoneMapPosition(-300)).toBe(0);
  expect(zoneMapPosition(120)).toBe(1);
  expect(zoneMapPosition(30)).toBe(0.75);
});

describe('x-axis date parts', () => {
  const span = (first: string, last: string) => [{ ...history[0], date: first }, { ...history[4], date: last }];

  test('a short window labels days, so ticks in one month differ', () => {
    expect(xTickDateParts(span('2026-10-19', '2026-11-20'))).toEqual({ month: 'short', day: 'numeric' });
  });

  test('a long window labels month with a four-digit year', () => {
    expect(xTickDateParts(span('2025-11-21', '2026-11-20'))).toEqual({ year: 'numeric', month: 'short' });
  });

  test('unreadable dates fall back to month and year', () => {
    expect(xTickDateParts(span('', 'not-a-date'))).toEqual({ year: 'numeric', month: 'short' });
  });
});
