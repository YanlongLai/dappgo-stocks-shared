import React from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { act, screen } from '@testing-library/react-native';
import { SparkLine } from './SparkLine';
import { renderWithTheme } from './testing';
import { endLabelTops, TrendLine, TREND_DRAW_MS, trendDomain, type TrendLineProps } from './TrendLine';

const base: TrendLineProps = { values: [10, 20, 15, 30], endLabel: '30%', firstLabel: '10/13', lastLabel: '12/14', accessibilityLabel: 'From 10 to 30' };
const chart = (props: Partial<TrendLineProps> = {}) => <TrendLine {...base} {...props} />;
const settle = () => act(async () => {});
const offset = () => StyleSheet.flatten(screen.getByTestId('trend-line-draw').props.style).transform[0].translateX;

let timing: jest.SpyInstance;
const reduceMotion = (value: Promise<boolean>) => jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(value);
beforeEach(() => { jest.useFakeTimers(); timing = jest.spyOn(Animated, 'timing'); reduceMotion(Promise.resolve(false)); });
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('TrendLine', () => {
  it('is one picture with the summary, dates and the reference explained under it', async () => {
    renderWithTheme(chart({ reference: { value: 50, label: 'half' }, markers: [1, 2], domain: [0, 100] }));
    await settle();
    expect(screen.getByTestId('trend-line').props).toMatchObject({ accessible: true, accessibilityLabel: 'From 10 to 30' });
    for (const text of ['10/13', '12/14', 'half', '30%']) expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getByTestId('trend-line-reference')).toBeTruthy();
    expect(screen.getByTestId('trend-line-marker-1')).toBeTruthy();
    expect(screen.getByTestId('trend-line-marker-2')).toBeTruthy();
  });

  it('names the panic band and the calm end', async () => {
    renderWithTheme(chart({ domain: [0, 100], band: { from: 70, label: 'Panic', lowLabel: 'Calm' } }));
    await settle();
    expect(screen.getByTestId('trend-line-band').props.height).toBeGreaterThan(20);
    expect(screen.getByText('Panic')).toBeTruthy();
    expect(screen.getByText('Calm')).toBeTruthy();
  });

  it('labels two lines at their ends and bridges a missing close', async () => {
    renderWithTheme(chart({ name: 'SPY', second: { values: [0, null, 4, 29], name: 'QQQ', endLabel: '+29%' } }));
    await settle();
    const top = (i: number) => StyleSheet.flatten(screen.getByTestId(`trend-line-end-${i}`).props.style).top as number;
    expect(Math.abs(top(0) - top(1))).toBeGreaterThanOrEqual(30);
    expect(screen.getByText('QQQ')).toBeTruthy();
  });

  it('draws nothing without two values', () => {
    renderWithTheme(chart({ values: [null, 3] }));
    expect(screen.queryByTestId('trend-line')).toBeNull();
  });

  it('draws itself once', async () => {
    const view = renderWithTheme(chart({ drawDelayMs: 350 }));
    expect(offset()).not.toBe(0);
    await settle();
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 1, duration: TREND_DRAW_MS, delay: 350, useNativeDriver: true }));
    view.rerenderWithTheme(chart({ values: [1, 2, 3, 4] }));
    await settle();
    expect(timing).toHaveBeenCalledTimes(1);
  });

  it('just appears with Reduce Motion, without draw, or when the setting never answers', async () => {
    reduceMotion(Promise.resolve(true));
    const first = renderWithTheme(chart());
    await settle();
    first.rerenderWithTheme(chart());
    expect(offset()).toBe(0);
    first.unmount();

    reduceMotion(Promise.resolve(false));
    const second = renderWithTheme(chart({ draw: false }));
    await settle();
    expect(offset()).toBe(0);
    second.unmount();

    reduceMotion(new Promise(() => undefined));
    const third = renderWithTheme(chart());
    act(() => { jest.advanceTimersByTime(400); });
    third.rerenderWithTheme(chart({ endLabel: '31%' }));
    expect(offset()).toBe(0);
    expect(timing).not.toHaveBeenCalled();
  });
});

it('the axis holds the data and the reference; end labels stay apart and inside', () => {
  const [lo, hi] = trendDomain([[4, null, 8]], 0);
  expect(lo).toBeLessThan(0);
  expect(hi).toBeGreaterThan(8);
  expect(trendDomain([[5, 5]])[0]).toBeLessThan(5);
  expect(endLabelTops([100, 98], 30, 114)).toEqual([84, 54]);
  expect(endLabelTops([10, 90], 30, 114)).toEqual([0, 75]);
  expect(endLabelTops([2], 15, 114)).toEqual([0]);
});

it('SparkLine bars: the last bar is solid', () => {
  renderWithTheme(<SparkLine prices={[1, 5, 3]} color="#123456" mode="bars" accessibilityLabel="bars" />);
  const opacities = JSON.stringify(screen.toJSON()).match(/"opacity":[\d.]+/g);
  expect(opacities).toEqual(['"opacity":0.35', '"opacity":0.35', '"opacity":1']);
});
