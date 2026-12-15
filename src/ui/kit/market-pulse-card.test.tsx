import React from 'react';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { FALLING_PULSE, RISING_PULSE } from '../../mobile/__fixtures__/market-pulse';
import { MARKET_PULSE_KEYS, marketPulseModel, readMarketPulse, type MarketPulseModel, type PulseTile } from '../../mobile/market/market-pulse';
import { MARKET_DE, MARKET_ZH, translate } from './gallery/MarketSamples';
import { MarketPulseCard, type MarketPulseCardProps } from './MarketPulseCard';
import { renderWithTheme, TEST_LIGHT_COLORS, type ThemeTestOptions } from './testing';

const rising = marketPulseModel(readMarketPulse(RISING_PULSE));
const t = translate(MARKET_ZH);
const show = async (props: Partial<MarketPulseCardProps> = {}, options?: ThemeTestOptions) => {
  const view = renderWithTheme(<MarketPulseCard model={rising} sessionText="12/14 收盤" t={t} {...props} />, options);
  await act(async () => {});
  return view;
};
const hidden = { includeHiddenElements: true };
const isBack = () => screen.getByTestId('market-pulse-front', hidden).props.pointerEvents === 'none';
const back = () => within(screen.getByTestId('market-pulse-back'));
const press = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id)); }); };
const styleOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id, hidden).props.style);

beforeEach(() => {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 800, scale: 3, fontScale: 1 });
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(() => jest.restoreAllMocks());

describe('MarketPulseCard', () => {
  it('is hidden without a block or without tiles', async () => {
    const view = await show({ model: marketPulseModel(readMarketPulse({ schema_version: 2 })) });
    expect(view.toJSON()).toBeNull();
    const none = await show({ model: { ...rising!, tiles: [] } });
    expect(none.toJSON()).toBeNull();
  });

  it('front: headline, session and four spoken tiles', async () => {
    await show();
    expect(screen.getByLabelText('追蹤的股票多數走強，恐慌情緒降低')).toBeTruthy();
    expect(screen.getByText('12/14 收盤 · 追蹤的 30 檔 · 小圖近 1 個月')).toBeTruthy();
    expect(screen.getByTestId('market-pulse-tile-fear').props).toMatchObject({ accessibilityLabel: '恐慌情緒, 平靜 22, 降低, 比上週 −13 分', accessibilityHint: '點數字看走勢' });
    expect(screen.queryByTestId('market-pulse-glow')).toBeNull();
  });

  it('the last characters of a Chinese headline stay together', async () => {
    await show();
    expect(screen.getByLabelText('追蹤的股票多數走強，恐慌情緒降低').props.children).toBe('追蹤的股票多數走強，恐慌情\u2060緒\u2060降\u2060低');
  });

  it('a tile turns the card to its own trend', async () => {
    const onSelectTile = jest.fn();
    const onFlippedChange = jest.fn();
    await show({ onSelectTile, onFlippedChange });
    await press('market-pulse-tile-fear');
    expect(isBack()).toBe(true);
    expect(onSelectTile).toHaveBeenCalledWith('fear', 'tile');
    expect(onFlippedChange.mock.calls).toEqual([[true]]);
    expect(screen.getByTestId('market-pulse-segment-fear').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('market-pulse-chart').props.accessibilityLabel).toBe('恐慌情緒走勢：10/13 48，12/14 22');
    expect(back().getByText('12/14 收盤')).toBeTruthy();
  });

  it('the tabs switch without turning; a tap elsewhere turns back', async () => {
    const onFlippedChange = jest.fn();
    const onSelectTile = jest.fn();
    await show({ onFlippedChange, onSelectTile });
    await press('market-pulse-tile-bench');
    expect(back().getByText('12/14 收盤 · 當天 −0.1%')).toBeTruthy();
    await press('market-pulse-segment-breadth');
    await press('market-pulse-segment-breadth');
    expect(isBack()).toBe(true);
    expect(onFlippedChange).toHaveBeenCalledTimes(1);
    expect(onSelectTile.mock.calls).toEqual([['bench', 'tile'], ['breadth', 'segment']]);
    expect(back().getByText('超過一半的股票站上 20 天平均價，比上週多。越高代表漲的不只少數幾檔。')).toBeTruthy();
    // A near miss between two tabs is not a tap on the card.
    expect(screen.getByTestId('market-pulse-segments').props.onStartShouldSetResponder()).toBe(true);
    await press('market-pulse-surface');
    expect(isBack()).toBe(false);
    // A tap beside the tiles opens the last one again.
    await press('market-pulse-surface');
    expect(screen.getByTestId('market-pulse-segment-breadth').props.accessibilityState).toEqual({ selected: true });
  });

  it('only the price change takes the rise / fall colour, in either convention', async () => {
    const tw = { ...TEST_LIGHT_COLORS, positive: '#b3001b', negative: '#005c2e' };
    await show({ model: marketPulseModel(readMarketPulse(FALLING_PULSE)) }, { app: 'tw', colors: tw });
    expect(screen.getByText('比上週 −1.7%')).toHaveStyle({ color: '#005c2e' });
    for (const text of ['比上週 −13 點', '比上週 +13 分', '5 天平均 35% 上漲', '恐慌 88', '10%']) {
      expect(['#b3001b', '#005c2e']).not.toContain(StyleSheet.flatten(screen.getByText(text).props.style).color);
    }
  });

  it('touch targets are at least 44 and large text gets one column', async () => {
    const pairs = await show();
    expect(styleOf('market-pulse-tile-bench')).toMatchObject({ flex: 1, minHeight: 44 });
    pairs.unmount();
    await show({ t: translate(MARKET_DE) }, { app: 'us', readingScale: 2 });
    expect(styleOf('market-pulse-tile-bench')).toMatchObject({ flex: 0, minHeight: 44 });
    await press('market-pulse-tile-bench');
    expect(styleOf('market-pulse-segment-fear')).toMatchObject({ width: '100%', minHeight: 44 });
  });

  it('takes other tiles and ready-made strings', async () => {
    const own: PulseTile = {
      id: 'putCall', name: 'Put/Call', tab: 'Put/Call', value: '0.75', word: 'Same', delta: 'Last week 0.74', spark: [1, 2, 3],
      chart: { kind: 'line', values: [0.7, 0.74, 0.75], endLabel: '0.75', firstLabel: '12/1', lastLabel: '12/3', summary: 'Put/Call 0.75' },
      then: [{ key: 'now', label: 'Now', value: '0.75', now: true }], say: 'Calls trade more.',
    };
    const model: MarketPulseModel = { head: 'Quiet', subtitle: '36', tiles: [own] };
    await show({ model });
    await press('market-pulse-tile-putCall');
    expect(screen.queryByTestId('market-pulse-segments')).toBeNull();
    expect(back().getByText('Calls trade more.')).toBeTruthy();
  });

  it('keeps its place when the open tile disappears from new data', async () => {
    const view = await show({ defaultTileId: 'fear', defaultFlipped: true });
    view.rerenderWithTheme(<MarketPulseCard model={{ ...rising!, tiles: rising!.tiles.slice(0, 2) }} sessionText="" t={t} />);
    expect(screen.getByTestId('market-pulse-segment-bench').props.accessibilityState).toEqual({ selected: true });
  });
});

it('the gallery translates every key', () => {
  for (const strings of [MARKET_ZH, MARKET_DE]) expect(Object.keys(strings).sort()).toEqual([...MARKET_PULSE_KEYS].sort());
});
