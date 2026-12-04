import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PressableCard, TapHint, TAP_HINT_NUDGE, TAP_HINT_SIZE, tapHintFill } from './PressableCard';
import { renderWithTheme } from '../kit/testing';

const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);

describe('tapHintFill', () => {
  it('tints the accent: 14 % on dark cards, 10 % on light ones', () => {
    expect(tapHintFill('#f5b740', true)).toBe('rgba(245,183,64,0.14)');
    expect(tapHintFill('#4f5bd5', false)).toBe('rgba(79,91,213,0.1)');
    expect(tapHintFill('#fff', false)).toBe('rgba(255,255,255,0.1)');
    expect(tapHintFill('rgb(1,2,3)', false)).toBe('rgb(1,2,3)');
  });
});

describe('TapHint', () => {
  it("is a dot tinted with the app's accent and an accent chevron", () => {
    renderWithTheme(<TapHint />, { app: 'us', isDark: true, colors: { accent: '#f5b740' } as never });
    expect(style('card-tap-hint')).toMatchObject({ width: TAP_HINT_SIZE, height: TAP_HINT_SIZE, borderRadius: TAP_HINT_SIZE / 2, backgroundColor: 'rgba(245,183,64,0.14)' });
    expect(style('card-tap-hint-chevron')).toMatchObject({ borderColor: '#f5b740' });
  });

  it('is hidden from screen readers and never takes the touch', () => {
    renderWithTheme(<TapHint color="#4f5bd5" />);
    const dot = screen.getByTestId('card-tap-hint', { includeHiddenElements: true });
    expect(dot.props).toMatchObject({ accessible: false, importantForAccessibility: 'no-hide-descendants', pointerEvents: 'none' });
  });

  it('nudges the chevron right while the card is pressed', () => {
    render(
      <PressableCard onPress={() => {}} accessibilityHint="open" testID="card">
        <Text>Card</Text>
        <TapHint color="#4f5bd5" />
      </PressableCard>,
    );
    const shift = () => (style('card-tap-hint-chevron').transform as { translateX?: number }[])[0]!.translateX;
    expect(shift()).toBe(0);
    fireEvent(screen.getByTestId('card'), 'pressIn');
    expect(shift()).toBe(TAP_HINT_NUDGE);
    fireEvent(screen.getByTestId('card'), 'pressOut');
    expect(shift()).toBe(0);
  });
});
