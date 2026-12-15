import { FALLING_PULSE, RISING_PULSE } from '../__fixtures__/market-pulse';
import {
  MARKET_PULSE_KEYS, marketDirectionModel, marketPulseModel, readMarketPulse, resolvePulseText,
  type MarketPulseModel, type PulseText, type PulseTranslate,
} from './market-pulse';

type Block = Record<string, any>;
const block = (change: (b: Block) => void = () => undefined, from: unknown = RISING_PULSE): Block => {
  const copy = JSON.parse(JSON.stringify(from));
  change(copy);
  return copy;
};
/** Shows a message as key(value, …), so a test reads the key and the numbers. */
const t: PulseTranslate = (key, values) => key.replace('marketPulse.', '') + (values ? `(${Object.values(values).join(', ')})` : '');
const say = (x: PulseText | undefined) => (x == null ? x : resolvePulseText(x, t));
const tile = (model: MarketPulseModel | null, id: string) => model!.tiles.find((x) => x.id === id)!;
const modelOf = (change?: (b: Block) => void, from?: unknown) => marketPulseModel(readMarketPulse(block(change, from)));
/** Sets the last values of a series, e.g. five days ago … today. */
const tail = (b: Block, name: string, values: number[]) => b.series[name].splice(-values.length, values.length, ...values);
const setFear = (b: Block, now: number, weekAgo: number, level: string) => {
  b.series.fear[b.series.fear.length - 1] = now;
  b.fear = { value: now, level, week_ago: weekAgo, changed_level: false };
};

describe('readMarketPulse', () => {
  it('reads both fixtures', () => {
    expect(readMarketPulse(RISING_PULSE)).toMatchObject({
      sessionDate: '2026-12-14', stockCount: 30, benchmark: 'SPY', second: { symbol: 'QQQ' },
      fear: { value: 22, level: 'calm', weekAgo: 35, changedLevel: false }, direction: { label: 'up' },
    });
    expect(readMarketPulse(FALLING_PULSE)?.fear.level).toBe('panic');
  });

  it.each([undefined, null, 0, 'x', [], {}, { schema_version: 1 }, { schema_version: 1, dates: [], series: null }])('gives null for %p', (raw) => {
    expect(readMarketPulse(raw)).toBeNull();
  });

  it.each<[string, (b: Block) => void]>([
    ['a newer schema', (b) => { b.schema_version = 2; }],
    ['a line of another length', (b) => { b.series.breadth.pop(); }],
    ['a null in a main line', (b) => { b.series.bench[3] = null; }],
    ['a share over 100', (b) => { b.series.rising[3] = 140; }],
    ['a missing line', (b) => { delete b.series.fear; }],
    ['dates out of order', (b) => { b.dates.reverse(); }],
    ['a session that is not the last date', (b) => { b.session_date = '2026-12-11'; }],
    ['an unknown level', (b) => { b.fear.level = 'extreme'; }],
    ['a score that is not the end of the line', (b) => { b.fear.value = 23; }],
    ['no benchmark name', (b) => { b.benchmark = null; }],
    ['no stocks', (b) => { b.stock_count = 0; }],
    ['under six sessions', (b) => { b.dates = b.dates.slice(-5); for (const k of Object.keys(b.series)) b.series[k] = b.series[k].slice(-5); }],
  ])('gives null for %s', (_, change) => {
    expect(readMarketPulse(block(change))).toBeNull();
  });

  it('keeps the rest when the second benchmark or the direction is unusable', () => {
    expect(readMarketPulse(block((b) => { b.series.second[2] = null; }))?.second?.values[2]).toBeNull();
    expect(readMarketPulse(block((b) => { b.series.second.pop(); }))).toMatchObject({ second: null, benchmark: 'SPY' });
    expect(readMarketPulse(block((b) => { b.series.second = null; }))?.second).toBeNull();
    expect(readMarketPulse(block((b) => { b.series.second.fill(null); }))?.second).toBeNull();
    expect(readMarketPulse(block((b) => { delete b.second; }))?.second).toBeNull();
    expect(readMarketPulse(block((b) => { b.direction = null; }))?.direction).toBeNull();
    expect(readMarketPulse(block((b) => { b.direction = { label: 'sideways' }; }))?.direction).toBeNull();
    expect(readMarketPulse(block((b) => { b.direction = { label: 'up' }; }))?.direction).toEqual({ label: 'up', parts: { trend: null, breadth: null, volatility: null } });
    expect(readMarketPulse(block((b) => { delete b.fear.week_ago; }))?.fear.weekAgo).toBe(35);
  });
});

it('reads the benchmark levels when the block has them, and never fails on them', () => {
  const levels = (v: unknown) => readMarketPulse(block((b) => { b.levels = v; }))!.levels;
  expect(levels({ high_63: 660.1, ma_50: 640.5 })).toEqual({ high63: 660.1, ma50: 640.5 });
  expect(levels({ high_63: { value: 660.1, date: '2026-12-01' }, ma_50: null })).toEqual({ high63: 660.1, ma50: null });
  for (const bad of [undefined, null, [], 'x', {}, { high_63: -1, ma_50: '640' }]) expect(levels(bad)).toBeNull();
});
describe('marketPulseModel', () => {
  it('describes the rising market', () => {
    const model = modelOf();
    expect(say(model!.head)).toBe('head(head.breadth.most, head.fear.falling)');
    expect(say(model!.subtitle)).toBe('subtitle(30)');
    expect(model!.tiles.map((x) => [x.id, say(x.value), say(x.word), say(x.delta), x.deltaTone])).toEqual([
      ['bench', '655.20', 'bench.same', 'vsWeek(percent(−0.1))', 'negative'],
      ['breadth', 'percent(71)', 'breadth.up', 'vsWeek(points(+12))', undefined],
      ['rising', 'rising.value(21, 30)', 'rising.same', 'vsAverage(percent(67))', undefined],
      ['fear', 'fear.value(level.calm, 22)', 'fear.down', 'vsWeek(score(−13))', undefined],
    ]);
  });

  it('describes the falling market', () => {
    const model = modelOf(undefined, FALLING_PULSE);
    expect(say(model!.head)).toBe('head(head.breadth.few, head.fear.rising)');
    expect(model!.tiles.map((x) => say(x.word))).toEqual(['bench.down', 'breadth.down', 'rising.down', 'fear.up']);
    expect(say(tile(model, 'fear').value)).toBe('fear.value(level.panic, 88)');
    expect(say(tile(model, 'bench').say)).toContain('bench.behind');
  });

  it('is null for no block', () => expect(marketPulseModel(null)).toBeNull());

  it('compares the rising share with its 5-day mean, not with a day', () => {
    const row = (values: number[]) => tile(modelOf((b) => tail(b, 'rising', values)), 'rising');
    expect(say(row([90, 50, 50, 50, 50, 50]).word)).toBe('rising.same');
    expect(say(row([50, 50, 50, 50, 60]).word)).toBe('rising.up'); // mean 52
    expect(say(row([50, 50, 50, 50, 59]).word)).toBe('rising.same');
    expect(row([50, 50, 50, 50, 60]).then.map((x) => say(x.label))).toEqual(['then.average20', 'then.average5', 'then.day']);
  });

  it('shows the percent itself when a count cannot be exact', () => {
    expect(say(tile(modelOf((b) => { b.stock_count = 150; }), 'rising').value)).toBe('percent(69)');
  });

  it('uses the thresholds of the design', () => {
    const word = (id: string, change: (b: Block) => void) => say(tile(modelOf(change), id).word);
    expect(word('breadth', (b) => tail(b, 'breadth', [60, 60, 60, 60, 60, 63]))).toBe('breadth.up');
    expect(word('breadth', (b) => tail(b, 'breadth', [60, 60, 60, 60, 60, 58]))).toBe('breadth.same');
    expect(word('fear', (b) => setFear(b, 40, 35, 'normal'))).toBe('fear.up');
    expect(word('fear', (b) => setFear(b, 39, 35, 'normal'))).toBe('fear.same');
    expect(word('bench', (b) => tail(b, 'bench', [100, 100, 100, 100, 100, 101.01]))).toBe('bench.up');
    expect(word('bench', (b) => tail(b, 'bench', [100, 100, 100, 100, 100, 99.2]))).toBe('bench.same');
  });

  it('takes the fear level from the engine, never from the score', () => {
    const at = (now: number, level: string) => say(tile(modelOf((b) => setFear(b, now, now, level)), 'fear').value);
    expect(at(63, 'panic')).toBe('fear.value(level.panic, 63)');
    expect(at(75, 'tense')).toBe('fear.value(level.tense, 75)');
  });

  it.each([
    [76, 88, 'panic', 'highFalling'], [58, 80, 'tense', 'falling'], [78, 76, 'panic', 'high'], [63, 64, 'panic', 'high'],
    [22, 24, 'calm', 'low'], [45, 44, 'normal', 'steady'], [45, 30, 'normal', 'rising'],
  ])('fear %d after %d (%s) is %s in the headline', (now, weekAgo, level, word) => {
    expect(say(modelOf((b) => setFear(b, now, weekAgo, level))!.head)).toContain(`head.fear.${word}`);
  });

  it('does not call exactly half a majority', () => {
    const model = modelOf((b) => tail(b, 'breadth', [50]));
    expect(say(model!.head)).toContain('breadth.half');
    expect(say(tile(model, 'breadth').say)).toContain('share.half');
  });

  it('rounds before it picks the sign', () => {
    const bench = tile(modelOf((b) => tail(b, 'bench', [655, 655, 655, 655, 655, 654.9])), 'bench');
    expect(say(bench.delta)).toBe('vsWeek(percent(±0.0))');
    expect(bench.deltaTone).toBeUndefined();
  });

  it('puts the hollow dots on the values of the row below', () => {
    for (const id of ['breadth', 'fear']) {
      const { chart, then } = tile(modelOf(), id);
      expect(chart.markers).toEqual([44 - 1 - 21, 44 - 1 - 5]);
      expect(then.map((x) => [say(x.label), x.dot])).toEqual([['then.month', 'hollow'], ['then.week', 'hollow'], ['then.now', 'solid']]);
      chart.markers!.forEach((at, i) => expect(say(then[i].value)).toContain(String(chart.values[at])));
    }
  });

  it('leaves last month out of a short line', () => {
    const short = (b: Block) => { b.dates = b.dates.slice(-10); for (const k of Object.keys(b.series)) b.series[k] = b.series[k].slice(-10); };
    const model = modelOf(short);
    expect(tile(model, 'fear').then).toHaveLength(2);
    expect(tile(model, 'fear').chart.markers).toEqual([4]);
    expect(tile(model, 'rising').then).toHaveLength(2);
    expect(tile(model, 'bench').chart.second).toBeUndefined();
  });

  it('starts both benchmarks on the same day', () => {
    const chart = (change?: (b: Block) => void) => tile(modelOf(change), 'bench').chart;
    const gap = chart((b) => { b.series.second[0] = null; b.series.second[1] = null; b.series.second[9] = null; });
    expect(gap.values[0]).toBe(0);
    expect(gap.second!.values[0]).toBe(0);
    expect(gap.second!.values).toHaveLength(42);
    expect(gap.second!.values[7]).toBeNull();
    expect(gap.firstLabel).toBe('10/15');
    expect(chart().reference!.value).toBe(0);
    // Not current, or too short to compare: one line, with the closes themselves.
    for (const c of [chart((b) => { b.series.second[43] = null; }), chart((b) => { b.series.second.fill(null, 0, 30); }), chart((b) => { b.series.second = null; })]) {
      expect(c).toMatchObject({ endLabel: '655', markers: [22, 38] });
      expect(c.second).toBeUndefined();
    }
  });

  it('uses the app formatters and names', () => {
    const model = marketPulseModel(readMarketPulse(block()), {
      formatNumber: (v, o) => v.toLocaleString('de-DE', o), formatDate: (d) => d.slice(5), symbolLabel: (x) => `<${x}>`, panic: { from: 80, until: 65 },
    });
    expect(tile(model, 'bench').value).toBe('655,20');
    expect(say(tile(model, 'bench').name)).toBe('bench.name(<SPY>)');
    expect(tile(model, 'fear').chart).toMatchObject({ firstLabel: '10-13', lastLabel: '12-14', band: { from: 80 } });
  });

  it('asks only for listed keys', () => {
    const asked = new Set<string>();
    const collect = (x: unknown): void => {
      if (x == null || typeof x !== 'object') return;
      if ('key' in x && typeof x.key === 'string' && x.key.startsWith('marketPulse.')) asked.add(x.key);
      Object.values(x).forEach(collect);
    };
    for (const from of [RISING_PULSE, FALLING_PULSE]) {
      collect(modelOf(undefined, from));
      collect(modelOf((b) => { b.series.second = null; }, from));
    }
    expect(asked.size).toBeGreaterThan(40);
    expect([...asked].filter((k) => !(MARKET_PULSE_KEYS as readonly string[]).includes(k))).toEqual([]);
    expect(new Set(MARKET_PULSE_KEYS).size).toBe(MARKET_PULSE_KEYS.length);
  });
});

it('marketDirectionModel puts each label in the middle of its third', () => {
  expect(marketDirectionModel(readMarketPulse(RISING_PULSE))).toEqual({ label: { key: 'marketPulse.direction.up' }, position: 5 / 6, direction: 'up' });
  expect(marketDirectionModel(readMarketPulse(FALLING_PULSE))?.position).toBeCloseTo(1 / 6);
  expect(marketDirectionModel(readMarketPulse(block((b) => { b.direction.label = 'neutral'; })))?.position).toBe(0.5);
  expect(marketDirectionModel(readMarketPulse(block((b) => { b.direction = null; })))).toBeNull();
  expect(marketDirectionModel(null)).toBeNull();
});
