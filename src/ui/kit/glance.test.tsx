import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { GaugeRows, PeriodStrip, SignalGlance, TurnBadge } from './index';
import { percentGauge, verdictGauge, verdictTrend } from '../../mobile/gauge/gauge';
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

describe('SignalGlance', () => {
  const base = { label: '訊號', word: '溫和偏多', reading: verdictGauge('HOLD'), trend: verdictTrend('WATCH', 'HOLD') };

  it('shows the word, the gauge and a badge whose explanation opens on tap', () => {
    renderWithTheme(<SignalGlance {...base} turn={{ label: '7 天前轉強', direction: 'up', detail: '收盤站回月線，並已維持 3 天以上。' }} />);
    expect(screen.getByText('溫和偏多')).toBeTruthy();
    expect(screen.getByTestId('signal-glance-gauge-ghost', hidden)).toBeTruthy();
    expect(screen.queryByTestId('signal-glance-detail')).toBeNull();
    const badge = screen.getByTestId('signal-glance-turn');
    expect(badge.props.accessibilityState).toMatchObject({ expanded: false });
    fireEvent.press(badge);
    expect(screen.getByTestId('signal-glance-detail').props.children).toBe('收盤站回月線，並已維持 3 天以上。');
    fireEvent.press(screen.getByTestId('signal-glance-turn'));
    expect(screen.queryByTestId('signal-glance-detail')).toBeNull();
  });

  it('draws no badge without a turn, and the empty scale without a reading', () => {
    renderWithTheme(<SignalGlance label="訊號" word="資料不足" reading={null} />);
    expect(screen.queryByTestId('signal-glance-turn')).toBeNull();
    expect(screen.queryByTestId('signal-glance-gauge-marker', hidden)).toBeNull();
  });
});

describe('GaugeRows', () => {
  it('draws places without colour, a direction scale with it, and an empty scale for no data', () => {
    const open = jest.fn();
    renderWithTheme(
      <GaugeRows
        rows={[
          { key: 'range', label: '一年區間', word: '接近高點', reading: percentGauge(94) },
          { key: 'valuation', label: '估值', word: '無資料', reading: null, onPress: open, accessibilityHint: '打開估值' },
          { key: 'flow', label: '資金', word: '偏強', reading: percentGauge(94), coloured: true },
        ]}
      />,
    );
    // A place: marker at the far end, no price colour anywhere.
    expect(screen.queryByTestId('gauge-rows-range-gauge-lit', hidden)).toBeNull();
    expect(JSON.stringify(screen.getByTestId('gauge-rows-range-gauge-marker', hidden).props.style)).not.toContain(c.positive);
    expect(JSON.stringify(screen.getByTestId('gauge-rows-flow-gauge-marker', hidden).props.style)).toContain(c.positive);
    expect(screen.queryByTestId('gauge-rows-valuation-gauge-marker', hidden)).toBeNull();
    expect(screen.getByTestId('gauge-rows-range').props.accessibilityLabel).toBe('一年區間, 接近高點');
    fireEvent.press(screen.getByTestId('gauge-rows-valuation'));
    expect(open).toHaveBeenCalledTimes(1);
  });
});
