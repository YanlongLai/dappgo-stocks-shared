import { readConditionBoard, readConditionMarket } from './condition-board';
import { backtestMessages, CONDITION_FLIP_KEYS, CONDITION_GROUP_OF, conditionFlipRows, conditionValue, distanceFromAverage } from './condition-flip';

const KEYS = Object.keys(CONDITION_GROUP_OF);
const item = (key: string, met: boolean, evidence = 'weak', direction?: string) => ({ key, met, evidence, ...(direction ? { direction } : {}) });
const data = (items: object[], row: object = {}, market?: object) => ({ signal_board: { schema_version: 1, as_of_date: '2026-12-04', tickers: { A: { checklist: { items }, ...row } }, ...(market ? { market } : {}) } });

describe('condition rows', () => {
  it('groups by trend, flows, cautions and keeps the engine order inside', () => {
    const d = data([item('earnings_soon', false), item('margin_rising', true, 'edge', 'down'), item('stronger_than_market', true), item('trend_up', false)], {}, { checklist: { items: [{ ...item('vix_elevated', true), samples: 18, horizon_days: 20 }] }, vix: 26 });
    const rows = conditionFlipRows(readConditionBoard(d, 'A', KEYS), readConditionMarket(d, KEYS));
    expect(rows.map((r) => [r.group, r.key, r.state])).toEqual([
      ['trend', 'stronger_than_market', 'met'], ['trend', 'trend_up', 'notMet'], ['flows', 'margin_rising', 'adverse'],
      ['cautions', 'earnings_soon', 'notMet'], ['cautions', 'vix_elevated', 'met'],
    ]);
    expect(rows[4]).toMatchObject({ samples: 18, horizonDays: 20, value: { key: 'conditions.value.vix', params: { value: 26 } } });
  });

  it('no board, no rows; an ungrouped condition is a caution', () => {
    expect(conditionFlipRows(null)).toEqual([]);
    expect(conditionFlipRows(readConditionBoard(data([item('new_one', true)]), 'A', ['new_one']))[0].group).toBe('cautions');
  });

  it('reads today’s number of each condition, or none', () => {
    const raw = { trend: { volume_ratio: 1.8 }, rel_strength_20d: -1.6, days_to_earnings: 0, vrp: 6, chips: { foreign_5d_rel: 0.031, foreign_streak: -2, trust_streak: 4, margin_chg_5d_pct: 1.2 } };
    const value = (key: string) => conditionValue(key, raw, { vsAveragePct: 4.1 });
    expect(value('trend_up')).toEqual({ key: 'conditions.value.vsAverage', params: { pct: 4.1 } });
    expect(value('volume_confirms')?.params).toEqual({ ratio: 1.8 });
    expect(value('stronger_than_market')?.params).toEqual({ pct: -1.6 });
    expect(value('earnings_soon')?.params).toEqual({ days: 0 });
    expect(value('foreign_buying')?.params?.pct).toBeCloseTo(3.1);
    expect(value('foreign_streak_3')).toEqual({ key: 'conditions.value.sellStreak', params: { days: 2 } });
    expect(value('trust_streak_3')).toEqual({ key: 'conditions.value.buyStreak', params: { days: 4 } });
    for (const key of KEYS) {
      expect(conditionValue(key, {})).toBeNull();
      const found = value(key);
      if (found) expect(CONDITION_FLIP_KEYS).toContain(found.key);
    }
  });

  it('distance from the average needs the whole window', () => {
    expect(distanceFromAverage(Array(49).fill(10))).toBeNull();
    expect(distanceFromAverage([...Array(49).fill(10), 20])).toBeCloseTo((20 / 10.2 - 1) * 100);
    expect(distanceFromAverage([...Array(49).fill(10), Number.NaN])).toBeNull();
  });
});

describe('backtest messages', () => {
  const keys = (verdict: never, direction: 'up' | 'down' | null = null, horizonDays: number | null = null) => backtestMessages({ verdict, direction, horizonDays, samples: null }).map((m) => m.key);

  it('says the direction when it is known, also when it is down', () => {
    expect(keys('edge' as never, 'down')).toEqual(['conditions.verdict.edge', 'conditions.direction.down']);
    expect(keys('reverse' as never, 'down', 5)).toEqual(['conditions.verdict.reverse', 'conditions.direction.down', 'conditions.horizon']);
    expect(keys('weak' as never)).toEqual(['conditions.verdict.weak']);
  });

  it('no direction for a verdict that found nothing', () => {
    expect(keys('no_evidence' as never, 'up')).toEqual(['conditions.verdict.no_evidence']);
    expect(keys('untested' as never, 'up', 5)).toEqual(['conditions.verdict.untested']);
  });

  it('has no key that counts conditions', () => {
    expect(CONDITION_FLIP_KEYS.filter((k) => /count|total|metOf/i.test(k))).toEqual([]);
  });
});
