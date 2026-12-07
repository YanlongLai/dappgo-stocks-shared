import React from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import { fireEvent, screen, act } from '@testing-library/react-native';
import { BackButton, IconButton } from './index';
import { renderWithTheme } from './testing';

const glass = ({ children }: { children: React.ReactNode }) => <View testID="glass"><Text>glass</Text>{children}</View>;

describe('IconButton', () => {
  it('is one 44 pt labelled button that fires once', () => {
    const onPress = jest.fn();
    renderWithTheme(<IconButton icon="close" variant="tonal" accessibilityLabel="Close" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Close' });
    expect(button).toHaveStyle({ width: 44, height: 44, borderRadius: 22, backgroundColor: '#EEF0F3' });
    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByText('icon:close')).toBeTruthy();
  });
});

describe('BackButton', () => {
  afterEach(() => jest.restoreAllMocks());

  it('draws the plain circle when the app has no glass', async () => {
    renderWithTheme(<BackButton accessibilityLabel="Back" onPress={jest.fn()} />);
    await act(async () => {});
    expect(screen.getByTestId('nav-back-button')).toBeTruthy();
    expect(screen.getByText('icon:chevron-back')).toBeTruthy();
    expect(screen.queryByTestId('glass')).toBeNull();
  });

  it('uses the app glass on iOS unless Reduce Transparency is on', async () => {
    const spy = jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
    const { rerenderWithTheme } = renderWithTheme(<BackButton accessibilityLabel="Back" onPress={jest.fn()} />, { glass });
    await act(async () => {});
    expect(screen.getByTestId('glass')).toBeTruthy();
    // The chevron is a direct child of the glass view (no zero-size wrapper).
    expect(screen.getByTestId('glass').props.children[1]).toEqual(expect.objectContaining({ props: expect.objectContaining({ children: 'icon:chevron-back' }) }));
    spy.mockResolvedValue(true);
    rerenderWithTheme(<BackButton key="again" accessibilityLabel="Back" onPress={jest.fn()} />);
    await act(async () => {});
    expect(screen.queryByTestId('glass')).toBeNull();
  });

  it('draws the solid circle when glass is turned off for a place it cannot draw', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
    renderWithTheme(<BackButton glass={false} accessibilityLabel="Back" onPress={jest.fn()} />, { glass });
    await act(async () => {});
    expect(screen.queryByTestId('glass')).toBeNull();
    expect(screen.getByRole('button', { name: 'Back' })).toHaveStyle({ width: 44, height: 44, borderRadius: 22 });
  });
});
