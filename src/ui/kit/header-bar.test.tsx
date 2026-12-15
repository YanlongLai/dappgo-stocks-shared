import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { screen } from '@testing-library/react-native';
import { ScreenHeader } from './Header';
import { HEADER_ROW_HEIGHT } from './header-scroll';
import { renderWithTheme } from './testing';

const lineHeight = (text: string) => {
  const node = screen.getByText(text);
  expect(node.props.allowFontScaling).toBe(false); // sized by hand, so the system must not scale it again
  return StyleSheet.flatten(node.props.style).lineHeight as number;
};

afterEach(() => jest.restoreAllMocks());

describe('ScreenHeader with large system text', () => {
  it.each([1, 1.3, 2])('title and subtitle fit the row at text size %s', (fontScale) => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 800, scale: 3, fontScale });
    for (const align of ['start', 'center'] as const) {
      const view = renderWithTheme(<ScreenHeader topInset={0} title="Watchlist" subtitle="4 stocks" large align={align} />);
      expect(lineHeight('Watchlist') + lineHeight('4 stocks')).toBeLessThanOrEqual(HEADER_ROW_HEIGHT);
      view.unmount();
    }
  });

  it('a title alone grows with the system text', () => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 800, scale: 3, fontScale: 1.3 });
    renderWithTheme(<ScreenHeader topInset={0} title="NVDA" />);
    expect(lineHeight('NVDA')).toBeCloseTo(22 * 1.3);
  });
});
