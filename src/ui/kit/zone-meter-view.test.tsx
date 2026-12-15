import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { ZoneMeter } from './ZoneMeter';
import { renderWithTheme } from './testing';

const DIR = { low: 'Down', mid: 'Neutral', high: 'Up' };
const VAL = { low: 'Low', mid: 'Fair', high: 'High' };
const layout = (width: number, height = 20) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
const styleOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

describe('ZoneMeter', () => {
  it('speaks the value and zone, once', () => {
    renderWithTheme(<><ZoneMeter kind="valuation" position={0.5} bubble="Now $182" labels={VAL} testID="a" /><ZoneMeter kind="direction" position={0.9} bubble="Up" labels={DIR} testID="b" /></>);
    expect(screen.getByTestId('a').props.accessibilityLabel).toBe('Now $182, Fair');
    expect(screen.getByTestId('b').props.accessibilityLabel).toBe('Up');
  });

  it('puts the knob at the position and lights that zone', () => {
    renderWithTheme(<ZoneMeter kind="direction" position={0.9} labels={DIR} />);
    expect(styleOf('zone-meter-knob').left).toBe('90%');
    expect(screen.getByText('Up')).toHaveStyle({ fontWeight: '700' });
    expect(screen.getByText('Down')).not.toHaveStyle({ fontWeight: '700' });
  });

  it('keeps the bubble inside the bar at the ends', () => {
    renderWithTheme(<ZoneMeter kind="valuation" position={1} bubble="Aktuell 182,40 $" labels={VAL} />);
    fireEvent(screen.getByTestId('zone-meter'), 'layout', layout(300));
    fireEvent(screen.getByTestId('zone-meter-bubble'), 'layout', layout(120));
    expect(styleOf('zone-meter-bubble').left).toBe(300 + 8 - 120);
  });

  it('marks: a colliding label changes lane, its tick stays', () => {
    const marks = [{ key: 'N', label: 'NVDA', position: 0.56 }, { key: 'A', label: 'AAPL', position: 0.62 }, { key: 'T', label: 'TSLA', position: 0.9 }];
    renderWithTheme(<ZoneMeter kind="valuation" marks={marks} labels={VAL} />);
    fireEvent(screen.getByTestId('zone-meter'), 'layout', layout(300));
    for (const k of ['N', 'A', 'T']) fireEvent(screen.getByTestId(`zone-meter-mark-${k}`), 'layout', layout(44));
    expect(styleOf('zone-meter-mark-A').bottom as number).toBeGreaterThan(styleOf('zone-meter-mark-N').bottom as number);
    expect(styleOf('zone-meter-mark-T').bottom).toBe(styleOf('zone-meter-mark-N').bottom);
    expect(styleOf('zone-meter-stem-A').left).toBe('62%');
    expect(screen.getByTestId('zone-meter').props.accessibilityLabel).toBe('NVDA: Fair, AAPL: Fair, TSLA: High');
  });

  it('a label stays put when pixel rounding changes its width by a pixel, so it never moves to and fro', () => {
    const view = renderWithTheme(<><ZoneMeter kind="valuation" position={1} bubble="Now $182" labels={VAL} testID="b" /><ZoneMeter kind="valuation" marks={[{ key: 'N', label: 'NVDA', position: 1 }]} labels={VAL} testID="m" /></>);
    for (const [meter, label] of [['b', 'b-bubble'], ['m', 'm-mark-N']]) {
      fireEvent(screen.getByTestId(meter), 'layout', layout(300));
      fireEvent(screen.getByTestId(label), 'layout', layout(66.67));
      const { left } = styleOf(label);
      fireEvent(screen.getByTestId(label), 'layout', layout(67.05, 20.4));
      expect(styleOf(label).left).toBe(left);
      fireEvent(screen.getByTestId(label), 'layout', layout(90));
      expect(styleOf(label).left).not.toBe(left);
    }
    view.unmount();
  });

  it('renders nothing without a usable position', () => {
    renderWithTheme(<><ZoneMeter kind="valuation" position={NaN} labels={VAL} /><ZoneMeter kind="valuation" marks={[]} labels={VAL} /></>);
    expect(screen.queryByTestId('zone-meter')).toBeNull();
  });
});
