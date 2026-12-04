import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';
import { SwipeToDeleteCard } from './SwipeToDeleteCard';
import { renderWithTheme } from './testing';

jest.mock('./useReduceMotion', () => ({ useReduceMotion: () => true }));

const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;

describe('SwipeToDeleteCard', () => {
  it('fills the whole row with the app destructive colour in swipe-to-confirm mode', () => {
    const { getByRole } = renderWithTheme(
      <SwipeToDeleteCard onDelete={() => undefined} swipeToConfirm actionColor="#c94b55">
        <Text>Favorite row</Text>
      </SwipeToDeleteCard>,
    );
    expect(flat(getByRole('button', { name: 'Delete' }).props.style)).toMatchObject({
      backgroundColor: '#c94b55', left: 0, right: 0, borderRadius: 0,
    });
  });

  it('shows a fixed-width action on the right in button mode, defaulting to the negative colour', () => {
    const { getByTestId, getByText } = renderWithTheme(
      <SwipeToDeleteCard onDelete={() => undefined} actionLabel="Remove" actionWidth={96}>
        <Text>Row</Text>
      </SwipeToDeleteCard>,
    );
    const style = flat(getByTestId('swipe-delete-action').props.style);
    expect(style).toMatchObject({ right: 0, width: 96 });
    expect(style.backgroundColor).toBeTruthy();
    expect(getByText('Remove')).toBeTruthy();
    expect(getByText('icon:trash-outline')).toBeTruthy();
  });

  it('does not begin a swipe while disabled', () => {
    const { getByTestId } = renderWithTheme(
      <SwipeToDeleteCard onDelete={() => undefined} swipeToConfirm disabled>
        <Text>Row</Text>
      </SwipeToDeleteCard>,
    );
    expect(getByTestId('swipe-delete-content').props.onMoveShouldSetResponder(null, { dx: -64, dy: 0 })).toBe(false);
  });

  it('passes a reset function when the confirm-mode action is pressed', () => {
    const onDelete = jest.fn();
    const { getByRole } = renderWithTheme(
      <SwipeToDeleteCard onDelete={onDelete} swipeToConfirm><Text>Row</Text></SwipeToDeleteCard>,
    );
    fireEvent.press(getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledWith(expect.any(Function));
    act(() => onDelete.mock.calls[0][0]());
  });

  it('calls onDelete without a reset in button mode when dismissOnAction is off', () => {
    const onDelete = jest.fn();
    const { getByRole } = renderWithTheme(
      <SwipeToDeleteCard onDelete={onDelete} dismissOnAction={false}><Text>Row</Text></SwipeToDeleteCard>,
    );
    fireEvent.press(getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledWith();
  });

  it('keeps the card text readable for screen readers', () => {
    const { getByText } = renderWithTheme(
      <SwipeToDeleteCard onDelete={() => undefined}><Text>AAPL record</Text></SwipeToDeleteCard>,
    );
    expect(getByText('AAPL record')).toBeTruthy();
  });
});
