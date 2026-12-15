import React from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';
import { ThresholdAlertSheet, type ThresholdAlertSheetLabels } from './ThresholdAlertSheet';
import { isSheetOpen } from './sheet-activity';
import { renderWithTheme } from './testing';

const labels: ThresholdAlertSheetLabels = {
  title: 'AAPL alert', condition: 'Notify when price is', above: 'Above', below: 'Below', threshold: 'Price', thresholdPlaceholder: 'e.g. 180',
  thresholdA11y: 'Alert price', note: 'Note', notePlaceholder: 'Optional', cancel: 'Cancel', confirm: 'Create alert',
};

describe('ThresholdAlertSheet', () => {
  it('prefills the current value and submits direction, number text and a trimmed note', () => {
    const onSubmit = jest.fn(); const onClose = jest.fn();
    const view = renderWithTheme(<ThresholdAlertSheet visible labels={labels} initialThreshold={182.5} onClose={onClose} onSubmit={onSubmit} />);
    expect(view.getByTestId('threshold-alert-sheet-threshold').props.value).toBe('182.5');
    fireEvent.press(view.getByText('Below'));
    fireEvent.changeText(view.getByTestId('threshold-alert-sheet-threshold'), '175');
    fireEvent.changeText(view.getByTestId('threshold-alert-sheet-note'), '  buy the dip ');
    fireEvent.press(view.getByTestId('threshold-alert-sheet-confirm'));
    expect(onSubmit).toHaveBeenCalledWith({ direction: 'below', thresholdText: '175', note: 'buy the dip' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open when the app rejects the draft (invalid number, limit reached)', () => {
    const onClose = jest.fn();
    const view = renderWithTheme(<ThresholdAlertSheet visible labels={labels} onClose={onClose} onSubmit={() => false} />);
    fireEvent.changeText(view.getByTestId('threshold-alert-sheet-threshold'), 'abc');
    fireEvent.press(view.getByTestId('threshold-alert-sheet-confirm'));
    expect(onClose).not.toHaveBeenCalled();
    expect(view.getByTestId('threshold-alert-sheet-threshold').props.value).toBe('abc');
  });

  it('cancel closes without submitting; the note field is optional; a bad initial value is ignored', () => {
    const onSubmit = jest.fn(); const onClose = jest.fn();
    const { note: _n, notePlaceholder: _p, ...withoutNote } = labels;
    const view = renderWithTheme(<ThresholdAlertSheet visible labels={withoutNote} initialThreshold={-1} onClose={onClose} onSubmit={onSubmit} />);
    expect(view.queryByTestId('threshold-alert-sheet-note')).toBeNull();
    expect(view.getByTestId('threshold-alert-sheet-threshold').props.value).toBe('');
    fireEvent.press(view.getByTestId('threshold-alert-sheet-cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('ThresholdAlertSheet and what lies over its bottom edge', () => {
  afterEach(() => jest.restoreAllMocks());

  it('Android: makes room for the keyboard only while it is open', () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    const on: Record<string, () => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, fn: () => void) => { on[event] = fn; return { remove: jest.fn() }; }) as never);
    const view = renderWithTheme(<ThresholdAlertSheet visible labels={labels} onClose={jest.fn()} onSubmit={jest.fn()} />);
    const avoiding = () => view.UNSAFE_getByType(KeyboardAvoidingView).props;
    expect(avoiding()).toMatchObject({ behavior: 'padding', enabled: false });
    act(() => on.keyboardDidShow());
    expect(avoiding().enabled).toBe(true);
    act(() => on.keyboardDidHide());
    expect(avoiding().enabled).toBe(false);
    os.restore();
  });

  it('iOS: always follows the keyboard, as before', () => {
    const view = renderWithTheme(<ThresholdAlertSheet visible labels={labels} onClose={jest.fn()} onSubmit={jest.fn()} />);
    expect(view.UNSAFE_getByType(KeyboardAvoidingView).props).toMatchObject({ behavior: 'padding', enabled: true });
  });

  it('keeps its buttons above the system bar; a centred tablet card needs no room', () => {
    const padding = (tablet: boolean) => {
      const view = renderWithTheme(<ThresholdAlertSheet visible tablet={tablet} bottomInset={48} labels={labels} onClose={jest.fn()} onSubmit={jest.fn()} />);
      const { paddingBottom } = StyleSheet.flatten(view.getByTestId('threshold-alert-sheet').props.style);
      view.unmount();
      return paddingBottom;
    };
    expect([padding(false), padding(true)]).toEqual([72, 24]);
  });
});

it('counts as an open sheet only while it is visible, so no ad opens over it', () => {
  const sheet = (visible: boolean) => <ThresholdAlertSheet visible={visible} labels={labels} onClose={jest.fn()} onSubmit={jest.fn()} />;
  const view = renderWithTheme(sheet(false));
  expect(isSheetOpen()).toBe(false);
  view.rerenderWithTheme(sheet(true));
  expect(isSheetOpen()).toBe(true);
  view.unmount();
  expect(isSheetOpen()).toBe(false);
});
