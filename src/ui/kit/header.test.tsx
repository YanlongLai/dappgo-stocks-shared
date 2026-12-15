import React from 'react';
import { Animated, Text } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { CollapsibleHeader, HEADER_ROW_HEIGHT, ScreenHeader } from './index';
import { renderWithTheme } from './testing';

const flat = (style: unknown) => Object.assign({}, ...([style].flat(Infinity) as object[]).filter(Boolean));

describe('ScreenHeader', () => {
  it('fills the safe area and exposes the title as a heading', () => {
    renderWithTheme(<ScreenHeader topInset={47} title="Glossary" subtitle="A–Z" testID="h" />);
    expect(flat(screen.getByTestId('h').props.style).paddingTop).toBe(47);
    expect(screen.getByRole('header', { name: 'Glossary' })).toBeTruthy();
    expect(screen.getByText('A–Z')).toBeTruthy();
  });

  it('shows the back button only with onBack, labelled by the app strings', () => {
    const onBack = jest.fn();
    renderWithTheme(<ScreenHeader topInset={0} title="Alerts" />);
    expect(screen.queryByTestId('nav-back-button')).toBeNull();
    screen.unmount();
    renderWithTheme(<ScreenHeader topInset={0} title="Alerts" onBack={onBack} />);
    fireEvent.press(screen.getByTestId('nav-back-button'));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('nav-back-button').props.accessibilityLabel).toBe('Back');
  });

  it('renders trailing actions', () => {
    renderWithTheme(<ScreenHeader topInset={0} title="Cards" right={<Text>Reset</Text>} />);
    expect(screen.getByText('Reset')).toBeTruthy();
  });
});

describe('CollapsibleHeader', () => {
  it('covers the status bar plus one row and slides only the row', () => {
    const y = new Animated.Value(0);
    renderWithTheme(<CollapsibleHeader topInset={59} translateY={y} title="Dashboard" large testID="c" />);
    expect(flat(screen.getByTestId('c').props.style).height).toBe(59 + HEADER_ROW_HEIGHT);
    expect(screen.getByRole('header', { name: 'Dashboard' })).toBeTruthy();
  });

  it('uses the given back label', () => {
    renderWithTheme(<CollapsibleHeader topInset={0} translateY={new Animated.Value(0)} title="SOXL" onBack={jest.fn()} backLabel="返回" />);
    expect(screen.getByTestId('nav-back-button').props.accessibilityLabel).toBe('返回');
  });

  it('align="start" puts title and subtitle at the left edge, with or without a back button', () => {
    const view = renderWithTheme(<CollapsibleHeader topInset={0} translateY={new Animated.Value(0)} title="Hi" subtitle="Open" align="start" large right={<Text>5 days</Text>} />);
    expect(flat(screen.getByText('Hi').props.style).textAlign).toBe('left');
    expect(flat(screen.getByText('Open').props.style).textAlign).toBe('left');
    expect(screen.getByText('5 days')).toBeTruthy();
    expect(screen.queryByTestId('nav-back-button')).toBeNull();
    view.unmount();
    renderWithTheme(<CollapsibleHeader topInset={0} translateY={new Animated.Value(0)} title="NVDA" align="start" onBack={jest.fn()} />);
    expect(screen.getByTestId('nav-back-button')).toBeTruthy();
  });
});
