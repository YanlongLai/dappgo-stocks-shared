import fs from 'node:fs';
import path from 'node:path';
import { CARD_DE, CARD_ZH } from '../../ui/kit/gallery/card-strings';
import { gapMessage, isLossMaking, noZoneKey, VALUATION_CARD_KEYS, valuationAnchorRows, valuationCardState, valuationMark } from './card-state';
import { findBannedValuationTerm, parseValuationDetail, type ValuationDetail, type ValuationIndexEntry } from './valuation-v2';

const NFLX = parseValuationDetail(JSON.parse(fs.readFileSync(path.join(__dirname, '../__fixtures__/valuation-v2/NFLX.json'), 'utf8')))!;
const entry = (over: Partial<ValuationIndexEntry> = {}): ValuationIndexEntry => ({
  symbol: 'A', name: 'A', sector: '', status: 'ok', current_price: 182.4, range: { low: 148, base: 175, high: 204 }, zone: 'within', gap_pct: 4.2,
  confidence: 'high', zone_since: null, score: null, score_parts: null, conditions: [], conditions_met: 0, facts: null, warnings: [], ...over,
});
const pro = { entitled: true };

describe('valuation card state', () => {
  it('full for a subscriber, only the word for everyone else', () => {
    expect(valuationCardState(entry(), pro)).toMatchObject({ kind: 'full', band: 'within', price: 182.4, low: 148, base: 175, high: 204 });
    const locked = valuationCardState(entry(), { entitled: false });
    expect(locked).toEqual({ kind: 'locked', band: 'within' });
    expect(/\d/.test(JSON.stringify(locked))).toBe(false);
    // The mark is in the middle of its zone, wherever the price really is.
    expect(valuationMark(locked)).toBe(valuationMark(valuationCardState(entry({ current_price: 203 }), { entitled: false })));
  });

  it('low confidence or a big change in earnings names no zone, for anyone', () => {
    for (const entitled of [true, false]) {
      const state = (over: Partial<ValuationIndexEntry>) => valuationCardState(entry(over), { entitled });
      expect(state({ confidence: 'low' })).toEqual({ kind: 'low_confidence', reason: 'data' });
      expect(state({ warnings: ['earnings_changed_sharply'] })).toEqual({ kind: 'low_confidence', reason: 'earnings' });
      expect(state({ warnings: ['share_count_changed'] })).toEqual({ kind: 'low_confidence', reason: 'shares' });
      expect(valuationMark(state({ confidence: 'low' }))).toBeNull();
    }
  });

  it('not applicable for funds and loss-making companies; unavailable without a range', () => {
    expect(valuationCardState(entry({ status: 'not_applicable', range: null, zone: null }), pro)).toEqual({ kind: 'not_applicable', reason: 'fund' });
    expect(valuationCardState(entry(), { entitled: true, lossMaking: true })).toEqual({ kind: 'not_applicable', reason: 'loss' });
    expect(valuationCardState(entry({ status: 'insufficient_data', range: null, zone: null, confidence: 'low' }), pro)).toEqual({ kind: 'unavailable' });
    expect(valuationCardState(null, pro)).toEqual({ kind: 'unavailable' });
  });

  it('every plain state has its sentence and its note', () => {
    const keys = [entry({ confidence: 'low' }), entry({ status: 'not_applicable' }), entry({ warnings: ['share_count_changed'] }), null].map((e) => noZoneKey(valuationCardState(e, pro))!);
    for (const key of [...keys, 'valuation.na.loss', 'valuation.low.earnings']) expect(VALUATION_CARD_KEYS).toEqual(expect.arrayContaining([key, `${key}.note`]));
    expect(noZoneKey(valuationCardState(entry(), pro))).toBeNull();
  });

  it('loss-making looks at four known quarters', () => {
    const q = (n: number, income: number | null) => ({ period_end: `2026-0${n}-01`, net_income: income }) as ValuationDetail['earnings_timeline'][number];
    expect(isLossMaking({ earnings_timeline: [q(1, 50), q(2, -5), q(3, -5), q(4, -5), q(5, 1)] })).toBe(true);
    expect(isLossMaking({ earnings_timeline: [q(1, 5), q(2, -2), q(3, 5), q(4, 5)] })).toBe(false);
    expect(isLossMaking({ earnings_timeline: [q(1, -5), q(2, -2), q(3, -5)] })).toBeNull();
    expect(isLossMaking({ earnings_timeline: [q(1, -5), q(2, null), q(3, -5), q(4, -5)] })).toBeNull();
  });

  it('gap in whole percent', () => {
    expect(gapMessage(4.2)).toEqual({ key: 'valuation.gap.above', params: { absPct: 4 } });
    expect(gapMessage(-15)).toEqual({ key: 'valuation.gap.below', params: { absPct: 15 } });
    expect(gapMessage(0.3)).toEqual({ key: 'valuation.gap.at' });
  });

  it('lists the anchors this stock really has, heaviest first', () => {
    const rows = valuationAnchorRows(NFLX.anchors);
    expect(rows).toHaveLength(NFLX.anchors.length);
    expect(rows.map((r) => r.weightPct)).toEqual([...rows.map((r) => r.weightPct)].sort((a, b) => b - a));
    const anchor = (name: string, weight: number) => ({ ...NFLX.anchors[0], name, weight });
    expect(valuationAnchorRows([anchor('peers', 0.4), anchor('pb_history', 0.6), anchor('mystery', 0.5)]).map((r) => r.id)).toEqual(['pb', 'peers']);
    expect(valuationAnchorRows(null)).toEqual([]);
  });

  it('the sample wording uses no banned term', () => {
    for (const dictionary of [CARD_ZH, CARD_DE]) {
      for (const [key, value] of Object.entries(dictionary)) if (key.startsWith('valuation.')) expect([key, findBannedValuationTerm(value)]).toEqual([key, null]);
    }
  });
});
