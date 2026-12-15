/**
 * Market indicators: reads the engine's optional `market_pulse` block
 * (schema 1, us-stocks-core `docs/MARKET_PULSE.md`) and turns it into view
 * models for `ui/kit` MarketPulseCard. Pure; never throws.
 *
 * The models carry message keys and formatted numbers, never prose: the app
 * owns every sentence (`MARKET_PULSE_KEYS`). Scores, shares and the fear level
 * are the engine's. Only differences between two published points are taken
 * here, so a number cannot have two versions.
 */

export type FearLevel = 'calm' | 'normal' | 'tense' | 'panic';
export type MarketDirection = 'up' | 'neutral' | 'down';

export interface MarketPulse {
  /** Last finished session, YYYY-MM-DD. */
  sessionDate: string;
  stockCount: number;
  benchmark: string;
  dates: readonly string[];
  bench: readonly number[];
  /** Second benchmark; null when it has no usable line. A day without a close is null. */
  second: { symbol: string; values: readonly (number | null)[] } | null;
  breadth: readonly number[];
  rising: readonly number[];
  fear: { values: readonly number[]; value: number; level: FearLevel; weekAgo: number; changedLevel: boolean };
  /** The benchmark's 63-session high and 50-day average, as `known` of `keyLevels`; null in blocks that have none. */
  levels: { high63: number | null; ma50: number | null } | null;
  direction: { label: MarketDirection; parts: Record<'trend' | 'breadth' | 'volatility', MarketDirection | null> } | null;
}

const WEEK = 5;
const MONTH = 21;
/** The engine sends no block below this; it also means "a week ago" always exists. */
const MIN_SESSIONS = WEEK + 1;
/** A comparison over less than a month would be about a different period than the rest of the card. */
const MIN_PAIR_SESSIONS = MONTH + 1;
const SPARK_SESSIONS = 22;
const BAR_SESSIONS = 30;

// ------------------------------------------------------------------ reader

const record = (v: unknown): Record<string, unknown> | null => (v != null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPrice = (v: unknown): v is number => isNumber(v) && v > 0;
const isShare = (v: unknown): v is number => isNumber(v) && v >= 0 && v <= 100;
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isLevel = (v: unknown): v is FearLevel => v === 'calm' || v === 'normal' || v === 'tense' || v === 'panic';
const asDirection = (v: unknown): MarketDirection | null => (v === 'up' || v === 'neutral' || v === 'down' ? v : null);
const symbolOf = (v: unknown): string | null => {
  const symbol = record(v)?.symbol;
  return typeof symbol === 'string' && symbol !== '' ? symbol : null;
};

function line(v: unknown, length: number, ok: (x: unknown) => x is number): number[] | null {
  return Array.isArray(v) && v.length === length && v.every(ok) ? [...v] : null;
}

function readSecond(symbol: string | null, v: unknown, length: number): MarketPulse['second'] {
  if (symbol == null || !Array.isArray(v) || v.length !== length) return null;
  const values = v.map((x) => (isPrice(x) ? x : null));
  return values.some((x) => x != null) ? { symbol, values } : null;
}

function readDirection(v: unknown): MarketPulse['direction'] {
  const raw = record(v);
  const label = asDirection(raw?.label);
  if (raw == null || label == null) return null;
  const parts = record(raw.parts);
  return { label, parts: { trend: asDirection(parts?.trend), breadth: asDirection(parts?.breadth), volatility: asDirection(parts?.volatility) } };
}

/** Optional: a level is a price, or an object with the price in `value`. Anything else is left out on its own. */
function readLevels(v: unknown): MarketPulse['levels'] {
  const raw = record(v);
  const price = (...names: string[]): number | null => {
    for (const name of names) {
      const at = raw?.[name];
      const value = record(at)?.value ?? at;
      if (isPrice(value)) return value;
    }
    return null;
  };
  const levels = { high63: price('high_63', 'high63', 'high_63d'), ma50: price('ma_50', 'ma50', 'ma_50d') };
  return levels.high63 == null && levels.ma50 == null ? null : levels;
}
/**
 * The block, checked, or null (then the card is hidden): missing, another
 * schema version, or a main line that is broken or does not match `dates`.
 * The second benchmark and the direction may be missing on their own.
 */
export function readMarketPulse(raw: unknown): MarketPulse | null {
  const block = record(raw);
  if (block == null || block.schema_version !== 1) return null;
  const { dates, session_date: sessionDate, stock_count: stockCount } = block;
  if (!Array.isArray(dates) || dates.length < MIN_SESSIONS || !dates.every(isDay)) return null;
  if (dates.some((d, i) => i > 0 && d <= dates[i - 1]) || dates[dates.length - 1] !== sessionDate) return null;
  if (!isNumber(stockCount) || stockCount < 1) return null;

  const n = dates.length;
  const series = record(block.series);
  const benchmark = symbolOf(block.benchmark);
  const bench = line(series?.bench, n, isPrice);
  const breadth = line(series?.breadth, n, isShare);
  const rising = line(series?.rising, n, isShare);
  const scores = line(series?.fear, n, isShare);
  const fear = record(block.fear);
  if (benchmark == null || !bench || !breadth || !rising || !scores || !isLevel(fear?.level)) return null;
  // Tile and chart must show the same score.
  if (fear.value !== scores[n - 1]) return null;

  return {
    sessionDate: dates[n - 1], stockCount, benchmark, dates: [...dates], bench, breadth, rising,
    second: readSecond(symbolOf(block.second), series?.second, n),
    fear: {
      values: scores, value: scores[n - 1], level: fear.level,
      weekAgo: isShare(fear.week_ago) ? fear.week_ago : scores[n - 1 - WEEK],
      changedLevel: fear.changed_level === true,
    },
    levels: readLevels(block.levels),
    direction: readDirection(block.direction),
  };
}

// ---------------------------------------------------------------- messages

/** Every message the app must provide, with the values each one gets. */
export const MARKET_PULSE_KEYS = [
  'marketPulse.title', // 市場指標
  'marketPulse.subtitle', // {count}: 追蹤的 30 檔 · 小圖近 1 個月 (the session text goes before it)
  'marketPulse.showTrend', // 點數字看走勢
  'marketPulse.showFront', // 翻回
  'marketPulse.today', // {value}: 當天 −0.1%
  'marketPulse.chart', // spoken chart: {name} {from} {first} {to} {last}
  'marketPulse.percent', // {value}: 71%
  'marketPulse.points', // {value}: +12 點 (percentage points)
  'marketPulse.score', // {value}: −13 分
  // front headline
  'marketPulse.head', // {breadth} {fear}
  'marketPulse.head.breadth.most', 'marketPulse.head.breadth.half', 'marketPulse.head.breadth.few',
  'marketPulse.head.fear.rising', 'marketPulse.head.fear.falling', 'marketPulse.head.fear.highFalling',
  'marketPulse.head.fear.high', 'marketPulse.head.fear.low', 'marketPulse.head.fear.steady',
  // names: on the tile and the back's title, and short ones for the tabs
  'marketPulse.bench.name', 'marketPulse.bench.tab', // {symbol}
  'marketPulse.breadth.name', 'marketPulse.breadth.tab',
  'marketPulse.rising.name', 'marketPulse.rising.tab',
  'marketPulse.fear.name', 'marketPulse.fear.tab',
  // values
  'marketPulse.rising.value', // {up} {count}: 7 / 30 檔上漲
  'marketPulse.fear.value', // {level} {score}
  'marketPulse.level.calm', 'marketPulse.level.normal', 'marketPulse.level.tense', 'marketPulse.level.panic',
  // change
  'marketPulse.vsWeek', // {value}: 比上週 +12 點
  'marketPulse.vsAverage', // {value}: 5 天平均 67% 上漲
  'marketPulse.bench.up', 'marketPulse.bench.same', 'marketPulse.bench.down',
  'marketPulse.breadth.up', 'marketPulse.breadth.same', 'marketPulse.breadth.down',
  'marketPulse.rising.up', 'marketPulse.rising.same', 'marketPulse.rising.down',
  'marketPulse.fear.up', 'marketPulse.fear.same', 'marketPulse.fear.down',
  // the "then" row
  'marketPulse.then.month', 'marketPulse.then.week', 'marketPulse.then.now',
  'marketPulse.then.average20', 'marketPulse.then.average5', 'marketPulse.then.day',
  // what the dashed line is
  'marketPulse.ref.start', 'marketPulse.ref.half', 'marketPulse.ref.even',
  // one explanation per indicator
  'marketPulse.bench.say', // {since} {change} {symbol}
  'marketPulse.bench.sayPair', // {since} {symbol} {change} {second} {secondChange} {compare}
  'marketPulse.bench.ahead', 'marketPulse.bench.behind', 'marketPulse.bench.equal', // the second against the first: {compare}
  'marketPulse.breadth.say', // {share} {change}
  'marketPulse.breadth.share.most', 'marketPulse.breadth.share.half', 'marketPulse.breadth.share.few',
  'marketPulse.breadth.change.up', 'marketPulse.breadth.change.same', 'marketPulse.breadth.change.down',
  'marketPulse.rising.say',
  'marketPulse.fear.say',
  // market direction
  'marketPulse.direction.up', 'marketPulse.direction.neutral', 'marketPulse.direction.down',
] as const;
export type MarketPulseKey = (typeof MARKET_PULSE_KEYS)[number];

/** A ready string (a number, a date, a symbol), or a message whose values may be messages too. */
export type PulseText<K extends string = string> = string | { key: K; values?: Readonly<Record<string, PulseText<K>>> };
/** The app's translator: fills `{name}` placeholders from `values`. */
export type PulseTranslate = (key: string, values?: Readonly<Record<string, string>>) => string;

export function resolvePulseText(text: PulseText, t: PulseTranslate): string {
  if (typeof text === 'string') return text;
  return t(text.key, text.values && Object.fromEntries(Object.entries(text.values).map(([k, v]) => [k, resolvePulseText(v, t)])));
}

type Text = PulseText<MarketPulseKey>;
const msg = (key: MarketPulseKey, values?: Record<string, Text>): Text => (values ? { key, values } : { key });

// ------------------------------------------------------------- view models

/** One chart on the back; the app's own tiles can use every field too. */
export interface PulseChart {
  kind: 'line' | 'bars';
  /** Oldest first. A null is bridged by the line. */
  values: readonly (number | null)[];
  /** Beside the last point. */
  endLabel: PulseText;
  /** Line name over its end label; used with `second`. */
  name?: PulseText;
  second?: { values: readonly (number | null)[]; name: PulseText; endLabel: PulseText };
  firstLabel: PulseText;
  lastLabel: PulseText;
  /** Dashed line, explained under the chart. */
  reference?: { value: number; label: PulseText };
  /** Fixed axis; without it the axis follows the data. */
  domain?: readonly [number, number];
  /** Indexes of `values` with a hollow dot. */
  markers?: readonly number[];
  /** Tinted zone from `from` to the top of the axis, named at the left; `lowLabel` names the bottom. */
  band?: { from: number; label: PulseText; lowLabel?: PulseText };
  /** Spoken instead of the picture. */
  summary: PulseText;
}

export interface PulseThen {
  key: string;
  label: PulseText;
  value: PulseText;
  /** The same dot as on the chart. */
  dot?: 'hollow' | 'solid';
  /** The current value; outlined. */
  now?: boolean;
}

export interface PulseTile {
  id: string;
  name: PulseText;
  /** Short name in the segmented control. */
  tab: PulseText;
  value: PulseText;
  /** The change in one word, and in numbers. */
  word: PulseText;
  delta: PulseText;
  /** Paints `delta` in the rise / fall colour. Price changes only. */
  deltaTone?: 'positive' | 'negative';
  /** The session's own change, under the title on the back. */
  today?: PulseText;
  spark: readonly number[];
  chart: PulseChart;
  then: readonly PulseThen[];
  say: PulseText;
}

export interface MarketPulseModel {
  head: PulseText;
  subtitle: PulseText;
  tiles: readonly PulseTile[];
}

export interface MarketPulseOptions {
  /** The app's locale formatter for plain numbers (no sign, no unit). Default: fixed decimals. */
  formatNumber?: (value: number, options: Intl.NumberFormatOptions) => string;
  /** YYYY-MM-DD to a short date. Default 12/4. */
  formatDate?: (date: string) => string;
  /** Short display name of a benchmark, e.g. ^TWII → 加權指數. Default: the symbol. */
  symbolLabel?: (symbol: string) => string;
  /** Scores where this market's panic starts and ends. Default 70 and 60 (US). */
  panic?: { from: number; until: number };
}

type Change = 'up' | 'same' | 'down';
/** Smallest change worth a word: benchmark in %, breadth in points, rising share in points, fear in points. */
export const PULSE_CHANGE_THRESHOLDS = { bench: 1, breadth: 3, rising: 8, fear: 5 } as const;
const changeOf = (diff: number, kind: keyof typeof PULSE_CHANGE_THRESHOLDS): Change => {
  const eps = PULSE_CHANGE_THRESHOLDS[kind];
  return diff >= eps ? 'up' : diff <= -eps ? 'down' : 'same';
};

const back = <T>(s: readonly T[], sessions: number): T => s[s.length - 1 - sessions];
const change = (now: number, then: number) => (now / then - 1) * 100;
const mean = (s: readonly number[]) => s.reduce((a, b) => a + b, 0) / s.length;
const shareOf = (v: number) => (v > 50 ? 'most' : v < 50 ? 'few' : 'half');

function formatters({ formatNumber = (v, o) => v.toFixed(o.maximumFractionDigits), formatDate, symbolLabel }: MarketPulseOptions) {
  const num = (v: number, digits = 0) => formatNumber(v, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  // Round before choosing the sign, so −0.04 is ±0.0 and not −0.0.
  const rounded = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
  const signed = (v: number, digits = 0) => {
    const r = rounded(v, digits);
    return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${num(Math.abs(r), digits)}`;
  };
  return {
    num, rounded, signed,
    price: (v: number) => num(v, v >= 100 ? 0 : 2),
    percent: (v: number): Text => msg('marketPulse.percent', { value: num(v) }),
    signedPercent: (v: number): Text => msg('marketPulse.percent', { value: signed(v, 1) }),
    date: formatDate ?? ((d: string) => { const [, m, day] = d.split('-'); return `${Number(m)}/${Number(day)}`; }),
    symbol: symbolLabel ?? ((s: string) => s),
  };
}
type Formatters = ReturnType<typeof formatters>;

const vsWeek = (value: Text): Text => msg('marketPulse.vsWeek', { value });

function spoken(name: Text, from: string, first: Text, to: string, last: Text): Text {
  return msg('marketPulse.chart', { name, from, first, to, last });
}

/** 上月 / 上週 / 現在, with the dots the chart draws at the same points. */
function thenRow(s: readonly number[], value: (v: number) => Text, dots: boolean): PulseThen[] {
  const row: PulseThen[] = [
    { key: 'week', label: msg('marketPulse.then.week'), value: value(back(s, WEEK)), ...(dots && { dot: 'hollow' as const }) },
    { key: 'now', label: msg('marketPulse.then.now'), value: value(back(s, 0)), now: true, ...(dots && { dot: 'solid' as const }) },
  ];
  if (s.length > MONTH) row.unshift({ key: 'month', label: msg('marketPulse.then.month'), value: value(back(s, MONTH)), ...(dots && { dot: 'hollow' as const }) });
  return row;
}
const markersOf = (s: readonly number[]) => [MONTH, WEEK].filter((k) => s.length > k).map((k) => s.length - 1 - k);

/** Both benchmarks as % since the first day both have a close; null when that is too short or the second is not current. */
function comparison(pulse: MarketPulse): { start: number; first: number[]; second: (number | null)[] } | null {
  const values = pulse.second?.values ?? [];
  const start = values.findIndex((v) => v != null);
  if (start < 0 || values.length - start < MIN_PAIR_SESSIONS || back(values, 0) == null) return null;
  const base = values[start]!;
  return {
    start,
    first: pulse.bench.slice(start).map((v) => change(v, pulse.bench[start])),
    second: values.slice(start).map((v) => (v == null ? null : change(v, base))),
  };
}

function benchTile(pulse: MarketPulse, f: Formatters): PulseTile {
  const { bench, dates } = pulse;
  const now = back(bench, 0);
  const week = change(now, back(bench, WEEK));
  const shown = f.rounded(week, 1);
  const symbol = f.symbol(pulse.benchmark);
  const name = msg('marketPulse.bench.name', { symbol });
  const lastLabel = f.date(pulse.sessionDate);
  const pair = comparison(pulse);
  let chart: PulseChart;
  let say: Text;
  if (pair) {
    const second = f.symbol(pulse.second!.symbol);
    const [a, b] = [back(pair.first, 0), back(pair.second, 0)!];
    const gap = f.rounded(b, 1) - f.rounded(a, 1);
    const since = f.date(dates[pair.start]);
    say = msg('marketPulse.bench.sayPair', {
      since, symbol, change: f.signedPercent(a), second, secondChange: f.signedPercent(b),
      compare: msg(gap > 0 ? 'marketPulse.bench.ahead' : gap < 0 ? 'marketPulse.bench.behind' : 'marketPulse.bench.equal'),
    });
    chart = {
      kind: 'line', values: pair.first, name: symbol, endLabel: f.signedPercent(a),
      second: { values: pair.second, name: second, endLabel: f.signedPercent(b) },
      reference: { value: 0, label: msg('marketPulse.ref.start') }, firstLabel: since, lastLabel,
      // The explanation already says both changes and the period.
      summary: say,
    };
  } else {
    const since = f.date(dates[0]);
    say = msg('marketPulse.bench.say', { since, symbol, change: f.signedPercent(change(now, bench[0])) });
    chart = {
      kind: 'line', values: bench, endLabel: f.price(now), firstLabel: since, lastLabel, markers: markersOf(bench),
      summary: spoken(name, since, f.price(bench[0]), lastLabel, f.price(now)),
    };
  }
  return {
    id: 'bench', name, tab: msg('marketPulse.bench.tab', { symbol }), value: f.num(now, 2),
    word: msg(`marketPulse.bench.${changeOf(week, 'bench')}`), delta: vsWeek(f.signedPercent(week)),
    ...(shown !== 0 && { deltaTone: shown > 0 ? 'positive' as const : 'negative' as const }),
    today: msg('marketPulse.today', { value: f.signedPercent(change(now, back(bench, 1))) }),
    spark: bench.slice(-SPARK_SESSIONS), chart, then: thenRow(bench, f.price, !pair), say,
  };
}

function breadthTile({ breadth, dates, sessionDate }: MarketPulse, f: Formatters): PulseTile {
  const now = back(breadth, 0);
  const week = now - back(breadth, WEEK);
  const word = changeOf(week, 'breadth');
  const name = msg('marketPulse.breadth.name');
  const [firstLabel, lastLabel] = [f.date(dates[0]), f.date(sessionDate)];
  return {
    id: 'breadth', name, tab: msg('marketPulse.breadth.tab'), value: f.percent(now),
    word: msg(`marketPulse.breadth.${word}`), delta: vsWeek(msg('marketPulse.points', { value: f.signed(week) })),
    spark: breadth.slice(-SPARK_SESSIONS),
    chart: {
      kind: 'line', values: breadth, endLabel: f.percent(now), domain: [0, 100], markers: markersOf(breadth), firstLabel, lastLabel,
      reference: { value: 50, label: msg('marketPulse.ref.half') },
      summary: spoken(name, firstLabel, f.percent(breadth[0]), lastLabel, f.percent(now)),
    },
    then: thenRow(breadth, f.percent, true),
    say: msg('marketPulse.breadth.say', { share: msg(`marketPulse.breadth.share.${shareOf(now)}`), change: msg(`marketPulse.breadth.change.${word}`) }),
  };
}

/** Jumps a lot from day to day, so it is compared with its 5-day mean, never with one other day. */
function risingTile({ rising, dates, sessionDate, stockCount }: MarketPulse, f: Formatters): PulseTile {
  const now = back(rising, 0);
  const average = Math.round(mean(rising.slice(-5)));
  const name = msg('marketPulse.rising.name');
  const shown = rising.slice(-BAR_SESSIONS);
  const [firstLabel, lastLabel] = [f.date(back(dates, shown.length - 1)), f.date(sessionDate)];
  const then: PulseThen[] = [
    { key: 'average5', label: msg('marketPulse.then.average5'), value: f.percent(average) },
    { key: 'day', label: msg('marketPulse.then.day'), value: f.percent(now), now: true },
  ];
  if (rising.length >= 20) then.unshift({ key: 'average20', label: msg('marketPulse.then.average20'), value: f.percent(Math.round(mean(rising.slice(-20)))) });
  return {
    id: 'rising', name, tab: msg('marketPulse.rising.tab'),
    // A whole percent gives the exact count back only up to 100 stocks. The rest did not all fall: some were unchanged.
    value: stockCount <= 100
      ? msg('marketPulse.rising.value', { up: f.num(Math.round((now * stockCount) / 100)), count: f.num(stockCount) })
      : f.percent(now),
    word: msg(`marketPulse.rising.${changeOf(now - average, 'rising')}`), delta: msg('marketPulse.vsAverage', { value: f.percent(average) }),
    spark: rising.slice(-SPARK_SESSIONS),
    chart: {
      kind: 'bars', values: shown, endLabel: f.percent(now), domain: [0, 100], firstLabel, lastLabel,
      reference: { value: 50, label: msg('marketPulse.ref.even') },
      summary: spoken(name, firstLabel, f.percent(shown[0]), lastLabel, f.percent(now)),
    },
    then, say: msg('marketPulse.rising.say'),
  };
}

function fearTile({ fear, dates, sessionDate }: MarketPulse, f: Formatters, panicFrom: number): PulseTile {
  const week = fear.value - fear.weekAgo;
  const name = msg('marketPulse.fear.name');
  const [firstLabel, lastLabel] = [f.date(dates[0]), f.date(sessionDate)];
  const score = (v: number) => f.num(v);
  return {
    id: 'fear', name, tab: msg('marketPulse.fear.tab'),
    value: msg('marketPulse.fear.value', { level: msg(`marketPulse.level.${fear.level}`), score: score(fear.value) }),
    word: msg(`marketPulse.fear.${changeOf(week, 'fear')}`), delta: vsWeek(msg('marketPulse.score', { value: f.signed(week) })),
    spark: fear.values.slice(-SPARK_SESSIONS),
    chart: {
      kind: 'line', values: fear.values, endLabel: score(fear.value), domain: [0, 100], markers: markersOf(fear.values), firstLabel, lastLabel,
      band: { from: panicFrom, label: msg('marketPulse.level.panic'), lowLabel: msg('marketPulse.level.calm') },
      summary: spoken(name, firstLabel, score(fear.values[0]), lastLabel, score(fear.value)),
    },
    then: thenRow(fear.values, score, true), say: msg('marketPulse.fear.say'),
  };
}

function headline({ breadth, fear }: MarketPulse, panic: { from: number; until: number }): Text {
  const move = changeOf(fear.value - fear.weekAgo, 'fear');
  const mood = move === 'up' ? 'rising'
    : move === 'down' ? (fear.level === 'panic' || fear.value >= panic.until ? 'highFalling' : 'falling')
      : fear.level === 'panic' || fear.value >= panic.from ? 'high' : fear.level === 'calm' ? 'low' : 'steady';
  return msg('marketPulse.head', { breadth: msg(`marketPulse.head.breadth.${shareOf(back(breadth, 0))}`), fear: msg(`marketPulse.head.fear.${mood}`) });
}

/** Headline and the four standard tiles; null in, null out. Apps may drop, reorder or add tiles. */
export function marketPulseModel(pulse: MarketPulse | null, options: MarketPulseOptions = {}): MarketPulseModel | null {
  if (pulse == null) return null;
  const f = formatters(options);
  const panic = options.panic ?? { from: 70, until: 60 };
  return {
    head: headline(pulse, panic),
    subtitle: msg('marketPulse.subtitle', { count: f.num(pulse.stockCount) }),
    tiles: [benchTile(pulse, f), breadthTile(pulse, f), risingTile(pulse, f), fearTile(pulse, f, panic.from)],
  };
}

/**
 * Word and ZoneMeter place (`kind="direction"`) of the market direction. The
 * engine gives a label, not a score, so each label has one place: the middle
 * of its third. Null when the engine could not judge.
 */
export function marketDirectionModel(pulse: MarketPulse | null): { label: PulseText<MarketPulseKey>; position: number; direction: MarketDirection } | null {
  const direction = pulse?.direction?.label;
  if (direction == null) return null;
  return { label: msg(`marketPulse.direction.${direction}`), position: { down: 1 / 6, neutral: 1 / 2, up: 5 / 6 }[direction], direction };
}
