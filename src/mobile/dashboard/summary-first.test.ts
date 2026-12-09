import {
  DASHBOARD_BLOCKS,
  buildMyStocks,
  buildVerdict,
  joinVerdict,
  median,
  neutralSignals,
  normalizeBlockOrder,
  putCallLean,
  resolveDashboardLayout,
} from './summary-first';

describe('resolveDashboardLayout', () => {
  it('is v3 only when asked', () => {
    expect(resolveDashboardLayout('v3')).toBe('v3');
    expect(resolveDashboardLayout(' V3 ')).toBe('v3');
    for (const flag of [undefined, null, '', '1', 'true', 'v2', 'v4']) expect(resolveDashboardLayout(flag)).toBe('v2');
  });
});

describe('normalizeBlockOrder', () => {
  it('keeps a valid order', () => {
    const order = ['verdict', 'valuation', 'myStocks', 'market'];
    expect(normalizeBlockOrder(order)).toEqual(order);
  });

  it('drops unknown names and repeats and never loses a block', () => {
    const out = normalizeBlockOrder(['valuation', 'valuation', 'adPrimary', 'nope']);
    expect(out).toEqual(['valuation', 'verdict', 'myStocks', 'market']);
  });

  it('falls back to the default order', () => {
    expect(normalizeBlockOrder(null)).toEqual([...DASHBOARD_BLOCKS]);
    expect(normalizeBlockOrder([])).toEqual(['verdict', 'myStocks', 'valuation', 'market']);
  });
});

describe('buildVerdict', () => {
  const ad = { up: 26, down: 18, total: 44 };

  it('gives the reason and says "even so" when today disagrees with risk-off', () => {
    const v = buildVerdict({ regime: 'risk_off', volRegime: 'high', breadthPct: 34.4, advanceDecline: ad });
    expect(v.reason).toEqual({ key: 'dashboard.verdict.reason.high', params: { pct: '34' } });
    expect(v.today).toEqual({ key: 'dashboard.verdict.todayContrast', params: { up: '26', down: '18' } });
    expect(v.contrast).toBe(true);
  });

  it('uses the plain sentence when today agrees with the regime', () => {
    const v = buildVerdict({ regime: 'risk_off', volRegime: 'choppy', breadthPct: 20, advanceDecline: { up: 10, down: 30, total: 44 } });
    expect(v.reason?.key).toBe('dashboard.verdict.reason.choppy');
    expect(v.today?.key).toBe('dashboard.verdict.today');
    expect(v.contrast).toBe(false);
  });

  it('contrasts risk-on with a down day, and never for mixed or neutral', () => {
    const down = { up: 5, down: 30, total: 40 };
    expect(buildVerdict({ regime: 'risk_on', volRegime: 'calm', breadthPct: 70, advanceDecline: down }).contrast).toBe(true);
    expect(buildVerdict({ regime: 'mixed', volRegime: 'calm', breadthPct: 70, advanceDecline: down }).contrast).toBe(false);
    expect(buildVerdict({ regime: 'neutral', volRegime: 'calm', breadthPct: 70, advanceDecline: ad }).contrast).toBe(false);
  });

  it('degrades when inputs are missing', () => {
    expect(buildVerdict({ regime: 'risk_off', volRegime: 'high', breadthPct: null, advanceDecline: ad }).reason)
      .toEqual({ key: 'dashboard.verdict.reason.highOnly', params: {} });
    expect(buildVerdict({ regime: 'risk_off', volRegime: null, breadthPct: 34, advanceDecline: ad }).reason)
      .toEqual({ key: 'dashboard.verdict.reason.breadth', params: { pct: '34' } });
    // No reason to contrast against: the plain sentence stands alone.
    const bare = buildVerdict({ regime: 'risk_off', volRegime: null, breadthPct: null, advanceDecline: ad });
    expect(bare.reason).toBeNull();
    expect(bare.today?.key).toBe('dashboard.verdict.today');
    expect(bare.contrast).toBe(false);
    const empty = buildVerdict({ regime: null, volRegime: null, breadthPct: Number.NaN, advanceDecline: { up: 0, down: 0, total: 0 } });
    expect(empty).toEqual({ reason: null, today: null, contrast: false });
  });
});

describe('joinVerdict', () => {
  it('joins by language', () => {
    expect(joinVerdict(['波動偏高。', '今天上漲。'], 'zh-Hant')).toBe('波動偏高。今天上漲。');
    expect(joinVerdict(['変動が大きい。', null, '上昇。'], 'ja')).toBe('変動が大きい。上昇。');
    expect(joinVerdict(['Volatility is high.', ' 26 rose. '], 'en')).toBe('Volatility is high. 26 rose.');
    expect(joinVerdict([null, undefined, ''], 'en')).toBe('');
  });
});

describe('buildMyStocks', () => {
  const quotes = {
    MSFT: { price: 476.85, changePct: 3.46, name: 'Microsoft' },
    TSLA: { price: 361.22, changePct: -1.88, name: 'Tesla' },
    AAPL: { price: 190, changePct: 0.2, name: 'Apple' },
    ABNB: { price: 120, changePct: 3.3, name: 'Airbnb' },
  };

  it('puts changed stocks first, favorites before viewed, then the biggest moves', () => {
    const out = buildMyStocks({
      favorites: ['aapl', 'TSLA', 'MSFT'],
      quotes,
      alerts: [
        { symbol: 'ABNB', line: 'Back in range', reason: 'viewed' },
        { symbol: 'MSFT', line: 'Signal changed', reason: 'favorite' },
      ],
    });
    expect(out.total).toBe(3);
    expect(out.rows.map((r) => [r.symbol, r.source, r.line])).toEqual([
      ['MSFT', 'favorite', 'Signal changed'],
      ['ABNB', 'viewed', 'Back in range'],
      ['TSLA', 'favorite', null],
    ]);
  });

  it('skips stocks without a quote and repeats, and honours the limit', () => {
    const out = buildMyStocks({
      favorites: ['ZZZZ', 'TSLA', 'TSLA', 'AAPL'],
      quotes,
      alerts: [{ symbol: 'ZZZZ', line: 'x', reason: 'favorite' }, { symbol: 'TSLA', line: 'a', reason: 'favorite' }, { symbol: 'tsla', line: 'b', reason: 'favorite' }],
      limit: 5,
    });
    expect(out.total).toBe(3);
    expect(out.rows.map((r) => r.symbol)).toEqual(['TSLA', 'AAPL']);
    expect(out.rows[0].line).toBe('a');
  });

  it('is empty without favorites or alerts', () => {
    expect(buildMyStocks({ favorites: [], quotes, alerts: [] })).toEqual({ rows: [], total: 0 });
  });
});

describe('market tile helpers', () => {
  it('reads the put/call ratio in plain words', () => {
    expect(putCallLean(0.64)).toBe('calls');
    expect(putCallLean(0.7)).toBe('even');
    expect(putCallLean(1)).toBe('even');
    expect(putCallLean(1.2)).toBe('puts');
    expect(putCallLean(null)).toBeNull();
    expect(putCallLean(Number.NaN)).toBeNull();
    expect(putCallLean(-1)).toBeNull();
  });

  it('counts neutral signals', () => {
    expect(neutralSignals({ bullish: 6, bearish: 0, total: 43 })).toBe(37);
    expect(neutralSignals({ bullish: 6, bearish: 5, total: 3 })).toBe(0);
  });

  it('takes the median of the finite values', () => {
    expect(median([0.9, null, 0.5, Number.NaN, 0.7])).toBe(0.7);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([undefined, 'x'])).toBeNull();
  });
});
