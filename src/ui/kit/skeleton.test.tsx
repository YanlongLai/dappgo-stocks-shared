import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Skeleton } from './index';
import { renderWithTheme, TEST_DARK_COLORS } from './testing';

const H = { includeHiddenElements: true };
const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 120, height: 14 } } };

describe('Skeleton', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is hidden from screen readers and sweeps once it knows its width', async () => {
    renderWithTheme(<Skeleton testID="sk" width={120} height={14} />, { app: 'us', isDark: true });
    await act(async () => {});
    const box = screen.getByTestId('sk', H);
    expect(box).toHaveStyle({ width: 120, height: 14, borderRadius: 8, backgroundColor: TEST_DARK_COLORS.border });
    expect(box.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(screen.queryByTestId('sk-sheen', H)).toBeNull();
    fireEvent(box, 'layout', layout);
    expect(screen.getByTestId('sk-sheen', H)).toBeTruthy();
  });

  it('does not sweep when Reduce Motion is on', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    renderWithTheme(<Skeleton testID="sk" width="100%" height={40} tone="surface" />);
    await act(async () => {});
    fireEvent(screen.getByTestId('sk', H), 'layout', layout);
    expect(screen.queryByTestId('sk-sheen', H)).toBeNull();
  });
});
