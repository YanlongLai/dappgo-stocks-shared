/**
 * Test helper for kit components and app screens.
 *
 *   renderWithTheme(<Card>…</Card>, { app: 'us', isDark: true })
 *
 * Wraps the element in DappGoUIProvider with a fixed palette, English
 * strings and a text icon renderer (icons render as "icon:<name>"), so a
 * test needs no theme, i18n or icon-font mocks of its own.
 */
import React, { type ReactElement } from 'react';
import { Text } from 'react-native';
import { render, type RenderOptions } from '@testing-library/react-native';
import { DappGoUIProvider, FALLBACK_THEME, type DappGoApp, type UIColors, type UIGlassRenderer, type UIIconRenderer, type UITranslate } from './theme';

export const TEST_DARK_COLORS: UIColors = {
  background: '#0d1117',
  backgroundAlt: '#161b22',
  card: '#15191f',
  cardElevated: '#1a1f28',
  surfaceCard: '#15191f',
  text: '#c9d1d9',
  textMuted: '#8b949e',
  textHeading: '#f0f6fc',
  accent: '#5b6cf7',
  gold: '#f5b740',
  positive: '#00d966',
  negative: '#ff4d57',
  border: '#2a3038',
};
export const TEST_LIGHT_COLORS: UIColors = FALLBACK_THEME.colors;

export const testIcon: UIIconRenderer = ({ name }) => <Text>{`icon:${name}`}</Text>;

export interface ThemeTestOptions extends RenderOptions {
  app?: DappGoApp;
  isDark?: boolean;
  colors?: UIColors;
  readingScale?: number;
  t?: UITranslate;
  glass?: UIGlassRenderer | null;
}

export function renderWithTheme(ui: ReactElement, options: ThemeTestOptions = {}) {
  const { app = 'options', isDark = false, colors, readingScale = app === 'options' ? 1 : 1.1, t, glass, ...rest } = options;
  const palette = colors ?? (isDark ? TEST_DARK_COLORS : TEST_LIGHT_COLORS);
  const wrap = (node: ReactElement) => (
    <DappGoUIProvider app={app} isDark={isDark} colors={palette} readingScale={readingScale} t={t} icon={testIcon} glass={glass}>
      {node}
    </DappGoUIProvider>
  );
  const result = render(wrap(ui), rest);
  return { ...result, rerenderWithTheme: (next: ReactElement) => result.rerender(wrap(next)) };
}
