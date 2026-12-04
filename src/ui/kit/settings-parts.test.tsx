import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AnalyticsIdLine, AppUserIdRow, FollowDappGoCard, SwitchRow } from './SettingsParts';
import { useDappGoModalStore } from './modal-store';
import { renderWithTheme } from './testing';

describe('AnalyticsIdLine', () => {
  it('shows the id once loaded and copies it, then says Copied', async () => {
    const copy = jest.fn(async () => {});
    renderWithTheme(<AnalyticsIdLine loadId={async () => 'abc123'} copy={copy} />);
    expect(await screen.findByText('Analytics ID: abc123')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByTestId('about-analytics-id-copy')); });
    expect(copy).toHaveBeenCalledWith('abc123');
    expect(screen.getByText('Copied')).toBeTruthy();
  });

  it('renders nothing without an id', async () => {
    renderWithTheme(<AnalyticsIdLine loadId={async () => null} copy={jest.fn()} />);
    await act(async () => {});
    expect(screen.queryByTestId('about-analytics-id-row')).toBeNull();
  });
});

describe('AppUserIdRow', () => {
  it('shows …, then the id; copying confirms in the app modal', async () => {
    const copy = jest.fn(async () => {});
    renderWithTheme(<AppUserIdRow loadId={async () => '$RCAnonymousID:42'} copy={copy} />);
    expect(screen.getByText('…')).toBeTruthy();
    expect(await screen.findByText('$RCAnonymousID:42')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByTestId('settings-app-user-id')); });
    expect(copy).toHaveBeenCalledWith('$RCAnonymousID:42');
    expect(useDappGoModalStore.getState().modal).toMatchObject({ title: 'Copied', tone: 'success' });
  });

  it('says Unavailable and cannot copy when there is no id', async () => {
    const copy = jest.fn();
    renderWithTheme(<AppUserIdRow loadId={async () => null} copy={copy} />);
    expect(await screen.findByText('Unavailable')).toBeTruthy();
    expect(screen.getByTestId('settings-app-user-id').props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe('FollowDappGoCard', () => {
  it('lists the follow links and hands the tapped one to the app', () => {
    const onOpen = jest.fn();
    renderWithTheme(<FollowDappGoCard variant="en" onOpen={onOpen} />);
    expect(screen.getByText('Follow DappGo')).toBeTruthy();
    const threads = screen.getByTestId('follow-threads');
    expect(threads.props.accessibilityLabel).toBe('Follow DappGo on Threads');
    fireEvent.press(threads);
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ network: 'threads' }));
    expect(StyleSheet.flatten(threads.props.style)).toMatchObject({ minHeight: 44 });
  });
});

describe('SwitchRow', () => {
  it('is a labelled switch that reports its state', () => {
    const onToggle = jest.fn();
    renderWithTheme(<SwitchRow label="Daily report" value onToggle={onToggle} testID="row" />);
    const sw = screen.getByLabelText('Daily report');
    expect(sw.props.accessibilityRole).toBe('switch');
    expect(sw.props.accessibilityState).toMatchObject({ checked: true, disabled: false });
    fireEvent(sw, 'valueChange', false);
    expect(onToggle).toHaveBeenCalled();
  });
});
