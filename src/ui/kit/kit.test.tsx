import React from 'react';
import * as themeModule from './theme';
import { Text } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { Card, PricePill, SECTION_ICONS, SECTION_KINDS, SectionHeader } from './index';
import { createThemedStyles, FALLBACK_THEME } from './theme';
import { renderWithTheme, TEST_DARK_COLORS } from './testing';

describe('Card', () => {
  it('is one accessible button when pressable', () => {
    const onPress = jest.fn();
    renderWithTheme(
      <Card onPress={onPress} accessibilityLabel="Open NVDA">
        <Text>NVDA</Text>
      </Card>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Open NVDA' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('uses the theme surface in dark mode', () => {
    renderWithTheme(<Card testID="c"><Text>x</Text></Card>, { isDark: true });
    expect(screen.getByTestId('c')).toHaveStyle({ backgroundColor: TEST_DARK_COLORS.card, borderRadius: 14 });
  });

  it('styles do not change identity between renders', () => {
    const { rerenderWithTheme } = renderWithTheme(<Card testID="c"><Text>a</Text></Card>);
    const first = screen.getByTestId('c').props.style;
    rerenderWithTheme(<Card testID="c"><Text>b</Text></Card>);
    expect(screen.getByTestId('c').props.style[0]).toBe(first[0]);
  });
});

describe('PricePill', () => {
  it('colours by meaning and reads the meaning aloud', () => {
    renderWithTheme(<PricePill value="$2.35" variant="income" testID="p" />);
    expect(screen.getByLabelText('$2.35, income')).toBeTruthy();
    expect(screen.getByText('$2.35')).toHaveStyle({ color: FALLBACK_THEME.colors.positive, fontVariant: ['tabular-nums'] });
  });

  it('skips re-rendering when the parent re-renders with the same props', () => {
    const spy = jest.spyOn(themeModule, 'useUITheme');
    const tree = (n: number) => (<><Text>{`parent ${n}`}</Text><PricePill value="182.40" variant="income" /></>);
    const { rerenderWithTheme } = renderWithTheme(tree(1));
    rerenderWithTheme(tree(2));
    rerenderWithTheme(tree(3));
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('keeps a column width for tables and hugs the text inline', () => {
    renderWithTheme(<><PricePill value="1" testID="col" /><PricePill value="2" layout="inline" testID="inl" /></>);
    expect(screen.getByTestId('col')).toHaveStyle({ minWidth: 84 });
    expect(screen.getByTestId('inl')).not.toHaveStyle({ minWidth: 84 });
  });

  it('applies the US / TW reading scale', () => {
    renderWithTheme(<PricePill value="182.40" size="md" />, { app: 'us' });
    expect(screen.getByText('182.40')).toHaveStyle({ fontSize: 16.5 });
  });

  it('uses the app translator for the spoken label', () => {
    renderWithTheme(<PricePill value="248" variant="loss" />, { t: () => '{value}，虧損' });
    expect(screen.getByLabelText('248，虧損')).toBeTruthy();
  });
});

describe('SectionHeader', () => {
  it('shows title, subtitle and a 44 pt "see all" link', () => {
    const onPress = jest.fn();
    renderWithTheme(<SectionHeader title="Signals" kind="signals" subtitle="25 stocks" action={{ label: 'See all', onPress }} />);
    expect(screen.getByRole('header', { name: 'Signals' })).toBeTruthy();
    expect(screen.getByText('25 stocks')).toBeTruthy();
    const link = screen.getByRole('button', { name: 'See all' });
    expect(link).toHaveStyle({ minHeight: 44 });
    fireEvent.press(link);
    expect(onPress).toHaveBeenCalled();
  });

  it('opens and closes the explanation', () => {
    renderWithTheme(<SectionHeader title="High CP" kind="strategies" help={{ term: 'CP', definition: 'Credit per unit of risk.' }} />);
    fireEvent.press(screen.getByRole('button', { name: 'Show explanation: CP' }));
    expect(screen.getByText('Credit per unit of risk.')).toBeTruthy();
    fireEvent.press(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);
    expect(screen.queryByText('Credit per unit of risk.')).toBeNull();
  });

  it('renders icons through the app icon slot', () => {
    renderWithTheme(<SectionHeader title="Flow" icon="pulse" />);
    expect(screen.getByText('icon:pulse')).toBeTruthy();
  });

  it('takes the icon for a kind from the shared table', () => {
    renderWithTheme(<SectionHeader title="Market today" kind="market" />);
    expect(screen.getByText(`icon:${SECTION_ICONS.market}`)).toBeTruthy();
  });

  it('a section without kind or icon does not compile', () => {
    // @ts-expect-error every section needs an icon (kind or icon)
    const bare = <SectionHeader title="Bare" />;
    // @ts-expect-error kind and icon are exclusive
    const both = <SectionHeader title="Both" kind="market" icon="pulse" />;
    expect([bare, both]).toHaveLength(2);
  });

  it('with fold on, the help and see-all buttons stay separate for screen readers', () => {
    const onToggle = jest.fn();
    const onPress = jest.fn();
    renderWithTheme(
      <SectionHeader title="Flow" titleSuffix=" · 12/8" kind="flow" help={{ term: 'P/C', definition: 'Put/call.' }}
        action={{ label: 'See all', onPress }} collapse={{ collapsed: false, onToggle }} />,
    );
    expect(screen.getByRole('button', { name: 'Flow  · 12/8' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'See all' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Show explanation: P/C' })).toBeTruthy();
  });

  it('folds: the title toggles and reports its state', () => {
    const onToggle = jest.fn();
    const { rerenderWithTheme } = renderWithTheme(
      <SectionHeader title="Indicators" kind="indicators" collapse={{ collapsed: true, onToggle }} testID="ind" />,
    );
    const row = screen.getByRole('button', { name: 'Indicators' });
    expect(row.props.accessibilityState).toEqual({ expanded: false });
    expect(screen.getByText('icon:chevron-down', { includeHiddenElements: true })).toBeTruthy();
    fireEvent.press(row);
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerenderWithTheme(<SectionHeader title="Indicators" kind="indicators" collapse={{ collapsed: false, onToggle }} testID="ind" />);
    expect(screen.getByText('icon:chevron-up', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('SECTION_ICONS', () => {
  it('maps every kind to one icon name, distinct across kinds', () => {
    const names = SECTION_KINDS.map((k) => SECTION_ICONS[k]);
    expect(names.every((n) => typeof n === 'string' && n.length > 0)).toBe(true);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('createThemedStyles', () => {
  it('builds styles once per theme', () => {
    const factory = jest.fn(() => ({ box: { padding: 4 } }));
    const useStyles = createThemedStyles(factory);
    const a = useStyles(FALLBACK_THEME);
    const b = useStyles(FALLBACK_THEME);
    expect(a).toBe(b);
    expect(factory).toHaveBeenCalledTimes(1);
  });
});
