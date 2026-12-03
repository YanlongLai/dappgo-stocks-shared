import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { DisclaimerNote, StaleNote } from './index';
import { renderWithTheme } from './testing';

describe('DisclaimerNote', () => {
  it('reads its sentence as one element with an info icon', () => {
    renderWithTheme(<DisclaimerNote testID="d" text="Not investment advice." />);
    expect(screen.getByTestId('d').props).toMatchObject({ accessible: true, accessibilityLabel: 'Not investment advice.' });
    expect(screen.getByText('icon:information-circle-outline')).toBeTruthy();
  });
});

describe('StaleNote', () => {
  it('is a refresh button when it can refresh', () => {
    const onRefresh = jest.fn();
    renderWithTheme(<StaleNote tone="amber" label="Data from 12/1" accessibilityHint="Refresh" onRefresh={onRefresh} />);
    fireEvent.press(screen.getByRole('button', { name: 'Data from 12/1' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText('icon:refresh')).toBeTruthy();
  });

  it('is plain text without a refresh action', () => {
    renderWithTheme(<StaleNote tone="red" label="Data from 11/28" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('icon:refresh')).toBeNull();
    expect(screen.getByTestId('stale-data-note')).toBeTruthy();
  });
});
