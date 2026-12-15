import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { DappGoModal, DappGoModalHost, showDappGoModal, useDappGoModalStore } from './index';
import { renderWithTheme } from './testing';

describe('DappGoModal', () => {
  it('shows a Close button by default, with the tone icon and a heading title', () => {
    const onClose = jest.fn();
    renderWithTheme(<DappGoModal visible title="Saved" tone="success" onClose={onClose} />);
    expect(screen.getByRole('header', { name: 'Saved' })).toBeTruthy();
    expect(screen.getByText('icon:checkmark-circle-outline')).toBeTruthy();
    fireEvent.press(screen.getByText('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('runs an action and closes unless told not to', () => {
    const onClose = jest.fn(); const keep = jest.fn(); const go = jest.fn();
    renderWithTheme(
      <DappGoModal visible title="Delete?" onClose={onClose} actions={[
        { label: 'Keep', onPress: keep, variant: 'secondary', dismissOnPress: false },
        { label: 'Delete', onPress: go, variant: 'destructive' },
      ]} />,
    );
    fireEvent.press(screen.getByText('Keep'));
    expect(keep).toHaveBeenCalled(); expect(onClose).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Delete'));
    expect(go).toHaveBeenCalled(); expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a tap beside the card closes it; the message is not inside a pressable, which would stop it from scrolling on iOS', () => {
    const onClose = jest.fn();
    renderWithTheme(<DappGoModal visible title="Info" message="Long" onClose={onClose} testID="m" />);
    let node = screen.getByText('Long').parent;
    for (; node && node.props.testID !== 'm'; node = node.parent) expect(node.props.onPress).toBeUndefined();
    for (; node; node = node.parent) expect(node.props.onPress).toBeUndefined();
    fireEvent.press(screen.getByTestId('dappgo-modal-backdrop', { includeHiddenElements: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows a spinner instead of buttons while loading', () => {
    renderWithTheme(<DappGoModal visible loading title="Working" onClose={jest.fn()} />);
    expect(screen.queryByText('Close')).toBeNull();
  });
});

describe('DappGoModalHost', () => {
  afterEach(() => act(() => useDappGoModalStore.getState().closeModal()));

  it('renders whatever showDappGoModal opened, and closes it', () => {
    renderWithTheme(<DappGoModalHost />);
    expect(screen.queryByText('Hello')).toBeNull();
    act(() => showDappGoModal({ title: 'Hello', message: 'From anywhere' }));
    expect(screen.getByText('From anywhere')).toBeTruthy();
    fireEvent.press(screen.getByText('Close'));
    expect(useDappGoModalStore.getState().modal).toBeNull();
    expect(screen.queryByText('Hello')).toBeNull();
  });
});
