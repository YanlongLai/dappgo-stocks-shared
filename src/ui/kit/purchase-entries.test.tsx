import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';
import { useBottomLayoutStore } from '../../mobile/purchases/ad-free-layout';
import {
  AdFreeNudgeCardView, ProPurchaseCardView, REMOVE_ADS_STRIP_HEIGHT, RemoveAdsLinkView, RemoveAdsStripView,
} from './PurchaseEntries';
import { renderWithTheme, TEST_DARK_COLORS } from './testing';

describe('ProPurchaseCardView', () => {
  it('not subscribed: explains Pro and opens the paywall, never buys by itself', () => {
    const open = jest.fn();
    const { getByText, getByTestId } = renderWithTheme(<ProPurchaseCardView entitled={false} onOpenPaywall={open} />);
    getByText('DappGo Pro');
    getByText(/1-week free trial/);
    getByText('icon:star-outline');
    fireEvent.press(getByTestId('pro-open-paywall'));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('subscribed: says how to manage it and has no button', () => {
    const { getByText, queryByTestId } = renderWithTheme(<ProPurchaseCardView entitled onOpenPaywall={jest.fn()} />);
    getByText(/Manage or cancel it/);
    getByText('icon:checkmark-circle');
    expect(queryByTestId('pro-open-paywall')).toBeNull();
  });
});

describe('Remove ads link and strip', () => {
  it('the link is a link with no enlarged touch area', () => {
    const onPress = jest.fn();
    const { getByTestId } = renderWithTheme(<RemoveAdsLinkView onPress={onPress} />);
    const link = getByTestId('remove-ads-link');
    expect(link.props.accessibilityRole).toBe('link');
    expect(link.props.hitSlop).toBeUndefined();
    fireEvent.press(link);
    expect(onPress).toHaveBeenCalled();
  });

  it('the strip is opaque, sized link + gap, and carries the link', () => {
    const { getByTestId, getByText } = renderWithTheme(
      <RemoveAdsStripView left={0} right={0} bottom={50}><Text>link</Text></RemoveAdsStripView>, { isDark: true });
    const style = StyleSheet.flatten(getByTestId('remove-ads-strip').props.style);
    expect(style.height).toBe(REMOVE_ADS_STRIP_HEIGHT);
    expect(style.backgroundColor).toBe(TEST_DARK_COLORS.background);
    getByText('link');
  });
});

describe('AdFreeNudgeCardView', () => {
  beforeEach(() => { jest.useFakeTimers(); useBottomLayoutStore.setState({ barHeight: null, adTop: 0, adTopWindowY: null }); });
  afterEach(() => { jest.useRealTimers(); });

  const props = (over: Partial<React.ComponentProps<typeof AdFreeNudgeCardView>> = {}) => ({
    visible: true, onTab: true, bottomInset: 34, onBuy: jest.fn(), onDismiss: jest.fn(), onShown: jest.fn(), onAutoHide: jest.fn(), ...over,
  });

  it('hidden: renders nothing and logs nothing', () => {
    const p = props({ visible: false });
    const { queryByTestId } = renderWithTheme(<AdFreeNudgeCardView {...p} />);
    expect(queryByTestId('ad-free-nudge')).toBeNull();
    expect(p.onShown).not.toHaveBeenCalled();
  });

  it('shown: logs once, buy and close are separate, ignored for 20 s hides quietly', () => {
    const p = props();
    const { getByTestId } = renderWithTheme(<AdFreeNudgeCardView {...p} />);
    expect(p.onShown).toHaveBeenCalledTimes(1);
    fireEvent.press(getByTestId('ad-free-nudge-action'));
    expect(p.onBuy).toHaveBeenCalledTimes(1);
    fireEvent.press(getByTestId('ad-free-nudge-dismiss'));
    expect(p.onDismiss).toHaveBeenCalledTimes(1);
    act(() => { jest.advanceTimersByTime(19_999); });
    expect(p.onAutoHide).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(1); });
    expect(p.onAutoHide).toHaveBeenCalledTimes(1);
  });

  it('sits above the tab bar on a tab, and above the screen bar elsewhere', () => {
    const bottomOf = (p: ReturnType<typeof props>) => {
      const { getByTestId, unmount } = renderWithTheme(<AdFreeNudgeCardView {...p} />);
      const wrap = getByTestId('ad-free-nudge-position');
      const value = StyleSheet.flatten(wrap.props.style).bottom;
      unmount();
      return value;
    };
    expect(bottomOf(props({ onTab: true, bottomInset: 34 }))).toBeGreaterThanOrEqual(34 + 49);
    useBottomLayoutStore.setState({ barHeight: 60 });
    expect(bottomOf(props({ onTab: false }))).toBe(60 + 8);
  });
});
