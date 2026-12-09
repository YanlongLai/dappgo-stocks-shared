import React from 'react';
import { Text } from 'react-native';
import { screen } from '@testing-library/react-native';
import { GlanceCard, PeriodStrip, TurnBadge } from './index';
import { verdictGauge, verdictTrend } from '../../mobile/gauge/gauge';
import { renderWithTheme, TEST_LIGHT_COLORS } from './testing';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));

const hidden = { includeHiddenElements: true };
const c = TEST_LIGHT_COLORS;

describe('TurnBadge', () => {
  it('takes the app colour for its direction', () => {
    renderWithTheme(<><TurnBadge label="3 天前轉強" direction="up" testID="up" /><TurnBadge label="2 天前轉弱" direction="down" testID="down" /></>);
    expect(JSON.stringify(screen.getByText('3 天前轉強').props.style)).toContain(c.positive);
    expect(JSON.stringify(screen.getByText('2 天前轉弱').props.style)).toContain(c.negative);
    expect(JSON.stringify(screen.getByTestId('down').props.style)).toContain(`${c.negative}22`);
  });
});

describe('PeriodStrip', () => {
  it('tints each period by direction and shows a dash for a missing one', () => {
    renderWithTheme(
      <PeriodStrip
        cells={[
          { key: 'w', label: '1 週', value: '+0.3%', direction: 'up' },
          { key: 'm', label: '1 月', value: '-10.5%', direction: 'down' },
          { key: 'q', label: '3 月', value: '0.0%', direction: 'flat' },
          { key: 'y', label: '今年', value: null, direction: 'up' },
        ]}
      />,
    );
    expect(JSON.stringify(screen.getByText('+0.3%').props.style)).toContain(c.positive);
    expect(JSON.stringify(screen.getByText('-10.5%').props.style)).toContain(c.negative);
    expect(JSON.stringify(screen.getByText('0.0%').props.style)).toContain(c.textHeading);
    // No value: plain and a dash, even if a direction was passed.
    const missing = screen.getByTestId('period-strip-y');
    expect(missing.props.accessibilityLabel).toBe('今年 —');
    expect(JSON.stringify(missing.props.style)).not.toContain(c.positive);
  });
});

describe('GlanceCard', () => {
  const base = {
    now: { label: '現在在哪裡', word: '溫和偏多', reading: verdictGauge('HOLD'), trend: verdictTrend('WATCH', 'HOLD') },
    periods: { label: '放長一點看', cells: [{ key: 'w', label: '1 週', value: '+0.3%', direction: 'up' as const }] },
  };

  it('answers the three questions in order, with a badge when something turned', () => {
    renderWithTheme(
      <GlanceCard
        {...base}
        recent={{ label: '剛發生什麼', turn: { label: '3 天前轉強', direction: 'up', detail: '站回月線' }, quiet: '最近沒有轉向' }}
        extra={[{ key: 'revenue', label: '營收', node: <Text>年增 59.7%</Text> }]}
      />,
    );
    expect(screen.getByTestId('glance-card-now').props.accessibilityLabel).toBe('現在在哪裡, 溫和偏多');
    expect(screen.getByTestId('glance-card-gauge-ghost', hidden)).toBeTruthy();
    expect(screen.getByText('3 天前轉強')).toBeTruthy();
    expect(screen.getByText('站回月線')).toBeTruthy();
    expect(screen.queryByTestId('glance-card-quiet')).toBeNull();
    expect(screen.getByText('年增 59.7%')).toBeTruthy();
    const order = ['現在在哪裡', '剛發生什麼', '放長一點看', '營收'].map((label) => JSON.stringify(screen.toJSON()).indexOf(label));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('says so in plain text when nothing turned', () => {
    renderWithTheme(<GlanceCard {...base} recent={{ label: '剛發生什麼', turn: null, quiet: '最近沒有轉向' }} />);
    expect(screen.getByTestId('glance-card-quiet').props.children).toBe('最近沒有轉向');
    expect(screen.queryByTestId('glance-card-turn')).toBeNull();
  });
});
