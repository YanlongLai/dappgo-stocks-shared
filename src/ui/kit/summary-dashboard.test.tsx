import React from 'react';
import { Text } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { DashboardBlocks, MarketQuad, MyStocksList, VerdictTile } from './index';
import { renderWithTheme, TEST_LIGHT_COLORS } from './testing';

const layout = (width: number) => ({ nativeEvent: { layout: { width, height: 0, x: 0, y: 0 } } });

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()), performAndroidHapticsAsync: jest.fn(() => Promise.resolve()), AndroidHaptics: { Context_Click: 'context-click' } }), { virtual: true });

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));

describe('VerdictTile', () => {
  const base = { width: 340, label: '市場狀態', noData: '資料不足', footer: '查看今日報告 ›', accessibilityHint: '打開今日報告' };

  it('shows the regime, the sentence, the benchmark and where the tap goes', () => {
    const onPress = jest.fn();
    const onBench = jest.fn();
    renderWithTheme(
      <VerdictTile
        {...base}
        regime="風險規避"
        tone="negative"
        line="波動偏高，34% 的股票站上月線。不過今天 26 檔上漲、18 檔下跌。"
        benchmark={{ text: 'QQQ 650.05', change: '▲ +0.91%', changeColor: '#0a0', onPress: onBench, accessibilityHint: '打開個股頁' }}
        onPress={onPress}
      />,
    );
    expect(screen.getByText('風險規避').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ color: TEST_LIGHT_COLORS.negative })]));
    expect(screen.getByText(/不過今天 26 檔上漲/).props.numberOfLines).toBe(3);
    expect(screen.getByText('查看今日報告 ›')).toBeTruthy();
    fireEvent.press(screen.getByTestId('tile-verdict'));
    expect(onPress).toHaveBeenCalledTimes(1);
    const bench = screen.getByTestId('tile-verdict-benchmark');
    expect(bench.props.accessibilityRole).toBe('link');
    fireEvent.press(bench);
    expect(onBench).toHaveBeenCalledTimes(1);
  });

  it('degrades without a regime, a sentence or a benchmark', () => {
    renderWithTheme(<VerdictTile {...base} onPress={jest.fn()} />);
    expect(screen.getByText('資料不足')).toBeTruthy();
    expect(screen.queryByTestId('tile-verdict-benchmark')).toBeNull();
  });
});

describe('MyStocksList', () => {
  it('renders a row per stock and opens it', () => {
    const open = jest.fn();
    renderWithTheme(
      <MyStocksList
        rowHint="打開個股頁"
        rows={[
          { symbol: 'MSFT', meta: '訊號 中性 → 偏多', price: '476.85', change: '▲ +3.46%', changeColor: '#0a0', onPress: () => open('MSFT') },
          { symbol: 'TSLA', meta: 'Tesla Inc.', price: null, change: null, onPress: () => open('TSLA') },
        ]}
      />,
    );
    expect(screen.getByText('訊號 中性 → 偏多')).toBeTruthy();
    expect(screen.getByText('—')).toBeTruthy();
    const row = screen.getByTestId('my-stocks-list-row-MSFT');
    expect(row.props.accessibilityHint).toBe('打開個股頁');
    fireEvent.press(row);
    expect(open).toHaveBeenCalledWith('MSFT');
  });
});

describe('MarketQuad', () => {
  it('shows at most four tiles; only tiles with a tap are buttons', () => {
    const go = jest.fn();
    renderWithTheme(
      <MarketQuad
        tiles={[
          { key: 'breadth', label: '漲跌家數', value: '26 : 18', sub: '34% 站上月線' },
          { key: 'signals', label: '訊號', value: '6 : 0', sub: '中性 37 檔', onPress: go, accessibilityHint: '打開個股訊號' },
          { key: 'sectors', label: '類股', value: '工業', sub: '▲ +5.61%', second: { text: '金融', value: '▼ -1.14%', valueColor: '#c00' } },
          { key: 'own', label: '選擇權 Put/Call', value: '0.64', sub: '買權成交較多' },
          { key: 'extra', label: '第五格', value: 'x' },
        ]}
      />,
    );
    fireEvent(screen.getByTestId('market-quad'), 'layout', layout(343));
    expect(screen.queryByText('第五格')).toBeNull();
    expect(screen.getByTestId('market-quad-sectors-second')).toBeTruthy();
    expect(screen.getByText(/▼ -1.14%/)).toBeTruthy();
    expect(screen.getByTestId('market-quad-breadth').props.accessibilityRole).not.toBe('button');
    fireEvent.press(screen.getByTestId('market-quad-signals'));
    expect(go).toHaveBeenCalledTimes(1);
  });
});

describe('DashboardBlocks', () => {
  const blocks = {
    verdict: <Text>verdict</Text>,
    myStocks: <Text>mine</Text>,
    valuation: null,
    market: <Text>market</Text>,
  };
  const order = () => screen.getAllByText(/^(verdict|mine|market)$/).map((node) => node.props.children);

  it('uses the default order and skips an empty block', () => {
    renderWithTheme(<DashboardBlocks blocks={blocks} />);
    expect(order()).toEqual(['verdict', 'mine', 'market']);
  });

  it('follows a configured order and never drops a block', () => {
    renderWithTheme(<DashboardBlocks order={['market', 'nope', 'market']} blocks={blocks} />);
    expect(order()).toEqual(['market', 'verdict', 'mine']);
  });
});
