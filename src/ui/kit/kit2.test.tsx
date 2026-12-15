import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { Chip, EmptyState, MetricCard, MetricGrid, SegmentedControl, SuggestedPicks } from './index';
import { KitGallery } from './gallery/KitGallery';
import { renderWithTheme, testIcon, TEST_LIGHT_COLORS } from './testing';
import * as themeModule from './theme';

describe('Chip', () => {
  it('reports selection and fires once per tap', () => {
    const onPress = jest.fn();
    renderWithTheme(<Chip label="偏多 15" selected onPress={onPress} />);
    const chip = screen.getByRole('button', { name: '偏多 15' });
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
    expect(chip).toHaveStyle({ minHeight: 44, backgroundColor: TEST_LIGHT_COLORS.accent });
    fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire when disabled', () => {
    const onPress = jest.fn();
    renderWithTheme(<Chip label="off" disabled onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'off' }));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('SegmentedControl', () => {
  it('selects by index and only re-renders the segments that change', () => {
    const onChange = jest.fn();
    const tree = (i: number) => <SegmentedControl segments={['A', 'B', 'C']} selectedIndex={i} onChange={onChange} />;
    const { rerenderWithTheme } = renderWithTheme(tree(0));
    fireEvent.press(screen.getByRole('tab', { name: 'C' }));
    expect(onChange).toHaveBeenCalledWith(2);
    const spy = jest.spyOn(themeModule, 'useUITheme');
    rerenderWithTheme(tree(2));
    // Container + the two chips whose selection changed (A off, C on); B is skipped.
    expect(spy.mock.calls.length).toBeLessThanOrEqual(3);
    spy.mockRestore();
    expect(screen.getByRole('tab', { name: 'C' }).props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe('MetricCard', () => {
  it('reads as one sentence with direction, and shows an arrow', () => {
    renderWithTheme(<MetricCard label="Win rate" value="62%" tone="positive" />);
    expect(screen.getByRole('text', { name: 'Win rate: up 62%' })).toBeTruthy();
    expect(screen.getByText('icon:caret-up')).toBeTruthy();
  });

  it('adds the sub line to the card and to the spoken label', () => {
    renderWithTheme(<MetricCard label="RSI 14" value="71.2" subLabel="Overbought" />);
    expect(screen.getByRole('text', { name: 'RSI 14: 71.2, Overbought' })).toBeTruthy();
    expect(screen.getByText('Overbought')).toBeTruthy();
  });

  it('grid lays out every card', () => {
    renderWithTheme(
      <MetricGrid columns={4}>
        <MetricCard label="a" value="1" />
        <MetricCard label="b" value="2" />
      </MetricGrid>,
    );
    expect(screen.getByRole('text', { name: 'a: 1' })).toBeTruthy();
    expect(screen.getByRole('text', { name: 'b: 2' })).toBeTruthy();
  });
});

describe('EmptyState', () => {
  it('shows the reason and one action', () => {
    const onPress = jest.fn();
    renderWithTheme(<EmptyState icon="star-outline" message="No favourites yet" action={{ label: 'Browse', onPress }} />);
    expect(screen.getByText('No favourites yet')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Browse' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('KitGallery', () => {
  it('renders all three apps in light and dark', () => {
    renderWithTheme(<KitGallery icon={testIcon} />);
    for (const app of ['options', 'us', 'tw']) {
      for (const mode of ['light', 'dark']) expect(screen.getByTestId(`gallery-${app}-${mode}`)).toBeTruthy();
    }
    for (const id of ['us-light-large', 'tw-dark-large']) expect(screen.getByTestId(`gallery-${id}`)).toBeTruthy();
    expect(screen.getAllByText('訊號摘要')).toHaveLength(6);
  });
});


describe('SuggestedPicks', () => {
  const labels = { title: 'Today', add: 'Add', added: 'Added', addAll: 'Add all' };
  const items = [
    { id: 'NVDA', title: 'NVDA', reason: 'Bullish', metric: '+2.6%' },
    { id: 'MSFT', title: 'MSFT', reason: 'Bullish' },
    { id: 'AAPL', title: 'AAPL', reason: 'Bullish' },
  ];

  it('adds one pick and shows the ones already added', () => {
    const onAdd = jest.fn();
    renderWithTheme(<SuggestedPicks items={items} addedIds={new Set(['MSFT'])} onAdd={onAdd} labels={labels} />);
    fireEvent.press(screen.getByRole('button', { name: 'Add NVDA' }));
    expect(onAdd).toHaveBeenCalledWith(items[0]);
    const added = screen.getByRole('button', { name: 'MSFT, Added' });
    fireEvent.press(added);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('"add all" adds only what is missing, and hides when one or none remain', () => {
    const onAddAll = jest.fn();
    const { rerenderWithTheme } = renderWithTheme(
      <SuggestedPicks items={items} addedIds={new Set(['MSFT'])} onAdd={jest.fn()} onAddAll={onAddAll} labels={labels} />,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Add all' }));
    expect(onAddAll).toHaveBeenCalledWith([items[0], items[2]]);
    rerenderWithTheme(<SuggestedPicks items={items} addedIds={new Set(['MSFT', 'NVDA'])} onAdd={jest.fn()} onAddAll={onAddAll} labels={labels} />);
    expect(screen.queryByRole('button', { name: 'Add all' })).toBeNull();
  });

  it('renders nothing without picks', () => {
    renderWithTheme(<SuggestedPicks items={[]} addedIds={new Set()} onAdd={jest.fn()} labels={labels} testID="sp" />);
    expect(screen.queryByTestId('sp')).toBeNull();
  });
});
