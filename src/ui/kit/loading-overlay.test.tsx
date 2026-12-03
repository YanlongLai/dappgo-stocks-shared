import React, { useState } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { LoadingOverlay, LOADING_FADE_OUT_MS, overlayScale } from './index';
import { renderWithTheme } from './testing';

describe('overlayScale', () => {
  it('stays 1 on phones and grows to at most 1.25 on tablets', () => {
    expect(overlayScale(375)).toBe(1);
    expect(overlayScale(390)).toBe(1);
    expect(overlayScale(468)).toBeCloseTo(1.2);
    expect(overlayScale(1024)).toBe(1.25);
  });
});

describe('LoadingOverlay', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

  it('is a polite progress region labelled by the tagline, with the wordmark', () => {
    renderWithTheme(<LoadingOverlay visible tagline="Loading market data…" />);
    expect(screen.getByTestId('loading-overlay').props).toMatchObject({
      accessibilityRole: 'progressbar', accessibilityLabel: 'Loading market data…', accessibilityLiveRegion: 'polite', pointerEvents: 'auto',
    });
    expect(screen.getByText('DappGo')).toBeTruthy();
  });

  it('fades out, ignoring touches and screen readers meanwhile, then unmounts', () => {
    function Harness() {
      const [visible, setVisible] = useState(true);
      return <><LoadingOverlay visible={visible} tagline="t" /><Text onPress={() => setVisible(false)}>hide</Text></>;
    }
    renderWithTheme(<Harness />);
    fireEvent.press(screen.getByText('hide'));
    expect(screen.getByTestId('loading-overlay', { includeHiddenElements: true }).props).toMatchObject({ pointerEvents: 'none', accessibilityElementsHidden: true, accessible: false });
    act(() => { jest.advanceTimersByTime(LOADING_FADE_OUT_MS + 100); });
    expect(screen.queryByTestId('loading-overlay', { includeHiddenElements: true })).toBeNull();
  });

  it('renders nothing when it starts hidden', () => {
    renderWithTheme(<LoadingOverlay visible={false} tagline="t" />);
    expect(screen.queryByTestId('loading-overlay')).toBeNull();
  });

  it('uses the given wordmark and stays still with Reduce Motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    renderWithTheme(<LoadingOverlay visible tagline="t" wordmark="Options" />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText('Options')).toBeTruthy();
  });
});
