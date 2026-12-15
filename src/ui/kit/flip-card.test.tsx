import React from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { FlipCard, FLIP_MS, type FlipCardProps } from './FlipCard';
import { InfoCard } from './InfoCard';
import { useUITheme } from './theme';
import { renderWithTheme } from './testing';

const labels = { showBack: 'Show reasons', showFront: 'Back to summary' };
const layout = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 343, height } } });
const hidden = { includeHiddenElements: true };
const Mode = () => <Text>{useUITheme().isDark ? 'dark palette' : 'light palette'}</Text>;
const card = (props: Partial<FlipCardProps> = {}) => <FlipCard front={<Text>Front</Text>} back={<Mode />} labels={labels} testID="f" {...props} />;
const styleOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id, hidden).props.style);

let timing: jest.SpyInstance;
const reduceMotion = (value: Promise<boolean>) => jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(value);
const settle = () => act(async () => {});
const turns = () => timing.mock.calls.filter(([, config]) => config.useNativeDriver).map(([, config]) => config);

beforeEach(() => { jest.useFakeTimers(); timing = jest.spyOn(Animated, 'timing'); reduceMotion(Promise.resolve(false)); });
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('FlipCard', () => {
  it('mounts the back on the first flip, in the inverted palette, and keeps it', async () => {
    renderWithTheme(card());
    await settle();
    expect(screen.queryByTestId('f-back', hidden)).toBeNull();
    fireEvent.press(screen.getByTestId('f-surface'));
    expect(screen.getByText('dark palette')).toBeTruthy();
    fireEvent.press(screen.getByTestId('f-surface'));
    expect(screen.getByTestId('f-back', hidden)).toBeTruthy();
  });

  it('gives a screen reader one labelled button and the visible side only', async () => {
    renderWithTheme(card());
    await settle();
    fireEvent.press(screen.getByRole('button', { name: 'Show reasons' }));
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Back to summary' })).toBeTruthy();
    expect(screen.queryByText('Front', { includeHiddenElements: false })).toBeNull();
    expect(screen.getByTestId('f-front', hidden).props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', pointerEvents: 'none' });
    expect(screen.getByTestId('f-back').props).toMatchObject({ accessibilityElementsHidden: false, pointerEvents: 'auto' });
  });

  it('a pressable inside keeps its own tap', async () => {
    const open = jest.fn();
    const onFlippedChange = jest.fn();
    renderWithTheme(card({ front: <TouchableOpacity onPress={open}><Text>Open</Text></TouchableOpacity>, onFlippedChange }));
    await settle();
    fireEvent.press(screen.getByText('Open'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(onFlippedChange).not.toHaveBeenCalled();
  });

  it('turns for about 0.7 s on the native driver', async () => {
    renderWithTheme(card());
    await settle();
    fireEvent.press(screen.getByTestId('f-surface'));
    expect(turns()).toEqual([expect.objectContaining({ toValue: 1, duration: FLIP_MS })]);
    expect(JSON.stringify(styleOf('f-front').transform)).toContain('perspective');
  });

  it('cross-fades without a turn when Reduce Motion is on', async () => {
    reduceMotion(Promise.resolve(true));
    renderWithTheme(card());
    await settle();
    fireEvent.press(screen.getByTestId('f-surface'));
    expect(turns()).toEqual([expect.objectContaining({ duration: 200 })]);
    expect(styleOf('f-front').transform).toBeUndefined();
  });

  it('does not animate before the setting is known, and not when it arrives', async () => {
    let answer: (on: boolean) => void = () => undefined;
    reduceMotion(new Promise((resolve) => { answer = resolve; }));
    renderWithTheme(card());
    fireEvent.press(screen.getByTestId('f-surface'));
    expect(screen.getByText('dark palette')).toBeTruthy();
    await act(async () => answer(false));
    expect(timing).not.toHaveBeenCalled();
  });

  it('holds the height until a taller back is measured, grows to it, then lets go', async () => {
    renderWithTheme(card());
    await settle();
    fireEvent(screen.getByTestId('f-sides'), 'layout', layout(200));
    fireEvent.press(screen.getByTestId('f-surface'));
    expect(styleOf('f-sides').height).toBe(200);
    expect(turns()).toHaveLength(0);
    fireEvent(screen.getByTestId('f-back-content'), 'layout', layout(320));
    expect(turns()).toHaveLength(1);
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 320, useNativeDriver: false }));
    await act(async () => { jest.advanceTimersByTime(FLIP_MS + 100); });
    expect(styleOf('f-sides').height).toBeUndefined();
  });

  it('is controlled by `flipped`', async () => {
    const onFlippedChange = jest.fn();
    const { rerenderWithTheme } = renderWithTheme(card({ flipped: false, onFlippedChange }));
    await settle();
    fireEvent.press(screen.getByTestId('f-surface'));
    expect(onFlippedChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('button', { name: 'Show reasons' })).toBeTruthy();
    rerenderWithTheme(card({ flipped: true, onFlippedChange }));
    expect(screen.getByRole('button', { name: 'Back to summary' })).toBeTruthy();
  });

  it('starts on the back without a turn', async () => {
    renderWithTheme(card({ defaultFlipped: true }), { isDark: true });
    await settle();
    expect(screen.getByText('light palette')).toBeTruthy();
    expect(timing).not.toHaveBeenCalled();
  });

  it('owns the glow: the InfoCards inside draw none and no gap', async () => {
    renderWithTheme(card({ rank: 1, front: <InfoCard kind="ai" title="T" rank={1} testID="inner" /> }));
    await settle();
    expect(screen.getByTestId('f-glow', hidden)).toBeTruthy();
    expect(screen.queryByTestId('inner-glow', hidden)).toBeNull();
    expect(styleOf('inner').marginBottom).toBeUndefined();
  });
});
