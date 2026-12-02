import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { Chip, EmptyState, MetricCard, MetricGrid, SegmentedControl } from './index';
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
    expect(screen.getAllByText('訊號摘要')).toHaveLength(6);
  });
});

