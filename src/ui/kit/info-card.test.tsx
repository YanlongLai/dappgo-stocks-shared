import React from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { fireEvent, screen, within } from '@testing-library/react-native';
import { Ellipse } from 'react-native-svg';
import { InfoCard } from './InfoCard';
import { TapRow } from './TapRow';
import { GuideSection } from './GuideSection';
import { SettingsGroup, SettingsRow } from './SettingsGroup';
import { renderWithTheme } from './testing';

const layout = (width: number, height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
const styleOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
const window = (fontScale: number) => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 800, scale: 3, fontScale });

afterEach(() => jest.restoreAllMocks());

describe('InfoCard', () => {
  it('shows icon, header title, subtitle, right slot and body', () => {
    renderWithTheme(<InfoCard kind="valuation" title="Valuation" subtitle="Dec 14 close" right={<Text>First</Text>}><Text>Body</Text></InfoCard>);
    expect(screen.getByRole('header', { name: 'Valuation' })).toBeTruthy();
    for (const text of ['Dec 14 close', 'First', 'Body']) expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getByText('icon:scale-outline', { includeHiddenElements: true })).toBeTruthy();
  });

  it('draws a glow for rank 1 to 3 that takes no touches, outside the card', () => {
    renderWithTheme(<InfoCard kind="ai" title="A" rank={1} testID="c" />);
    const glow = screen.getByTestId('c-glow', { includeHiddenElements: true });
    expect(glow.props.pointerEvents).toBe('none');
    expect(screen.UNSAFE_queryAllByType(Ellipse)).toHaveLength(0);
    fireEvent(glow, 'layout', layout(343, 200));
    expect(screen.UNSAFE_queryAllByType(Ellipse)).toHaveLength(1);
    expect(styleOf('c').overflow).toBeUndefined();
  });

  it('costs nothing for rank 4 (the default)', () => {
    renderWithTheme(<InfoCard kind="ai" title="A" testID="c" />);
    expect(screen.queryByTestId('c-glow', { includeHiddenElements: true })).toBeNull();
  });

  it('leaves spacing to a section body', () => {
    renderWithTheme(<><InfoCard kind="ai" title="A" testID="alone" /><GuideSection header={{ title: 'S', kind: 'ai' }}><InfoCard kind="ai" title="B" testID="inside" /></GuideSection></>);
    expect(styleOf('alone').marginBottom).toBe(24);
    expect(styleOf('inside').marginBottom).toBeUndefined();
  });
});

describe('TapRow', () => {
  it('is one button with everything in its label', () => {
    const onPress = jest.fn();
    renderWithTheme(<TapRow title="AMD" subtitle="Above its 50-day line" value="$168.90" valueSub="+3.4%" right={<Text>chart</Text>} rightLabel="Low" onPress={onPress} testID="row" />);
    const button = screen.getByRole('button', { name: 'AMD, Above its 50-day line, $168.90, +3.4%, Low' });
    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(styleOf('row').minHeight).toBe(52);
    expect(screen.getByText('icon:chevron-forward')).toBeTruthy();
  });

  it('has no chevron and is no button without onPress', () => {
    renderWithTheme(<TapRow title="Earnings" value="Feb 24" testID="row" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('icon:chevron-forward')).toBeNull();
    expect(screen.getByTestId('row').props.accessibilityLabel).toBe('Earnings, Feb 24');
  });

  it('puts the value under the title at large text sizes and never cuts it', () => {
    window(2);
    renderWithTheme(<TapRow title="Unternehmensnachrichten" value="12 Meldungen" onPress={jest.fn()} />);
    const value = screen.getByText('12 Meldungen');
    expect(StyleSheet.flatten(value.parent!.parent!.props.style)).toMatchObject({ alignItems: 'flex-start' });
    expect(value.props.numberOfLines).toBeUndefined();
  });
});

describe('SettingsGroup', () => {
  it('skips empty slots and draws nothing without rows', () => {
    renderWithTheme(<SettingsGroup title="Display" testID="g">{null}{false}</SettingsGroup>);
    expect(screen.queryByTestId('g')).toBeNull();
  });

  it('link rows open and say their value', () => {
    const onPress = jest.fn();
    renderWithTheme(<SettingsGroup title="Display" testID="g"><SettingsRow title="Language" value="Deutsch" onPress={onPress} /></SettingsGroup>);
    expect(screen.getByRole('header', { name: 'Display' })).toBeTruthy();
    fireEvent.press(within(screen.getByTestId('g')).getByRole('button', { name: 'Language, Deutsch' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a switch row is one switch: the whole row toggles', () => {
    const onChange = jest.fn();
    renderWithTheme(<SettingsRow kind="switch" title="Daily" subtitle="Once a day" value onValueChange={onChange} />);
    const rows = screen.getAllByRole('switch', { includeHiddenElements: false });
    expect(rows).toHaveLength(1);
    expect(rows[0].props.accessibilityLabel).toBe('Daily, Once a day');
    expect(rows[0].props.accessibilityState).toMatchObject({ checked: true, disabled: false });
    fireEvent.press(rows[0]);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('disabled rows do nothing, say so, and show no chevron', () => {
    const fn = jest.fn();
    renderWithTheme(<><SettingsRow kind="switch" title="A" value={false} onValueChange={fn} disabled testID="a" /><SettingsRow title="B" onPress={fn} disabled testID="b" /></>);
    for (const id of ['a', 'b']) {
      fireEvent.press(screen.getByTestId(id));
      expect(screen.getByTestId(id).props.accessibilityState).toMatchObject({ disabled: true });
    }
    expect(fn).not.toHaveBeenCalled();
    expect(screen.queryByText('icon:chevron-forward')).toBeNull();
  });

  it('a destructive row is red in Taiwan colours too', () => {
    renderWithTheme(<SettingsRow kind="destructive" title="Delete my data" onPress={jest.fn()} />, { app: 'tw' });
    expect(screen.getByText('Delete my data')).toHaveStyle({ color: '#d62828' });
    expect(screen.queryByText('icon:chevron-forward')).toBeNull();
  });
});
