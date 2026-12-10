import React from 'react';
import { render } from '@testing-library/react-native';
import { TodayAlerts, type TodayAlertsTheme, type TodayAlertsLabels } from './TodayAlerts';

const theme = {
  card: '#fff', textHeading: '#111', textMuted: '#666', accent: '#06c', border: '#ddd',
  text: { body: {}, sub: {}, label: {}, caption: {} },
} as unknown as TodayAlertsTheme;

const labels = {
  title: '今日提醒',
  subtitle: (n: number) => `${n} 則`,
  more: (n: number) => `還有 ${n} 則提醒`,
  close: '關閉',
  openHint: '打開個股',
} as unknown as TodayAlertsLabels;

const rows = [{ key: 'a', symbol: 'AAPL', onPress: () => {} }] as any;

describe('TodayAlerts head', () => {
  it('shows its own title by default (unchanged)', () => {
    const r = render(<TodayAlerts rows={rows} theme={theme} labels={labels} />);
    expect(r.queryByText('今日提醒')).not.toBeNull();
    expect(r.queryByTestId('today-alerts-subtitle')).not.toBeNull();
  });

  it("head='none' drops the inline title so a SectionHeader can carry icon + title", () => {
    const r = render(<TodayAlerts rows={rows} theme={theme} labels={labels} head="none" />);
    expect(r.queryByText('今日提醒')).toBeNull();
    expect(r.queryByTestId('today-alerts-subtitle')).toBeNull();
    expect(r.queryByTestId('today-alerts-row-AAPL')).not.toBeNull();
  });
});
