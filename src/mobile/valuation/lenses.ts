import { isValuationZone, type ValuationZone } from './valuation-v2';

/**
 * Trend, options and volume lenses of one stock, as published in the
 * subscriber file next to its valuation. Each lens describes the present
 * state; none of them is a forecast.
 */
export type TrendState = 'up' | 'mixed' | 'down' | 'unknown';
export type OptionsState = 'call_heavy' | 'balanced' | 'put_heavy' | 'unknown';
export type VolumeState = 'accumulation' | 'balanced' | 'distribution' | 'unknown';
/** TW institutional flow over five trading days: foreign and investment trust together. */
export type ChipState = 'buying' | 'mixed' | 'selling' | 'unknown';
export interface ChipStreak { days: number; side: 'buy' | 'sell' }
export interface ChipLens {
  state: ChipState;
  foreign5d: number | null;
  trust5d: number | null;
  dealer5d: number | null;
  net5d: number | null;
  streaks: Partial<Record<'foreign' | 'trust' | 'dealer', ChipStreak>>;
  marginBalance: number | null;
  shortBalance: number | null;
  margin5dChangePct: number | null;
  shortToMarginPct: number | null;
}

export interface TrendLens {
  state: TrendState;
  close: number | null;
  ma20: number | null;
  ma60: number | null;
  ma200: number | null;
  vsMa20Pct: number | null;
  vsMa60Pct: number | null;
  vsMa200Pct: number | null;
  ma200Rising: boolean | null;
  rsi14: number | null;
  vsMarket30dPct: number | null;
  vsSector30dPct: number | null;
}
export interface OptionsWall { strike: number; openInterest: number; distancePct: number | null }
export interface StrikeRow { strike: number; callOi: number; putOi: number; callVolume: number; putVolume: number }
export interface OptionsLens {
  state: OptionsState;
  price: number | null;
  expiries: string[];
  putCallRatioOi: number | null;
  putCallRatioVolume: number | null;
  callOi: number | null;
  putOi: number | null;
  callWall: OptionsWall | null;
  putWall: OptionsWall | null;
  maxPain: number | null;
  strikes: StrikeRow[];
  /** At-the-money implied volatility (%) and the move it implies to `expiry`. */
  volatility: { atmIv: number; expiry: string; days: number; movePct: number; low: number | null; high: number | null } | null;
}
export interface VolumeBar { date: string; volume: number; up: boolean; ratio: number | null }
export interface VolumeLens {
  state: VolumeState;
  todayRatio: number | null;
  todayHeavy: 'up' | 'down' | null;
  upDownRatio20d: number | null;
  upVolume20d: number | null;
  downVolume20d: number | null;
  heavyUpDays: number;
  heavyDownDays: number;
  bars: VolumeBar[];
}
export interface PriceBar { date: string; open: number; high: number; low: number; close: number }
export interface FilingChange {
  filed: string;
  periodEnd: string | null;
  baseBefore: number;
  baseAfter: number;
  changePct: number | null;
  revenueYoyPct: number | null;
}
export interface ZoneChange { date: string; from: ValuationZone; to: ValuationZone }
export interface TrackingChange {
  since: string;
  putCallRatioOi: number | null;
  callOiPct: number | null;
  putOiPct: number | null;
  callWallFrom: number | null;
  putWallFrom: number | null;
}
/** Today's reading ranked against the stock's own tracked days. */
export interface OwnRank { percentile: number; days: number; state: 'high' | 'usual' | 'low' }
export interface StockLenses {
  trend: TrendLens;
  options: OptionsLens;
  chips: ChipLens;
  volume: VolumeLens;
  priceBars: PriceBar[];
  zoneChanges: ZoneChange[];
  filingChanges: FilingChange[];
  baseChangePct: { w4: number | null; w13: number | null; w52: number | null };
  daysTracked: number;
  change5d: TrackingChange | null;
  change20d: TrackingChange | null;
  /** Present once the engine has tracked enough days for this stock. */
  putCallRank: OwnRank | null;
  ivRank: OwnRank | null;
  volumeRank: OwnRank | null;
}

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  (allowed as readonly unknown[]).includes(value) ? (value as T) : fallback;
const rows = <T>(value: unknown, parse: (item: Raw) => T | null): T[] =>
  list(value).flatMap((item) => {
    const raw = record(item);
    const parsed = raw ? parse(raw) : null;
    return parsed ? [parsed] : [];
  });

function wall(value: unknown): OptionsWall | null {
  const raw = record(value);
  const strike = raw ? num(raw.strike) : null;
  return raw && strike !== null ? { strike, openInterest: num(raw.open_interest) ?? 0, distancePct: num(raw.distance_pct) } : null;
}

function change(value: unknown): TrackingChange | null {
  const raw = record(value);
  const since = raw ? text(raw.since) : null;
  if (!raw || !since) return null;
  return {
    since,
    putCallRatioOi: num(raw.put_call_ratio_oi),
    callOiPct: num(raw.call_oi_pct),
    putOiPct: num(raw.put_oi_pct),
    callWallFrom: num(raw.call_wall_from),
    putWallFrom: num(raw.put_wall_from),
  };
}

function rank(value: unknown): OwnRank | null {
  const raw = record(value);
  const percentile = raw ? num(raw.percentile) : null;
  const days = raw ? num(raw.days) : null;
  if (!raw || percentile === null || days === null) return null;
  return { percentile, days, state: oneOf(raw.state, ['high', 'low'] as const, 'usual') };
}

/** Null when the file carries no lenses: a preview, or a file from an engine that predates them. */
export function parseStockLenses(document: unknown): StockLenses | null {
  const root = record(document);
  const lenses = root ? record(root.lenses) : null;
  if (!root || !lenses) return null;
  const trend = record(lenses.trend) ?? {};
  const options = record(lenses.options) ?? {};
  const chips = record(lenses.chips) ?? {};
  const streaks = record(chips.streaks) ?? {};
  const volume = record(lenses.volume) ?? {};
  const heavy = record(volume.heavy_days_20d) ?? {};
  const changes = record(root.valuation_changes) ?? {};
  const base = record(changes.base_change_pct) ?? {};
  const tracked = record(record(root.tracking)?.changes) ?? {};
  return {
    trend: {
      state: oneOf(trend.state, ['up', 'mixed', 'down'] as const, 'unknown'),
      close: num(trend.close),
      ma20: num(trend.ma_20),
      ma60: num(trend.ma_60),
      ma200: num(trend.ma_200),
      vsMa20Pct: num(trend.vs_ma_20_pct),
      vsMa60Pct: num(trend.vs_ma_60_pct),
      vsMa200Pct: num(trend.vs_ma_200_pct),
      ma200Rising: typeof trend.ma_200_rising === 'boolean' ? trend.ma_200_rising : null,
      rsi14: num(trend.rsi_14),
      vsMarket30dPct: num(trend.vs_market_30d_pct),
      vsSector30dPct: num(trend.vs_sector_30d_pct),
    },
    options: {
      state: oneOf(options.state, ['call_heavy', 'balanced', 'put_heavy'] as const, 'unknown'),
      price: num(options.price),
      expiries: list(options.expiries).filter((item): item is string => typeof item === 'string'),
      putCallRatioOi: num(options.put_call_ratio_oi),
      putCallRatioVolume: num(options.put_call_ratio_volume),
      callOi: num(options.call_oi),
      putOi: num(options.put_oi),
      callWall: wall(options.call_wall),
      putWall: wall(options.put_wall),
      maxPain: num(options.max_pain),
      volatility: (() => {
        const raw = record(options.volatility);
        const atmIv = raw ? num(raw.atm_iv) : null;
        const movePct = raw ? num(raw.expected_move_pct) : null;
        const expiry = raw ? text(raw.expiry) : null;
        return raw && atmIv !== null && movePct !== null && expiry
          ? { atmIv, expiry, days: num(raw.days) ?? 0, movePct, low: num(raw.expected_low), high: num(raw.expected_high) }
          : null;
      })(),
      strikes: rows(options.strikes, (raw) => {
        const strike = num(raw.strike);
        return strike === null ? null : {
          strike,
          callOi: num(raw.call_oi) ?? 0,
          putOi: num(raw.put_oi) ?? 0,
          callVolume: num(raw.call_volume) ?? 0,
          putVolume: num(raw.put_volume) ?? 0,
        };
      }).sort((a, b) => a.strike - b.strike),
    },
    chips: {
      state: oneOf(chips.state, ['buying', 'mixed', 'selling'] as const, 'unknown'),
      foreign5d: num(chips.foreign_5d),
      trust5d: num(chips.trust_5d),
      dealer5d: num(chips.dealer_5d),
      net5d: num(chips.net_5d),
      streaks: Object.fromEntries((['foreign', 'trust', 'dealer'] as const).flatMap((name) => {
        const item = record(streaks[name]);
        const days = item ? num(item.days) : null;
        return item && days !== null && (item.side === 'buy' || item.side === 'sell') ? [[name, { days, side: item.side }]] : [];
      })),
      marginBalance: num(chips.margin_balance),
      shortBalance: num(chips.short_balance),
      margin5dChangePct: num(chips.margin_5d_change_pct),
      shortToMarginPct: num(chips.short_to_margin_pct),
    },
    volume: {
      state: oneOf(volume.state, ['accumulation', 'balanced', 'distribution'] as const, 'unknown'),
      todayRatio: num(volume.today_ratio),
      todayHeavy: volume.today_heavy === 'up' || volume.today_heavy === 'down' ? volume.today_heavy : null,
      upDownRatio20d: num(volume.up_down_ratio_20d),
      upVolume20d: num(volume.up_volume_20d),
      downVolume20d: num(volume.down_volume_20d),
      heavyUpDays: num(heavy.up) ?? 0,
      heavyDownDays: num(heavy.down) ?? 0,
      bars: rows(volume.bars, (raw) => {
        const date = text(raw.date);
        const amount = num(raw.volume);
        return date && amount !== null ? { date, volume: amount, up: raw.up === true, ratio: num(raw.ratio) } : null;
      }),
    },
    priceBars: rows(lenses.price_bars, (raw) => {
      const date = text(raw.date);
      const close = num(raw.close);
      if (!date || close === null || close <= 0) return null;
      const open = num(raw.open) ?? close;
      return { date, open, close, high: Math.max(num(raw.high) ?? close, open, close), low: Math.min(num(raw.low) ?? close, open, close) };
    }),
    zoneChanges: rows(changes.zone_changes, (raw) => {
      const date = text(raw.date);
      return date && isValuationZone(raw.from) && isValuationZone(raw.to) ? { date, from: raw.from, to: raw.to } : null;
    }),
    filingChanges: rows(changes.after_filings, (raw) => {
      const filed = text(raw.filed);
      const before = num(raw.base_before);
      const after = num(raw.base_after);
      return filed && before !== null && after !== null
        ? { filed, periodEnd: text(raw.period_end), baseBefore: before, baseAfter: after, changePct: num(raw.change_pct), revenueYoyPct: num(raw.revenue_yoy_pct) }
        : null;
    }),
    baseChangePct: { w4: num(base['4w']), w13: num(base['13w']), w52: num(base['52w']) },
    daysTracked: num(tracked.days_tracked) ?? 0,
    change5d: change(tracked['5d']),
    change20d: change(tracked['20d']),
    putCallRank: rank(tracked.put_call_ratio_oi_rank),
    ivRank: rank(tracked.atm_iv_rank),
    volumeRank: rank(tracked.volume_ratio_rank),
  };
}

/** The readings the overview list shows next to each symbol. */
export interface LensRow { trend: TrendState; options: OptionsState; chips: ChipState; volume: VolumeState }

/** Per-symbol readings of an index file. Empty for a preview or an older engine. */
export function parseIndexLenses(document: unknown): Record<string, LensRow> {
  const symbols = record(record(document)?.symbols) ?? {};
  const out: Record<string, LensRow> = {};
  for (const [symbol, value] of Object.entries(symbols)) {
    const lens = record(record(value)?.lenses);
    if (!lens) continue;
    out[symbol] = {
      trend: oneOf(lens.trend, ['up', 'mixed', 'down'] as const, 'unknown'),
      options: oneOf(lens.options, ['call_heavy', 'balanced', 'put_heavy'] as const, 'unknown'),
      chips: oneOf(lens.chips, ['buying', 'mixed', 'selling'] as const, 'unknown'),
      volume: oneOf(lens.volume, ['accumulation', 'balanced', 'distribution'] as const, 'unknown'),
    };
  }
  return out;
}

/** Volume at or above this multiple of the 20-day average is drawn as a heavy day. */
export const HEAVY_VOLUME_RATIO = 1.5;
const MA_WINDOW = 20;
/** A level further than this share of the price span outside the candles is listed, not drawn. */
const LEVEL_REACH = 0.6;

export type LevelKey = 'callWall' | 'putWall' | 'maxPain';
export interface ChartLevel { key: LevelKey; value: number; y: number | null }
export interface PriceLevelsLayout {
  plot: { left: number; right: number; top: number; bottom: number };
  volumeTop: number;
  volumeBottom: number;
  candleWidth: number;
  candles: { x: number; yOpen: number; yClose: number; yHigh: number; yLow: number; up: boolean; bar: PriceBar }[];
  volumes: { x: number; y: number; height: number; up: boolean; heavy: boolean }[];
  averagePath: string;
  levels: ChartLevel[];
  /** Fair-value range, clipped to the plot; null when it lies outside it or there is none. */
  band: { yTop: number; yBottom: number } | null;
  yTicks: { value: number; y: number }[];
  xTicks: { date: string; x: number }[];
}

function niceStep(span: number, count: number): number {
  const rough = span / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(rough));
  const unit = rough / power;
  return (unit >= 5 ? 5 : unit >= 2 ? 2 : 1) * power;
}

/**
 * Daily candles with the levels that frame them: the largest call strike above
 * the price, the largest put strike below it, max pain and the fair-value range.
 */
export function layoutPriceLevels(
  bars: readonly PriceBar[],
  volumes: readonly VolumeBar[],
  input: { levels: Partial<Record<LevelKey, number | null>>; range?: { low: number; high: number } | null },
  size: { width: number; height: number },
): PriceLevelsLayout | null {
  if (bars.length < 2 || size.width <= 0 || size.height <= 0) return null;
  const plot = { left: 4, right: size.width - 44, top: 10, bottom: Math.round(size.height * 0.7) };
  const volumeTop = plot.bottom + 22;
  const volumeBottom = size.height - 2;
  if (plot.right - plot.left < 40 || volumeBottom - volumeTop < 8) return null;

  const low = Math.min(...bars.map((bar) => bar.low));
  const high = Math.max(...bars.map((bar) => bar.high));
  const span = Math.max(high - low, high * 0.02);
  const reach = span * LEVEL_REACH;
  const entries = (Object.entries(input.levels) as [LevelKey, number | null | undefined][])
    .flatMap(([key, value]) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? [{ key, value }] : []));
  const drawn = entries.filter((level) => level.value >= low - reach && level.value <= high + reach).map((level) => level.value);
  const min = Math.min(low, ...drawn) - span * 0.05;
  const max = Math.max(high, ...drawn) + span * 0.05;
  const y = (value: number) => plot.bottom - ((value - min) / (max - min)) * (plot.bottom - plot.top);
  const step = (plot.right - plot.left) / bars.length;
  const x = (index: number) => plot.left + step * (index + 0.5);

  const average: string[] = [];
  bars.forEach((_, index) => {
    if (index + 1 < MA_WINDOW) return;
    const window = bars.slice(index + 1 - MA_WINDOW, index + 1);
    const mean = window.reduce((sum, bar) => sum + bar.close, 0) / MA_WINDOW;
    average.push(`${average.length ? 'L' : 'M'}${x(index).toFixed(1)} ${y(mean).toFixed(1)}`);
  });

  const byDate = new Map(volumes.map((bar) => [bar.date, bar]));
  const peak = Math.max(1, ...bars.map((bar) => byDate.get(bar.date)?.volume ?? 0));
  const tickStep = niceStep(max - min, 4);
  const yTicks: { value: number; y: number }[] = [];
  for (let value = Math.ceil(min / tickStep) * tickStep; value <= max; value += tickStep) yTicks.push({ value, y: y(value) });
  const tickIndexes = [0, Math.floor((bars.length - 1) / 2), bars.length - 1];
  const range = input.range && input.range.high > min && input.range.low < max ? input.range : null;

  return {
    plot,
    volumeTop,
    volumeBottom,
    candleWidth: Math.max(1.5, Math.min(9, step * 0.62)),
    candles: bars.map((bar, index) => ({
      x: x(index), yOpen: y(bar.open), yClose: y(bar.close), yHigh: y(bar.high), yLow: y(bar.low), up: bar.close >= bar.open, bar,
    })),
    volumes: bars.map((bar, index) => {
      const volume = byDate.get(bar.date);
      const height = volume ? Math.max(1, (volume.volume / peak) * (volumeBottom - volumeTop)) : 0;
      return {
        x: x(index),
        y: volumeBottom - height,
        height,
        up: volume ? volume.up : bar.close >= bar.open,
        heavy: (volume?.ratio ?? 0) >= HEAVY_VOLUME_RATIO,
      };
    }),
    averagePath: average.join(' '),
    levels: entries.map((level) => ({ ...level, y: level.value >= min && level.value <= max ? y(level.value) : null })),
    band: range ? { yTop: y(Math.min(range.high, max)), yBottom: y(Math.max(range.low, min)) } : null,
    yTicks,
    xTicks: tickIndexes.map((index) => ({ date: bars[index].date, x: x(index) })),
  };
}

export interface LadderRow {
  strike: number;
  callOi: number;
  putOi: number;
  callShare: number;
  putShare: number;
  callWall: boolean;
  putWall: boolean;
}
export interface OptionsLadder {
  /** Highest strike first, as on a price axis. */
  rows: LadderRow[];
  /** The price sits between `rows[priceAfter - 1]` and `rows[priceAfter]`. */
  priceAfter: number;
}

/** The strikes around the price, each side's open interest as a share of the largest bar shown. */
export function layoutOptionsLadder(lens: OptionsLens, maxRows = 15): OptionsLadder | null {
  const price = lens.price;
  const active = lens.strikes.filter((row) => row.callOi > 0 || row.putOi > 0);
  if (price === null || active.length < 3) return null;
  const pinned = new Set([lens.callWall?.strike, lens.putWall?.strike]);
  const nearest = [...active].sort((a, b) => Math.abs(a.strike - price) - Math.abs(b.strike - price));
  const chosen = new Set(nearest.slice(0, maxRows).map((row) => row.strike));
  active.forEach((row) => { if (pinned.has(row.strike)) chosen.add(row.strike); });
  const shown = active.filter((row) => chosen.has(row.strike)).sort((a, b) => b.strike - a.strike);
  const peak = Math.max(1, ...shown.map((row) => Math.max(row.callOi, row.putOi)));
  const above = shown.filter((row) => row.strike > price).length;
  return {
    rows: shown.map((row) => ({
      strike: row.strike,
      callOi: row.callOi,
      putOi: row.putOi,
      callShare: row.callOi / peak,
      putShare: row.putOi / peak,
      callWall: row.strike === lens.callWall?.strike,
      putWall: row.strike === lens.putWall?.strike,
    })),
    priceAfter: above,
  };
}
