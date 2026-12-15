import React from 'react';
import { FlatList, Text } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderWithTheme } from '../kit/testing';
import { SmartList } from './SmartList';

const text = { label: {}, sub: {}, body: {}, value: {}, title: {} };
const theme = { card: '#fff', border: '#ddd', background: '#eee', textHeading: '#000', textMuted: '#666', accent: '#44f', onAccent: '#fff', text } as never;
const labels = new Proxy({}, { get: (_t, key) => (['resultCount', 'afterAdd', 'removeChip', 'showMore', 'sortedBy'].includes(String(key)) ? (n: unknown) => `${String(key)} ${String(n)}` : String(key)) }) as never;
const items = ['AAPL', 'NVDA'].map((symbol) => ({ symbol, name: symbol, facets: {}, numbers: { change: 1 }, favorite: false }));
const cfg = { segmentOf: () => null, segments: [], facets: [], sorts: { change: { key: 'change', dir: 'desc' } } } as never;
const show = () => renderWithTheme(
  <SmartList items={items as never} cfg={cfg} segments={[]} defaultSort={'change' as never} sortOptions={[{ key: 'change', label: 'x' }]}
    renderRow={(it) => <Text>{it.symbol}</Text>} rowHeight={72} theme={theme} labels={labels} header={<Text>card</Text>} pinTop={100} testID="l" />,
);

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

it.each([[600, 492], [40, null]])('search at %s under the content above it: focusing brings it up to the pinned row', (y, offset) => {
  const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => undefined);
  show();
  fireEvent(screen.getByTestId('l-controls'), 'layout', { nativeEvent: { layout: { x: 0, y, width: 300, height: 200 } } });
  fireEvent(screen.getByTestId('l-search-input'), 'focus');
  act(() => { jest.advanceTimersByTime(400); });
  if (offset === null) expect(scroll).not.toHaveBeenCalled();
  else expect(scroll).toHaveBeenCalledWith({ offset, animated: true });
});
