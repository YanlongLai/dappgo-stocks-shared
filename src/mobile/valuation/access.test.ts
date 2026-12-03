import { parseValuationIndex, rankValuations } from './valuation-v2';
import indexFixture from '../__fixtures__/valuation-v2/index.json';
import { createValuationAccess } from './access';

const { hubRows, isSampleSymbol, SAMPLE_SYMBOL } = createValuationAccess('AAPL');

const ranked = rankValuations(parseValuationIndex(indexFixture)!);

test('a subscriber sees every ranked stock', () => {
  const rows = hubRows(ranked, true);
  expect(rows.open).toHaveLength(ranked.length);
  expect(rows.lockedCount).toBe(0);
});

test('everyone else sees only the sample stock; the rest are counted, not named', () => {
  const rows = hubRows(ranked, false);
  expect(rows.open.map((entry) => entry.symbol)).toEqual([SAMPLE_SYMBOL]);
  expect(rows.lockedCount).toBe(ranked.length - 1);
});

test('without the sample stock in the list nothing is open', () => {
  const rows = hubRows(ranked.filter((entry) => entry.symbol !== SAMPLE_SYMBOL), false);
  expect(rows.open).toEqual([]);
  expect(rows.lockedCount).toBe(ranked.length - 1);
});

test('the sample check ignores case', () => {
  expect(isSampleSymbol('aapl')).toBe(true);
  expect(isSampleSymbol('MSFT')).toBe(false);
});

test('a preview from the gateway has only the sample row; the locked count comes from the zone counts', () => {
  const preview = ranked.filter((entry) => entry.symbol === SAMPLE_SYMBOL);
  const rows = hubRows(preview, false, 42);
  expect(rows.open.map((entry) => entry.symbol)).toEqual([SAMPLE_SYMBOL]);
  expect(rows.lockedCount).toBe(41);
  expect(hubRows([], false, 0).lockedCount).toBe(0);
});

test('each app passes its own sample stock', () => {
  const tw = createValuationAccess('2330');
  expect(tw.SAMPLE_SYMBOL).toBe('2330');
  expect(tw.isSampleSymbol(' 2330'.trim())).toBe(true);
  expect(tw.isSampleSymbol('2317')).toBe(false);
  expect(tw.hubRows(ranked, false).open).toEqual([]);
  expect(createValuationAccess('aapl').SAMPLE_SYMBOL).toBe('AAPL');
});
