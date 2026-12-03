import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { NoticeBar, Toast, noticeColors, TOAST_HOLD_MS } from './index';
import { renderWithTheme, TEST_DARK_COLORS } from './testing';

describe('noticeColors', () => {
  it('tints softly and keeps text in the heading colour', () => {
    const light = noticeColors('negative', TEST_DARK_COLORS, false);
    expect(light).toEqual({ tint: '#dc26261A', icon: '#dc2626', title: TEST_DARK_COLORS.textHeading, hint: TEST_DARK_COLORS.textMuted });
    expect(noticeColors('warning', TEST_DARK_COLORS, true).tint).toBe('#f59e0b29');
  });
});

describe('NoticeBar', () => {
  it('top placement is an assertive alert under the safe area', () => {
    renderWithTheme(<NoticeBar placement="top" topInset={47} tone="negative" icon="wifi-outline" title="Offline" testID="n" />);
    const alert = screen.getByRole('alert');
    expect(alert.props).toMatchObject({ accessibilityLabel: 'Offline', accessibilityLiveRegion: 'assertive' });
    expect(alert.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ paddingTop: 51 })]));
    expect(screen.getByText('icon:wifi-outline')).toBeTruthy();
  });

  it('inline with onPress is a button with a chevron and hint', () => {
    const onPress = jest.fn();
    renderWithTheme(<NoticeBar tone="warning" icon="warning-outline" title="78 of 80 covered" hint="Tap for details" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: '78 of 80 covered' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Tap for details')).toBeTruthy();
    expect(screen.getByText('icon:chevron-forward')).toBeTruthy();
  });

  it('inline without onPress has no chevron and a polite live region', () => {
    renderWithTheme(<NoticeBar tone="warning" icon="warning-outline" title="Partial data" />);
    expect(screen.queryByText('icon:chevron-forward')).toBeNull();
    expect(screen.getByRole('alert').props.accessibilityLiveRegion).toBe('polite');
  });
});

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

  it('renders nothing while hidden', () => {
    renderWithTheme(<Toast visible={false} label="Data updated" />);
    expect(screen.queryByTestId('kit-toast')).toBeNull();
  });

  it('shows, then unmounts after the hold', () => {
    renderWithTheme(<Toast visible label="Data updated" top={60} />);
    const toast = screen.getByTestId('kit-toast');
    expect(toast.props).toMatchObject({ accessibilityLabel: 'Data updated', pointerEvents: 'none' });
    expect(screen.getByText('icon:checkmark-circle')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(TOAST_HOLD_MS + 1000); });
    expect(screen.queryByTestId('kit-toast')).toBeNull();
  });

  it('with Reduce Motion it still disappears on its own', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    renderWithTheme(<Toast visible label="Data updated" />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId('kit-toast')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(TOAST_HOLD_MS + 1000); });
    expect(screen.queryByTestId('kit-toast')).toBeNull();
  });
});
