import React from 'react';
import { StyleSheet } from 'react-native';
import { PoweredByDappGo } from './PoweredByDappGo';
import { renderWithTheme } from './testing';

describe('PoweredByDappGo', () => {
  it('says "Powered by DappGo" and "AI Automation" through the app translator', () => {
    const t = (key: string) => ({ 'brand.poweredBy': '由', 'brand.dappgo': 'DappGo', 'brand.aiAutomation': 'AI 自動化' } as Record<string, string>)[key] ?? key;
    const view = renderWithTheme(<PoweredByDappGo />, { t: t as never });
    expect(view.getByText('DappGo')).toBeTruthy();
    expect(view.getByText('AI 自動化')).toBeTruthy();
  });

  it('falls back to English and follows the reading scale', () => {
    const view = renderWithTheme(<PoweredByDappGo />, { app: 'us', readingScale: 1.2 });
    const brand = view.getByText('DappGo');
    expect(view.getByText('AI Automation')).toBeTruthy();
    expect(StyleSheet.flatten(brand.props.style)).toMatchObject({ fontSize: 17, fontWeight: '700' });
  });
});
