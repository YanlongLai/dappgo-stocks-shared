import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { ThresholdAlertSheet, type ThresholdAlertSheetLabels } from './ThresholdAlertSheet';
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
