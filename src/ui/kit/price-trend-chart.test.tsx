import React from 'react';
import { renderWithTheme as render } from './testing';
import { chartDomain, PriceTrendChart, recentCloses } from './PriceTrendChart';
import { SparkLine, sparkPoints } from './SparkLine';
import { render as rawRender } from '@testing-library/react-native';

const points = Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(i + 1).padStart(2, '0')}`, close: 100 + (i % 5) }));

it('keeps the last thirty finite closes, oldest first and de-duplicated', () => {
  const bars = [{ d: '2026-09-30', c: 90 }, ...points.map((p) => ({ d: p.date, c: p.close })), { d: '2026-10-31', c: Number.NaN }, { d: '2026-10-30', c: 104 }];
  const out = recentCloses(bars, (b) => ({ date: b.d, close: b.c }));
  expect(out).toHaveLength(30);
  expect(out[0].date).toBe('2026-10-01');
  expect(out[29]).toEqual({ date: '2026-10-30', close: 104 });
});

it('scales to the prices; a distant alert does not flatten the trend', () => {
  const [lo, hi] = chartDomain(points, [{ id: 'far', price: 40, direction: 'below' }]);
  expect(lo).toBeGreaterThan(95);
  expect(hi).toBeLessThan(110);
});

it('widens to include an alert close to the range', () => {
  const [, hi] = chartDomain(points, [{ id: 'near', price: 106, direction: 'above' }]);
  expect(hi).toBeGreaterThan(106);
});

it('renders and hides without enough history', () => {
  expect(render(<PriceTrendChart points={points} alerts={[{ id: 'a', price: 40, direction: 'below' }]} />).getByTestId('price-trend-chart')).toBeTruthy();
  expect(render(<PriceTrendChart points={points.slice(0, 1)} />).queryByTestId('price-trend-chart')).toBeNull();
});

it('shows the period change, range position and the three facts', () => {
  const history = Array.from({ length: 40 }, (_, i) => ({
    date: `2026-09-${String(i + 1).padStart(2, '0')}`.replace(/-09-(3[1-9]|4\d)$/, (m) => `-10-${String(Number(m.slice(4)) - 30).padStart(2, '0')}`),
    close: i === 35 ? 80 : 100 + i * 0.5,
    volume: i === 35 ? 9_000_000 : 1_000_000,
  }));
  const view = render(<PriceTrendChart points={history.slice(-30)} history={history} />);
  expect(view.getByTestId('price-trend-change').props.children[0]).toMatch(/^▲ \+/);
  expect(view.getByTestId('price-trend-change').props.children[0]).toMatch(/\.\d\d%$/);
  const short = render(<PriceTrendChart points={history.slice(-30)} history={history} changeDecimals={1} testID="short" />);
  expect(short.getByTestId('price-trend-change').props.children[0]).toMatch(/\D\d+\.\d%$/);
  const facts = view.getByTestId('price-trend-facts');
  expect(facts).toBeTruthy();
  expect(view.getByText('$80.00')).toBeTruthy();
});

it('uses the app formatter and alert colours when given', () => {
  const fmt = jest.fn((v: number) => v.toFixed(1));
  const view = render(<PriceTrendChart points={points} alerts={[{ id: 'a', price: 103, direction: 'above' }]} alertColors={['#111111', '#222222', '#333333']} formatNumber={fmt} />);
  expect(fmt).toHaveBeenCalled();
  expect(view.getByTestId('price-trend-chart')).toBeTruthy();
});

describe('SparkLine', () => {
  it('maps values into the box, last point on the right edge', () => {
    const { points: pts, endX, endY } = sparkPoints([1, 3, 2], 80, 32);
    expect(pts.split(' ')).toHaveLength(3);
    expect(endX).toBe(78);
    expect(endY).toBeGreaterThan(2);
  });

  it('draws nothing for fewer than two values, an endpoint dot on request, and a label when standalone', () => {
    expect(rawRender(<SparkLine prices={[1]} color="#00aa00" />).toJSON()).toBeNull();
    const dot = rawRender(<SparkLine prices={[1, 2, 3]} color="#00aa00" endpoint />);
    expect(JSON.stringify(dot.toJSON())).toContain('"r":2');
    const labelled = rawRender(<SparkLine prices={[1, 2]} color="#00aa00" accessibilityLabel="Up 2%" />);
    expect(labelled.getByLabelText('Up 2%')).toBeTruthy();
  });
});
