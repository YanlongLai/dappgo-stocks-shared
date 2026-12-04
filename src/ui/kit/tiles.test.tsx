import React from 'react';
import { Text } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { cardAffordance, PRESSED_SCALE } from '../tiles/PressableCard';
import { Tile, TileGrid, TileRow, TileSection } from './index';
import { renderWithTheme } from './testing';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()), performAndroidHapticsAsync: jest.fn(() => Promise.resolve()), AndroidHaptics: { Context_Click: 'context-click' } }), { virtual: true });

// Default text size (the react-native jest mock reports fontScale 2, which takes the large-text layouts).
const mockFontScale = { value: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale.value }),
}));
afterEach(() => { mockFontScale.value = 1; });

const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 100 } } });

describe('Tile tap rule', () => {
  it('a plain number tile is static: no 「›」, no footer, not a button', () => {
    renderWithTheme(<Tile width={160} label="站上月線" value="14%" footer="還有 98 筆 ›" testID="t" />);
    expect(screen.queryByTestId('card-tap-hint')).toBeNull();
    expect(screen.queryByTestId('card-footer')).toBeNull();
    expect(screen.getByTestId('t').props.accessibilityRole).toBeUndefined();
  });

  it("kind 'static' stays static even with onPress", () => {
    renderWithTheme(<Tile width={160} label="L" value="V" kind="static" onPress={() => {}} testID="t" />);
    expect(screen.queryByTestId('card-tap-hint')).toBeNull();
  });

  it('a detail tile: tap dot, footer, button role with a hint; the whole tile is the target', () => {
    const onPress = jest.fn();
    renderWithTheme(<Tile width={320} label="市場狀態" value="風險規避" kind="detail" footer="查看今日報告 ›" onPress={onPress} accessibilityHint="打開今日報告" testID="t" />);
    expect(screen.getByTestId('card-tap-hint-chevron', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('查看今日報告 ›')).toBeTruthy();
    const tile = screen.getByTestId('t');
    expect(tile.props).toMatchObject({ accessibilityRole: 'button', accessibilityHint: '打開今日報告' });
    fireEvent.press(tile);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('press springs to 0.97; affordances per kind; accent bar only with a colour', () => {
    expect(PRESSED_SCALE).toBe(0.97);
    expect(cardAffordance('static')).toEqual({ hint: false, footer: false, tappable: false });
    renderWithTheme(<Tile width={160} label="估值" value="1097" onPress={() => {}} accessibilityHint="h" accentColor="#2E9E5B" />);
    expect(screen.getByTestId('card-accent-bar')).toBeTruthy();
  });
});

describe('TileGrid', () => {
  it('renders nothing until it knows its width, then sizes tiles by columns', () => {
    renderWithTheme(<TileGrid testID="grid">{(w) => <Text>{`${w('small')}/${w('wide')}`}</Text>}</TileGrid>);
    expect(screen.queryByText(/\//)).toBeNull();
    fireEvent(screen.getByTestId('grid'), 'layout', layout(343));
    expect(screen.getByText('167/343')).toBeTruthy();
    fireEvent(screen.getByTestId('grid'), 'layout', layout(640));
    expect(screen.getByText('154/316')).toBeTruthy();
  });

  it('packs items so a short row is filled', () => {
    renderWithTheme(<TileGrid testID="grid" items={['a', 'b', 'c'].map((k) => ({ key: k, size: 'small' as const, render: (w: number) => <Text>{`${k}:${w}`}</Text> }))} />);
    fireEvent(screen.getByTestId('grid'), 'layout', layout(343));
    expect(screen.getByText('a:167')).toBeTruthy();
    expect(screen.getByText('c:343')).toBeTruthy();
  });
});

describe('TileSection and TileRow', () => {
  it('a section has a heading label, an action, and rows', () => {
    const onAction = jest.fn();
    renderWithTheme(
      <TileSection label="自選" actionLabel="看全部" onAction={onAction}>
        <TileRow title="2330" meta="台積電" value="1,050" valueSub="+1.2%" />
        <TileRow title="2317" meta="鴻海" value="210" />
      </TileSection>,
    );
    expect(screen.getByRole('header', { name: '自選' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: '看全部' }));
    expect(onAction).toHaveBeenCalled();
    expect(screen.getByLabelText('2330, 台積電, 1,050, +1.2%')).toBeTruthy();
  });

  it('large text stacks the numbers under the title', () => {
    mockFontScale.value = 2;
    renderWithTheme(<TileRow title="AAPL" meta="Apple" value="231.5" titleLines={1} />);
    expect(screen.getByText('AAPL').props.numberOfLines).toBe(2);
  });

  it('a pressable row is a button; valueWidth fixes the numbers column', () => {
    const onPress = jest.fn();
    renderWithTheme(<TileRow title="AAPL" value="231.5" valueWidth={88} onPress={onPress} testID="r" />);
    fireEvent.press(screen.getByTestId('r'));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByText('231.5').parent?.parent?.props.style).toEqual(expect.arrayContaining([{ width: 88 }]));
  });
});
