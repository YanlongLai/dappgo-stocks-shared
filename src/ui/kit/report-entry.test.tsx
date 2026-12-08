import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { CollapsibleListHeader, ReportEntryTile, reportEntryToneColor, type ReportEntryLabels } from './index';
import { renderWithTheme, TEST_DARK_COLORS } from './testing';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()), performAndroidHapticsAsync: jest.fn(() => Promise.resolve()), AndroidHaptics: { Context_Click: 'context-click' } }), { virtual: true });

const mockFontScale = { value: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale.value }),
}));

const labels: ReportEntryLabels = {
  title: '市場狀態',
  noData: '資料不足',
  reportFooter: '查看今日報告 ›',
  reportHint: '打開今日報告',
  fallbackFooter: '打開 ›',
  fallbackHint: '打開個股訊號',
};

describe('ReportEntryTile', () => {
  it('with a report: footer names the report and the tap opens it', () => {
    const onOpenReport = jest.fn();
    const onFallback = jest.fn();
    renderWithTheme(<ReportEntryTile width={320} regime="風險規避" tone="negative" line="跌多於漲" onOpenReport={onOpenReport} onFallback={onFallback} labels={labels} />);
    expect(screen.getByText('查看今日報告 ›')).toBeTruthy();
    expect(screen.getByText('跌多於漲')).toBeTruthy();
    const tile = screen.getByTestId('tile-regime');
    expect(tile.props.accessibilityHint).toBe('打開今日報告');
    fireEvent.press(tile);
    expect(onOpenReport).toHaveBeenCalledTimes(1);
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('without a report: footer does not promise one and the tap goes to the fallback', () => {
    const onFallback = jest.fn();
    renderWithTheme(<ReportEntryTile width={320} regime="中性" tone="neutral" onFallback={onFallback} labels={labels} />);
    expect(screen.queryByText('查看今日報告 ›')).toBeNull();
    expect(screen.getByText('打開 ›')).toBeTruthy();
    const tile = screen.getByTestId('tile-regime');
    expect(tile.props.accessibilityHint).toBe('打開個股訊號');
    fireEvent.press(tile);
    expect(onFallback).toHaveBeenCalledTimes(1);
  });

  it('no regime yet: shows the no-data word in the heading colour', () => {
    renderWithTheme(<ReportEntryTile width={320} regime={null} tone="negative" onFallback={() => {}} labels={labels} />, { isDark: true });
    const value = screen.getByText('資料不足');
    expect(JSON.stringify(value.props.style)).toContain(TEST_DARK_COLORS.textHeading);
  });

  it('tone colours follow the app palette', () => {
    const c = TEST_DARK_COLORS;
    expect(reportEntryToneColor('positive', c)).toBe(c.positive);
    expect(reportEntryToneColor('mild_positive', c)).toBe(c.positive);
    expect(reportEntryToneColor('mild_negative', c)).toBe(c.gold);
    expect(reportEntryToneColor('negative', c)).toBe(c.negative);
    expect(reportEntryToneColor('neutral', c)).toBe(c.textHeading);
    expect(reportEntryToneColor(null, c)).toBe(c.textHeading);
  });
});

describe('CollapsibleListHeader', () => {
  it('shows the count, reports its state and toggles', () => {
    const onToggle = jest.fn();
    const { rerenderWithTheme } = renderWithTheme(<CollapsibleListHeader title="個股詳細" count={44} expanded={false} onToggle={onToggle} testID="h" />);
    expect(screen.getByText('個股詳細 (44)')).toBeTruthy();
    expect(screen.getByText('icon:chevron-down', { includeHiddenElements: true })).toBeTruthy();
    const row = screen.getByTestId('h');
    expect(row.props.accessibilityState).toEqual({ expanded: false });
    fireEvent.press(row);
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerenderWithTheme(<CollapsibleListHeader title="個股詳細" count={44} expanded onToggle={onToggle} testID="h" />);
    expect(screen.getByText('icon:chevron-up', { includeHiddenElements: true })).toBeTruthy();
  });

  it('without a count shows the title alone', () => {
    renderWithTheme(<CollapsibleListHeader title="Stocks" expanded={false} onToggle={() => {}} />);
    expect(screen.getByText('Stocks')).toBeTruthy();
  });
});
