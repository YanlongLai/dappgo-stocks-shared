import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { HeaderActions } from './index';
import { renderWithTheme } from './testing';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()), performAndroidHapticsAsync: jest.fn(() => Promise.resolve()), AndroidHaptics: { Context_Click: 'context-click' } }), { virtual: true });

const items = (onAlert = jest.fn(), onCompare = jest.fn(), alertOn = false) => [
  { key: 'alert', label: '價格提醒', icon: 'notifications-outline', onPress: onAlert, active: alertOn, activeLabel: '已設定' },
  { key: 'compare', label: '加入比較', icon: 'swap-horizontal', onPress: onCompare },
];

describe('HeaderActions', () => {
  it('keeps the favorite one tap away', () => {
    const onToggle = jest.fn();
    renderWithTheme(<HeaderActions favorite={{ on: false, onToggle, accessibilityLabel: '加入我的最愛：NET' }} items={items()} moreLabel="更多功能" />);
    const star = screen.getByTestId('header-actions-favorite');
    expect(star.props.accessibilityLabel).toBe('加入我的最愛：NET');
    fireEvent.press(star);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('header-actions-menu')).toBeNull();
  });

  it('opens the menu, runs the chosen action and closes', () => {
    const onAlert = jest.fn();
    const onCompare = jest.fn();
    renderWithTheme(<HeaderActions items={items(onAlert, onCompare)} moreLabel="更多功能" />);
    expect(screen.queryByTestId('header-actions-favorite')).toBeNull();
    const more = screen.getByTestId('header-actions-more');
    expect(more.props.accessibilityState).toMatchObject({ expanded: false });
    // Nothing hidden is on: no dot on the button.
    expect(screen.queryByTestId('header-actions-badge')).toBeNull();
    fireEvent.press(more);
    expect(screen.getByText('價格提醒')).toBeTruthy();
    expect(screen.getByText('加入比較')).toBeTruthy();
    jest.useFakeTimers();
    try {
      fireEvent.press(screen.getByTestId('header-actions-item-compare'));
      // The menu closes at once; on iOS (the test platform) the action waits for the Modal to finish closing.
      expect(screen.queryByTestId('header-actions-menu')).toBeNull();
      expect(onCompare).not.toHaveBeenCalled();
      jest.advanceTimersByTime(400);
      expect(onCompare).toHaveBeenCalledTimes(1);
      expect(onAlert).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps the backdrop out of the accessibility tree so each menu item is reachable', () => {
    renderWithTheme(<HeaderActions items={items()} moreLabel="更多功能" />);
    fireEvent.press(screen.getByTestId('header-actions-more'));
    expect(screen.getByTestId('header-actions-backdrop').props.accessible).toBe(false);
    expect(screen.getByTestId('header-actions-item-alert').props.accessibilityRole).toBe('menuitem');
  });

  it('closes on the backdrop without running anything', () => {
    const onAlert = jest.fn();
    renderWithTheme(<HeaderActions items={items(onAlert)} moreLabel="更多功能" />);
    fireEvent.press(screen.getByTestId('header-actions-more'));
    fireEvent.press(screen.getByTestId('header-actions-backdrop'));
    expect(screen.queryByTestId('header-actions-menu')).toBeNull();
    expect(onAlert).not.toHaveBeenCalled();
  });

  it('marks the button and the item when a hidden action is already on', () => {
    renderWithTheme(<HeaderActions items={items(jest.fn(), jest.fn(), true)} moreLabel="更多功能" />);
    expect(screen.getByTestId('header-actions-badge')).toBeTruthy();
    fireEvent.press(screen.getByTestId('header-actions-more'));
    expect(screen.getByTestId('header-actions-item-alert-active')).toBeTruthy();
    expect(screen.getByTestId('header-actions-item-alert').props.accessibilityLabel).toBe('價格提醒, 已設定');
    expect(screen.queryByTestId('header-actions-item-compare-active')).toBeNull();
  });

  it('shows no menu button without items', () => {
    renderWithTheme(<HeaderActions favorite={{ on: true, onToggle: jest.fn(), accessibilityLabel: 'x' }} items={[]} moreLabel="更多功能" />);
    expect(screen.queryByTestId('header-actions-more')).toBeNull();
    expect(screen.getByTestId('header-actions-favorite').props.accessibilityState).toMatchObject({ selected: true });
  });
});
