import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';
import { showWithAdNotice } from '../../mobile/ads/ad-notice';
import { AdFreeSheetView } from './AdFreeSheetView';
import { AdNoticeOverlay } from './AdNoticeOverlay';
import { renderWithTheme, TEST_DARK_COLORS } from './testing';

describe('AdNoticeOverlay', () => {
  it('appears only while an announced ad is pending, in the theme background', async () => {
    const { queryByText, getByText } = renderWithTheme(<AdNoticeOverlay />, { isDark: true });
    expect(queryByText('Ad coming up')).toBeNull();
    let release: () => void = () => undefined;
    const wait = () => new Promise<void>((resolve) => { release = resolve; });
    let shown: Promise<boolean> = Promise.resolve(false);
    act(() => { shown = showWithAdNotice({ isReadyToShow: () => true, showIfEligible: async () => true }, wait); });
    const notice = getByText('Ad coming up');
    expect(notice.props.accessibilityRole).toBe('alert');
    expect(StyleSheet.flatten(notice.parent?.parent?.props.style).backgroundColor).toBe(TEST_DARK_COLORS.background);
    await act(async () => { release(); await shown; });
    expect(queryByText('Ad coming up')).toBeNull();
  });
});

describe('AdFreeSheetView', () => {
  it('shows the success confirmation with the app success colour and closes on Done', () => {
    const onClose = jest.fn();
    const { getByTestId, getByText } = renderWithTheme(
      <AdFreeSheetView visible mode="success" onClose={onClose} successColor="#1f9d55" bottomInset={34} />,
    );
    expect(getByText('Ads removed')).toBeTruthy();
    expect(getByText('icon:checkmark-circle')).toBeTruthy();
    expect(StyleSheet.flatten(getByTestId('ad-free-sheet').props.style).paddingBottom).toBe(34);
    fireEvent.press(getByTestId('ad-free-success-done'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['loading', 'ad-free-paywall-unavailable', 'Loading price…'],
    ['pending', 'ad-free-pending', 'Purchase pending; ads will be removed after store confirmation'],
    ['unavailable', 'ad-free-paywall-unavailable', 'The purchase service is unavailable on this device. Please try again later.'],
  ] as const)('shows a closable notice in %s mode', (mode, testID, message) => {
    const onClose = jest.fn();
    const { getByTestId, getByText } = renderWithTheme(<AdFreeSheetView visible mode={mode} onClose={onClose} />);
    expect(getByTestId(testID)).toBeTruthy();
    expect(getByText(message)).toBeTruthy();
    expect(StyleSheet.flatten(getByTestId('ad-free-sheet').props.style).paddingBottom).toBe(12);
    fireEvent.press(getByTestId('ad-free-sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps taps inside the panel from closing it', () => {
    const onClose = jest.fn();
    const { getByTestId } = renderWithTheme(<AdFreeSheetView visible mode="pending" onClose={onClose} />);
    fireEvent.press(getByTestId('ad-free-sheet'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.press(getByTestId('ad-free-sheet-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
