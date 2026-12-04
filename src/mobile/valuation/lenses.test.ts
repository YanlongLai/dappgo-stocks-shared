import { layoutOptionsLadder, layoutPriceLevels, parseStockLenses, type PriceBar, type VolumeBar } from './lenses';

const document = {
  symbol: 'AAA',
  lenses: {
    trend: { state: 'up', close: 120, ma_20: 115, ma_60: 110, ma_200: 100, vs_ma_20_pct: 4.3, vs_ma_60_pct: 9.1, vs_ma_200_pct: 20, ma_200_rising: true, rsi_14: 61.2, vs_market_30d_pct: 3.1, vs_sector_30d_pct: -1.2 },
    options: {
      state: 'call_heavy', price: 100, expiries: ['2026-02-20', 7], put_call_ratio_oi: 0.5, put_call_ratio_volume: 0.8, call_oi: 2000, put_oi: 1000,
      call_wall: { strike: 110, open_interest: 900, distance_pct: 10 }, put_wall: { strike: 95, open_interest: 700, distance_pct: -5 }, max_pain: 105,
      strikes: [
        { strike: 110, call_oi: 900, put_oi: 10, call_volume: 5, put_volume: 1 },
        { strike: 90, call_oi: 0, put_oi: 300 },
        { strike: 95, call_oi: 50, put_oi: 700 },
        { strike: 105, call_oi: 200, put_oi: 100 },
        { strike: 'bad' },
        { strike: 130, call_oi: 0, put_oi: 0 },
      ],
    },
    volume: {
      state: 'distribution', today_ratio: 1.67, today_heavy: 'down', up_down_ratio_20d: 0.5, up_volume_20d: 100, down_volume_20d: 200,
      heavy_days_20d: { up: 1, down: 5 }, bars: [{ date: '2026-01-02', volume: 10, up: true, ratio: 1.6 }, { date: null, volume: 1 }],
    },
    price_bars: [{ date: '2026-01-02', open: 9, high: 8, low: 12, close: 10 }, { date: '2026-01-05', close: 0 }],
  },
  valuation_changes: {
    zone_changes: [{ date: '2026-01-05', from: 'within', to: 'below' }, { date: '2026-01-12', from: 'nowhere', to: 'below' }],
    after_filings: [{ filed: '2025-10-30', period_end: '2025-09-30', base_before: 100, base_after: 110, change_pct: 10, revenue_yoy_pct: 12 }, { filed: '2026-01-30' }],
    base_change_pct: { '4w': -3.5, '52w': 9.1 },
  },
  tracking: { changes: { days_tracked: 6, put_call_ratio_oi_rank: { percentile: 85, days: 40, state: 'high', median: 0.6 }, volume_ratio_rank: { percentile: 'x' }, '5d': { since: '2026-01-02', put_call_ratio_oi: -0.2, call_oi_pct: 81.8, put_oi_pct: 0, call_wall_from: 105, put_wall_from: null } } },
};

describe('parseStockLenses', () => {
  test('reads every lens and drops rows it cannot use', () => {
    const lenses = parseStockLenses(document)!;
    expect(lenses.trend).toMatchObject({ state: 'up', ma60: 110, vsMa60Pct: 9.1, ma200Rising: true, vsSector30dPct: -1.2 });
    expect(lenses.options.expiries).toEqual(['2026-02-20']);
    expect(lenses.options.strikes.map((row) => row.strike)).toEqual([90, 95, 105, 110, 130]);
    expect(lenses.options.callWall).toEqual({ strike: 110, openInterest: 900, distancePct: 10 });
    expect(lenses.volume).toMatchObject({ state: 'distribution', todayHeavy: 'down', heavyUpDays: 1, heavyDownDays: 5 });
    expect(lenses.volume.bars).toHaveLength(1);
    // High and low always contain the open and the close.
    expect(lenses.priceBars).toEqual([{ date: '2026-01-02', open: 9, high: 10, low: 9, close: 10 }]);
    expect(lenses.zoneChanges).toEqual([{ date: '2026-01-05', from: 'within', to: 'below' }]);
    expect(lenses.filingChanges).toEqual([{ filed: '2025-10-30', periodEnd: '2025-09-30', baseBefore: 100, baseAfter: 110, changePct: 10, revenueYoyPct: 12 }]);
    expect(lenses.baseChangePct).toEqual({ w4: -3.5, w13: null, w52: 9.1 });
    expect(lenses.daysTracked).toBe(6);
    expect(lenses.change5d).toMatchObject({ since: '2026-01-02', callOiPct: 81.8, callWallFrom: 105, putWallFrom: null });
    expect(lenses.change20d).toBeNull();
    expect(lenses.putCallRank).toEqual({ percentile: 85, days: 40, state: 'high' });
    expect(lenses.volumeRank).toBeNull();
  });

  test('a preview or an older file has no lenses; unknown states fall back', () => {
    expect(parseStockLenses({ symbol: 'AAA', access: 'preview' })).toBeNull();
    expect(parseStockLenses(null)).toBeNull();
    const empty = parseStockLenses({ lenses: { trend: { state: 'sideways' } } })!;
    expect([empty.trend.state, empty.options.state, empty.volume.state]).toEqual(['unknown', 'unknown', 'unknown']);
    expect(empty.options.strikes).toEqual([]);
    expect(empty.daysTracked).toBe(0);
  });
});

const bars: PriceBar[] = Array.from({ length: 30 }, (_, index) => ({
  date: `2026-01-${String(index + 1).padStart(2, '0')}`, open: 100 + index, close: 101 + index, high: 102 + index, low: 99 + index,
}));
const volumes: VolumeBar[] = bars.map((bar, index) => ({ date: bar.date, volume: index === 29 ? 400 : 100, up: index % 2 === 0, ratio: index === 29 ? 4 : 1 }));

describe('layoutPriceLevels', () => {
  const size = { width: 360, height: 300 };

  test('draws a near level, lists a far one, and keeps candles inside the plot', () => {
    const layout = layoutPriceLevels(bars, volumes, { levels: { callWall: 135, putWall: 20, maxPain: null }, range: { low: 90, high: 105 } }, size)!;
    const byKey = Object.fromEntries(layout.levels.map((level) => [level.key, level.y]));
    expect(layout.levels.map((level) => level.key)).toEqual(['callWall', 'putWall']);
    expect(byKey.callWall).not.toBeNull();
    expect(byKey.putWall).toBeNull();
    expect(byKey.callWall!).toBeLessThan(Math.min(...layout.candles.map((candle) => candle.yHigh)));
    for (const candle of layout.candles) {
      expect(candle.yHigh).toBeGreaterThanOrEqual(layout.plot.top);
      expect(candle.yLow).toBeLessThanOrEqual(layout.plot.bottom);
      expect(candle.up).toBe(true);
    }
    expect(layout.band!.yBottom).toBeLessThanOrEqual(layout.plot.bottom);
    expect(layout.band!.yTop).toBeLessThan(layout.band!.yBottom);
    expect(layout.averagePath.startsWith('M')).toBe(true);
    expect(layout.averagePath.split('L')).toHaveLength(11); // 30 bars, 20-day window
    expect(layout.volumes[29].heavy).toBe(true);
    expect(layout.volumes[29].height).toBeGreaterThan(layout.volumes[0].height * 3);
    expect(layout.volumes.every((bar) => bar.y + bar.height <= layout.volumeBottom + 0.01 && bar.y >= layout.volumeTop - 0.01)).toBe(true);
    expect(layout.xTicks.map((tick) => tick.date)).toEqual(['2026-01-01', '2026-01-15', '2026-01-30']);
  });

  test('a range outside the plot is not drawn, and too little input gives no layout', () => {
    expect(layoutPriceLevels(bars, volumes, { levels: {}, range: { low: 10, high: 20 } }, size)!.band).toBeNull();
    expect(layoutPriceLevels(bars.slice(0, 1), volumes, { levels: {} }, size)).toBeNull();
    expect(layoutPriceLevels(bars, volumes, { levels: {} }, { width: 0, height: 300 })).toBeNull();
  });
});

describe('layoutOptionsLadder', () => {
  test('orders strikes from high to low, marks the walls and places the price between strikes', () => {
    const ladder = layoutOptionsLadder(parseStockLenses(document)!.options)!;
    expect(ladder.rows.map((row) => row.strike)).toEqual([110, 105, 95, 90]);
    expect(ladder.priceAfter).toBe(2);
    expect(ladder.rows[0]).toMatchObject({ callWall: true, putWall: false, callShare: 1 });
    expect(ladder.rows[2]).toMatchObject({ putWall: true, putShare: 700 / 900 });
  });

  test('keeps the walls even when they are far from the price, and needs three strikes', () => {
    const lens = parseStockLenses(document)!.options;
    const wide = {
      ...lens,
      callWall: { strike: 200, openInterest: 50, distancePct: 100 },
      strikes: [...lens.strikes, { strike: 200, callOi: 50, putOi: 0, callVolume: 0, putVolume: 0 }],
    };
    expect(layoutOptionsLadder(wide, 2)!.rows.map((row) => row.strike)).toEqual([200, 105, 95]);
    expect(layoutOptionsLadder({ ...lens, strikes: lens.strikes.slice(0, 2) })).toBeNull();
    expect(layoutOptionsLadder({ ...lens, price: null })).toBeNull();
  });
});

describe('options volatility', () => {
  test('reads the at-the-money volatility, the expected move and its own-history rank', () => {
    const lenses = parseStockLenses({
      lenses: { options: { state: 'balanced', volatility: { atm_iv: 41.5, expiry: '2026-11-25', days: 4, expected_move_pct: 4.3, expected_low: 327.69, expected_high: 357.43 } } },
      tracking: { changes: { atm_iv_rank: { percentile: 90, days: 25, state: 'high' } } },
    })!;
    expect(lenses.options.volatility).toEqual({ atmIv: 41.5, expiry: '2026-11-25', days: 4, movePct: 4.3, low: 327.69, high: 357.43 });
    expect(lenses.ivRank).toEqual({ percentile: 90, days: 25, state: 'high' });
  });

  test('an engine without volatility leaves it out', () => {
    const lenses = parseStockLenses({ lenses: { options: { state: 'balanced', volatility: { atm_iv: 'x' } } } })!;
    expect(lenses.options.volatility).toBeNull();
    expect(lenses.ivRank).toBeNull();
  });
});

describe('TW chips', () => {
  test('reads five-day institutional flow, streaks and margin', () => {
    const lenses = parseStockLenses({
      lenses: { chips: { state: 'buying', foreign_5d: 1200, trust_5d: 300, dealer_5d: -50, net_5d: 1450, streaks: { foreign: { days: 4, side: 'buy' }, trust: { days: 'x', side: 'buy' }, dealer: { days: 2, side: 'hold' } }, margin_balance: 8000, short_balance: 400, margin_5d_change_pct: -2.5, short_to_margin_pct: 5 } },
    })!;
    expect(lenses.chips).toEqual({
      state: 'buying', foreign5d: 1200, trust5d: 300, dealer5d: -50, net5d: 1450,
      streaks: { foreign: { days: 4, side: 'buy' } },
      marginBalance: 8000, shortBalance: 400, margin5dChangePct: -2.5, shortToMarginPct: 5,
    });
  });

  test('a US or options payload without chips reads as unknown', () => {
    const lenses = parseStockLenses({ lenses: { trend: { state: 'up' } } })!;
    expect(lenses.chips.state).toBe('unknown');
    expect(lenses.chips.streaks).toEqual({});
  });
});
