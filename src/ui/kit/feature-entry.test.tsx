import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { VALUATION_BAND_COLORS } from '../../mobile/valuation/zone-palette';
import { FEATURE_ACCENT, FeatureEntryCard, GuideSection, RangePositionBar, SECTION_ICONS, readableOn } from './index';
import { renderWithTheme } from './testing';

const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

describe('FeatureEntryCard', () => {
  it('deep-blue 3 pt line, section icon, title, summary and 「看估值 ›」; the card opens the feature', () => {
    const onPress = jest.fn();
    renderWithTheme(<FeatureEntryCard kind="valuation" title="Valuation" summary="8 of 25 below range" cta="See valuation" onPress={onPress} />);
    expect(flat('feature-entry')).toMatchObject({ borderLeftWidth: 3, borderLeftColor: FEATURE_ACCENT.light, marginBottom: 12 });
    expect(screen.getByText(`icon:${SECTION_ICONS.valuation}`)).toBeTruthy();
    expect(screen.getByText('icon:chevron-forward')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Valuation, 8 of 25 below range, See valuation' }));
    fireEvent.press(screen.getByTestId('feature-entry')); // the rest of the card
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('the trial badge is its own button: it starts the trial, not the card', () => {
    const onPress = jest.fn();
    const startTrial = jest.fn();
    renderWithTheme(<FeatureEntryCard kind="valuation" title="Valuation" cta="See valuation" onPress={onPress} badge={{ label: 'Free for 7 days', onPress: startTrial, accessibilityHint: 'Starts the trial' }} />);
    const badge = screen.getByRole('button', { name: 'Free for 7 days' });
    expect(badge.props.accessibilityHint).toBe('Starts the trial');
    fireEvent.press(badge);
    expect(startTrial).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
    expect(StyleSheet.flatten(badge.props.style).backgroundColor).toBe(FEATURE_ACCENT.light);
    // The outer card is not a screen-reader element (the two buttons are).
    expect(screen.getByTestId('feature-entry').props.accessible).toBe(false);
  });

  it('pressing the main area dims the whole card', () => {
    renderWithTheme(<FeatureEntryCard kind="valuation" title="V" cta="See" onPress={jest.fn()} />);
    expect(flat('feature-entry').opacity).toBeUndefined();
    fireEvent(screen.getByTestId('feature-entry-main'), 'pressIn');
    expect(flat('feature-entry').opacity).toBe(0.85);
    fireEvent(screen.getByTestId('feature-entry-main'), 'pressOut');
    expect(flat('feature-entry').opacity).toBeUndefined();
  });

  it('a badge without onPress is a tag, not a button', () => {
    renderWithTheme(<FeatureEntryCard kind="valuation" title="Valuation" cta="See" onPress={jest.fn()} badge={{ label: '5 trial days left' }} />);
    expect(screen.getByText('5 trial days left')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '5 trial days left' })).toBeNull();
  });

  it('dark and override accents; no bottom margin inside a GuideSection', () => {
    const a = renderWithTheme(<FeatureEntryCard kind="valuation" title="V" cta="See" onPress={jest.fn()} />, { isDark: true });
    expect(flat('feature-entry').borderLeftColor).toBe(FEATURE_ACCENT.dark);
    a.unmount();
    renderWithTheme(
      <GuideSection id="v" header={{ kind: 'valuation', title: 'Valuation' }}>
        <FeatureEntryCard kind="valuation" title="V" cta="See" onPress={jest.fn()} accentColor="#123456" />
      </GuideSection>,
    );
    expect(flat('feature-entry')).toMatchObject({ borderLeftColor: '#123456', marginBottom: 0 });
  });

  it('the deep blue keeps contrast: white text on it in light mode', () => {
    expect(readableOn(FEATURE_ACCENT.light)).toBe('#ffffff');
  });
});

describe('RangePositionBar', () => {
  const props = { low: 1511, median: 2036, high: 2434, labels: { low: 'Low', high: 'High' }, formatValue: (n: number) => n.toLocaleString('en-US') };

  it('three tinted zones, median tick, price marker in its zone colour, values and end labels', () => {
    renderWithTheme(<RangePositionBar {...props} price={2120} accessibilityLabel="Price 2,120 inside the range" />);
    expect(screen.getByLabelText('Price 2,120 inside the range')).toBeTruthy();
    expect(screen.getByText('Low')).toBeTruthy();
    expect(screen.getByText('High')).toBeTruthy();
    for (const v of ['1,511', '2,036', '2,434']) expect(screen.getByText(v)).toBeTruthy();
    expect(flat('range-bar-below')).toMatchObject({ flex: 0.2, backgroundColor: `${VALUATION_BAND_COLORS.light.below}29` });
    expect(flat('range-bar-above').backgroundColor).toBe(`${VALUATION_BAND_COLORS.light.above}29`);
    const marker = flat('range-bar-marker');
    expect(marker.backgroundColor).toBe(VALUATION_BAND_COLORS.light.within);
    expect(parseFloat(String(marker.left))).toBeCloseTo((0.2 + 0.6 * (2120 - 1511) / (2434 - 1511)) * 100, 1);
  });

  it('a price below the range is blue at the left; above is orange; dark palette in dark mode', () => {
    const a = renderWithTheme(<RangePositionBar {...props} price={1000} />);
    expect(flat('range-bar-marker')).toMatchObject({ backgroundColor: VALUATION_BAND_COLORS.light.below, left: '0.00%' });
    a.unmount();
    renderWithTheme(<RangePositionBar {...props} price={2600} />, { isDark: true });
    expect(flat('range-bar-marker').backgroundColor).toBe(VALUATION_BAND_COLORS.dark.above);
  });

  it('nothing for an unusable range; a median next to an end drops its number', () => {
    const a = renderWithTheme(<RangePositionBar {...props} low={10} high={5} price={7} />);
    expect(a.toJSON()).toBeNull();
    a.unmount();
    renderWithTheme(<RangePositionBar {...props} median={1530} price={2000} />);
    expect(screen.queryByTestId('range-bar-median-value')).toBeNull();
    expect(screen.getByTestId('range-bar-median')).toBeTruthy();
  });
});

