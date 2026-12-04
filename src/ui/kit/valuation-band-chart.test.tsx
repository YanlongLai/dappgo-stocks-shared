import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import type { ValuationHistoryPoint } from '../../mobile/valuation/valuation-v2';
import { renderWithTheme } from './testing';
import { ValuationBandChart } from './ValuationBandChart';

const history: ValuationHistoryPoint[] = Array.from({ length: 5 }, (_, index) => ({
  date: `2026-01-0${index + 1}`, price: 100 + index * 10, low: 90, base: 100, high: 110, zone: index === 4 ? 'far_above' : 'within',
}));
const zoneColor = (zone: unknown) => (zone === 'far_above' ? '#aa0000' : '#00aa00');
const fixed = (v: number, o: Intl.NumberFormatOptions) => v.toFixed(o.maximumFractionDigits ?? 2);

function renderChart(props: Partial<React.ComponentProps<typeof ValuationBandChart>> = {}) {
  const view = renderWithTheme(
    <ValuationBandChart history={history} formatPrice={(v) => `$${v.toFixed(2)}`} zoneColor={zoneColor} formatNumber={fixed} testID="band" {...props} />,
  );
  fireEvent(view.getByLabelText('Chart of the price against the model range over time'), 'layout', { nativeEvent: { layout: { width: 320, height: 220 } } });
  return view;
}

describe('ValuationBandChart', () => {
  it('reads out the latest week with the app price format and zone colour', () => {
    const { getByText } = renderChart();
    expect(getByText('Price $140.00 · range $90.00 – $110.00')).toBeTruthy();
    const zone = getByText(/Well above model range/);
    expect(zone).toHaveTextContent('Well above model range · +40.0% vs model median');
    expect(StyleSheet.flatten(zone.props.style).color).toBe('#aa0000');
  });

  it('lets TW show prices without a currency sign', () => {
    const { getByText } = renderChart({ formatPrice: (v) => v.toFixed(2) });
    expect(getByText('Price 140.00 · range 90.00 – 110.00')).toBeTruthy();
  });

  it('shows calendar days in UTC and the legend', () => {
    const formatDate = jest.fn((iso: string) => iso);
    const { getByText } = renderChart({ formatDate });
    expect(formatDate).toHaveBeenCalledWith('2026-01-05', expect.objectContaining({ timeZone: 'UTC' }));
    for (const label of ['Price', 'Model range', 'Earnings filing']) expect(getByText(label)).toBeTruthy();
  });

  it('draws nothing but the legend before layout or without history', () => {
    const { queryByText } = renderWithTheme(
      <ValuationBandChart history={[]} formatPrice={String} zoneColor={zoneColor} />,
    );
    expect(queryByText(/Price \$/)).toBeNull();
    expect(queryByText('Model range')).toBeTruthy();
  });
});
