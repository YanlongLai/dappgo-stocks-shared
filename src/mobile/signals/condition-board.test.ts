import { readConditionBoard, readConditionMarket, signedFixed } from './condition-board';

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
      { key: 'trend_up', met: true, evidence: 'no_evidence', direction: null, adverse: false },
      { key: 'margin_rising', met: false, evidence: 'edge', direction: null, adverse: false },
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
    expect(view?.conditions).toEqual([{ key: 'trend_up', met: true, evidence: 'untested', direction: null, adverse: false }]);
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

describe('readConditionMarket', () => {
  const MARKET_KEYS = ['vix_backwardation', 'vix_elevated'] as const;
  const withMarket = (market: unknown, extra: Record<string, unknown> = {}) => ({
    signal_board: { schema_version: 1, as_of_date: '2026-12-04', tickers: {}, market, ...extra },
  });
  const market = {
    vix: 27.1,
    vix_3m: 24.8,
    as_of_date: '2026-12-07',
    checklist: {
      items: [
        { key: 'vix_backwardation', met: true, evidence: 'edge', samples: 10, horizon_days: 20 },
        { key: 'vix_elevated', met: true, evidence: 'edge', samples: 19.4, horizon_days: 20 },
        { key: 'brand_new_market_condition', met: true, evidence: 'edge', samples: 5 },
      ],
    },
  };

  it('reads the market conditions with their sample counts and horizon', () => {
    const view = readConditionMarket(withMarket(market), MARKET_KEYS);
    expect(view?.asOfDate).toBe('2026-12-07');
    expect(view?.conditions).toEqual([
      { key: 'vix_backwardation', met: true, evidence: 'edge', direction: null, adverse: false, samples: 10, horizonDays: 20 },
      { key: 'vix_elevated', met: true, evidence: 'edge', direction: null, adverse: false, samples: 19, horizonDays: 20 },
    ]);
    expect(view?.raw.vix).toBe(27.1);
  });

  it('falls back to the block date and drops bad counts', () => {
    const view = readConditionMarket(
      withMarket({ checklist: { items: [{ key: 'vix_elevated', met: false, samples: -1, horizon_days: 'x' }] } }),
      MARKET_KEYS,
    );
    expect(view).toMatchObject({ asOfDate: '2026-12-04' });
    expect(view?.conditions).toEqual([{ key: 'vix_elevated', met: false, evidence: 'untested', direction: null, adverse: false, samples: null, horizonDays: null }]);
  });

  it('is null without a market part, with no known condition, or for a newer shape', () => {
    expect(readConditionMarket({ signal_board: { schema_version: 1, tickers: {} } }, MARKET_KEYS)).toBeNull();
    expect(readConditionMarket(null, MARKET_KEYS)).toBeNull();
    expect(readConditionMarket(withMarket({ checklist: { items: [{ key: 'other', met: true }] } }), MARKET_KEYS)).toBeNull();
    expect(readConditionMarket(withMarket(market, { schema_version: 2 }), MARKET_KEYS)).toBeNull();
    expect(readConditionMarket(withMarket('broken'), MARKET_KEYS)).toBeNull();
  });
});

// The tw-stocks-core output shape since db238c8 (review round 1 of tw #73):
// every item carries `direction`; `met` excludes held items pointing down,
// `adverse_met` counts them.
describe('readConditionBoard with direction (tw #73 db238c8 shape)', () => {
  const TW_KEYS = ['trend_up', 'foreign_buying', 'trust_streak_3', 'margin_rising', 'momentum_strong'] as const;
  const engineRow = {
    price: 1000,
    checklist: {
      items: [
        { key: 'trend_up', met: true, detail: 'd', evidence: 'edge', direction: 'up' },
        { key: 'foreign_buying', met: false, detail: 'd', evidence: 'weak', direction: 'up' },
        { key: 'trust_streak_3', met: true, detail: 'd', evidence: 'reverse', direction: 'down' },
        { key: 'margin_rising', met: true, detail: 'd', evidence: 'edge', direction: 'down' },
        { key: 'momentum_strong', met: true, detail: 'd', evidence: 'edge', direction: 'up' },
        { key: 'not_in_this_app', met: true, detail: 'd', evidence: 'edge', direction: 'up' },
      ],
      met: 3,
      adverse_met: 2,
      total: 6,
    },
  };

  it('never counts or marks a held down item as met', () => {
    const view = readConditionBoard(payload(engineRow), '2330', TW_KEYS);
    expect(view).toMatchObject({ met: 2, adverseMet: 2, total: 5 });
    const byKey = Object.fromEntries((view?.conditions ?? []).map((c) => [c.key, c]));
    expect(byKey.margin_rising).toEqual({ key: 'margin_rising', met: false, evidence: 'edge', direction: 'down', adverse: true });
    expect(byKey.trust_streak_3).toEqual({ key: 'trust_streak_3', met: false, evidence: 'reverse', direction: 'down', adverse: true });
    expect(byKey.trend_up).toMatchObject({ met: true, direction: 'up', adverse: false });
    expect(byKey.foreign_buying).toMatchObject({ met: false, direction: 'up', adverse: false });
  });

  it('agrees with the engine counts when every key is shown', () => {
    const view = readConditionBoard(payload(engineRow), '2330', [...TW_KEYS, 'not_in_this_app'] as const);
    expect(view?.met).toBe(engineRow.checklist.met);
    expect(view?.adverseMet).toBe(engineRow.checklist.adverse_met);
  });

  it('a down item that does not hold is simply not met, not adverse', () => {
    const row = { checklist: { items: [{ key: 'margin_rising', met: false, evidence: 'edge', direction: 'down' }] } };
    const view = readConditionBoard(payload(row), '2330', TW_KEYS);
    expect(view?.conditions[0]).toMatchObject({ met: false, adverse: false, direction: 'down' });
    expect(view).toMatchObject({ met: 0, adverseMet: 0 });
  });

  it('older data without direction keeps the old count; unknown directions are ignored', () => {
    const row = {
      checklist: {
        items: [
          { key: 'margin_rising', met: true, evidence: 'edge' },
          { key: 'trend_up', met: true, evidence: 'edge', direction: 'sideways' },
        ],
      },
    };
    const view = readConditionBoard(payload(row), '2330', TW_KEYS);
    expect(view).toMatchObject({ met: 2, adverseMet: 0 });
    expect(view?.conditions.every((c) => c.direction === null && !c.adverse)).toBe(true);
  });
});

