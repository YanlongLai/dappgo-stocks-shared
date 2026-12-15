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

  it('a wide page title gets smaller, to 0.6 at most; a short one and a detail title keep their size', () => {
    const size = (title: string, width: number, fontScale: number, props: object = { large: true }) => {
      jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 800, scale: 3, fontScale });
      const view = renderWithTheme(<ScreenHeader topInset={0} title={title} subtitle="4 stocks" {...props} />);
      const node = screen.getByText(title);
      // iOS drew the title as two dots with this on a first layout with a subtitle.
      expect(node.props.adjustsFontSizeToFit).toBeUndefined();
      const { fontSize } = StyleSheet.flatten(node.props.style) as { fontSize: number };
      view.unmount();
      return fontSize;
    };
    expect(size('自選', 402, 1)).toBe(30);
    expect(size('Watchlist', 375, 1)).toBe(30);
    const fitted = size('Configurações', 320, 1);
    expect(fitted).toBeLessThan(30);
    expect(13 * 0.62 * fitted).toBeLessThanOrEqual(320 - 2 * 76 + 0.01);
    expect(size('A page title that is far too long for one line', 320, 1)).toBeCloseTo(18);
    expect(size('A page title that is far too long for one line', 320, 1, {})).toBe(17);
  });
});
