import { readConditionBoard, signedFixed } from './condition-board';

const KEYS = ['trend_up', 'margin_rising'] as const;

const payload = (row: unknown, extra: Record<string, unknown> = {}) => ({
  signal_board: { schema_version: 1, as_of_date: '2026-12-07', evidence_as_of: '2026-12-03', tickers: { '2330': row }, ...extra },
});

describe('readConditionBoard', () => {
  it('reads conditions, counts and the invalidation level', () => {
    const view = readConditionBoard(
      payload({
        price: 1000,
        checklist: {
          items: [
            { key: 'trend_up', met: true, evidence: 'no_evidence' },
            { key: 'margin_rising', met: false, evidence: 'edge' },
          ],
        },
        invalidation: { level: 960.5, distance_pct: -3.95, basis: '2x_atr14' },
        chips: { foreign_5d: 1200 },
      }),
      '2330',
      KEYS,
    );
    expect(view).toMatchObject({
      asOfDate: '2026-12-07',
      evidenceAsOf: '2026-12-03',
      price: 1000,
      met: 1,
      total: 2,
      invalidation: { level: 960.5, distancePct: -3.95, basis: 'atr' },
    });
    expect(view?.conditions).toEqual([
      { key: 'trend_up', met: true, evidence: 'no_evidence' },
      { key: 'margin_rising', met: false, evidence: 'edge' },
    ]);
    expect(view?.raw.chips).toEqual({ foreign_5d: 1200 });
  });

  it('drops keys the app has no wording for, duplicates and rows without a boolean', () => {
    const view = readConditionBoard(
      payload({
        checklist: {
          items: [
            { key: 'brand_new_condition', met: true, evidence: 'edge' },
            { key: 'trend_up', met: true },
            { key: 'trend_up', met: false, evidence: 'edge' },
            { key: 'margin_rising', met: 'yes', evidence: 'edge' },
            null,
          ],
        },
      }),
      '2330',
      KEYS,
    );
    expect(view?.conditions).toEqual([{ key: 'trend_up', met: true, evidence: 'untested' }]);
  });

  it('keeps the engine name of a non-ATR basis and drops a bad level', () => {
    const basis = (invalidation: unknown) => readConditionBoard(payload({ invalidation }), '2330', KEYS)?.invalidation;
    expect(basis({ level: 950, basis: 'ma50' })).toEqual({ level: 950, distancePct: null, basis: 'ma50' });
    expect(basis({ level: 950 })?.basis).toBe('other');
    expect(basis({ level: 0, basis: 'ma50' })).toBeNull();
    expect(basis({ level: Number.NaN })).toBeNull();
  });

  it('returns null without a block, for another symbol, or for a newer shape', () => {
    expect(readConditionBoard({}, '2330', KEYS)).toBeNull();
    expect(readConditionBoard(null, '2330', KEYS)).toBeNull();
    expect(readConditionBoard(payload({}), '2317', KEYS)).toBeNull();
    expect(readConditionBoard(payload({}, { schema_version: 2 }), '2330', KEYS)).toBeNull();
  });

  it('gives an empty list when the row has no checklist', () => {
    expect(readConditionBoard(payload({ price: 10 }), '2330', KEYS)).toMatchObject({ conditions: [], met: 0, total: 0, invalidation: null });
  });
});

describe('signedFixed', () => {
  it('signs and never prints a negative zero', () => {
    expect(signedFixed(2.44)).toBe('+2.4');
    expect(signedFixed(-3.86)).toBe('-3.9');
    expect(signedFixed(-0.01)).toBe('0.0');
    expect(signedFixed(1.234, 2)).toBe('+1.23');
  });
});
