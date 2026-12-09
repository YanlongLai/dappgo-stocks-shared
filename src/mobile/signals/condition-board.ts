/**
 * 條件清單 (conditions checklist) — one reader for US, TW and Options.
 *
 * Every engine may publish an optional top-level `signal_board` block in its
 * dashboard payload (first shipped by options-core `pipeline/signal_board.py`,
 * schema_version 1):
 *
 *   "signal_board": {
 *     "schema_version": 1,
 *     "as_of_date": "2026-12-03",
 *     "evidence_as_of": "2026-12-03",
 *     "tickers": {
 *       "GOOG": {
 *         "price": 287.74,
 *         "checklist": { "items": [{ "key", "met", "evidence", "direction"? }],
 *                        "met", "adverse_met"?, "total" },
 *         "invalidation": { "level": 276.4, "distance_pct": -3.9, "basis": "2x_atr14" },
 *         ...engine-specific numbers (IV, gamma, chips)
 *       }
 *     }
 *   }
 *
 * Each app passes the condition keys it has wording for; unknown keys are
 * dropped, so an engine can add a condition before an app update ships.
 * Every field is optional and anything that is not a finite number is
 * dropped, so a card never renders NaN or "0". Pure logic, no React.
 */

export type ConditionVerdict =
  | 'edge'
  | 'weak'
  | 'no_evidence'
  | 'reverse'
  | 'too_little_data'
  | 'untested';

export const CONDITION_VERDICTS: readonly ConditionVerdict[] = [
  'edge',
  'weak',
  'no_evidence',
  'reverse',
  'too_little_data',
  'untested',
];

/** The newest block shape this reader understands. */
export const CONDITION_BOARD_SCHEMA_VERSION = 1;

/** Which way the backtest says a condition points (engine field `direction`). */
export type ConditionDirection = 'up' | 'down';

export interface ConditionItem<K extends string = string> {
  key: K;
  /**
   * The condition holds AND counts as support. A condition that holds but
   * points down (e.g. TW `margin_rising`, `trust_streak_3`) is `met: false`
   * with `adverse: true`, so a card never shows it as support.
   */
  met: boolean;
  /** Backtest verdict for this condition; 'untested' when the engine sent none. */
  evidence: ConditionVerdict;
  /** From the engine; null when the engine sends none (older data). */
  direction: ConditionDirection | null;
  /** The condition holds and points down: an adverse condition (「不利條件」). */
  adverse: boolean;
}

export interface ConditionInvalidation {
  level: number;
  distancePct: number | null;
  /** 'atr' for any ATR floor ("2x_atr14"); otherwise the engine's own name. */
  basis: string;
}

/** A market-wide condition: the same for every stock that day (e.g. VIX). */
export interface MarketConditionItem<K extends string = string> extends ConditionItem<K> {
  /** How many times the condition was true in the backtest; such conditions are rare. */
  samples: number | null;
  /** The backtest horizon in trading days. */
  horizonDays: number | null;
}

export interface ConditionMarketView<K extends string = string> {
  asOfDate: string | null;
  conditions: MarketConditionItem<K>[];
  /** The engine's market block, for app-specific numbers (VIX levels). */
  raw: Record<string, unknown>;
}

export interface ConditionBoardRow<K extends string = string> {
  asOfDate: string | null;
  evidenceAsOf: string | null;
  price: number | null;
  conditions: ConditionItem<K>[];
  /** Held conditions that count as support (adverse ones excluded). */
  met: number;
  /** Held conditions that point down. 0 for data without `direction`. */
  adverseMet: number;
  total: number;
  invalidation: ConditionInvalidation | null;
  /** The engine's row, for app-specific numbers (IV, gamma, chips). */
  raw: Record<string, unknown>;
}

export function finiteNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

const asString = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

function readConditions<K extends string>(raw: unknown, keys: readonly K[]): ConditionItem<K>[] {
  const items = asRecord(raw)?.items;
  if (!Array.isArray(items)) return [];
  const out: ConditionItem<K>[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const r = asRecord(item);
    const key = r?.key;
    if (!r || typeof key !== 'string' || !(keys as readonly string[]).includes(key) || seen.has(key)) continue;
    if (typeof r.met !== 'boolean') continue;
    seen.add(key);
    const evidence = CONDITION_VERDICTS.includes(r.evidence as ConditionVerdict)
      ? (r.evidence as ConditionVerdict)
      : 'untested';
    const direction: ConditionDirection | null =
      r.direction === 'up' || r.direction === 'down' ? r.direction : null;
    const adverse = r.met && direction === 'down';
    out.push({ key: key as K, met: r.met && !adverse, evidence, direction, adverse });
  }
  return out;
}

function readInvalidation(raw: unknown): ConditionInvalidation | null {
  const r = asRecord(raw);
  const level = finiteNumber(r?.level);
  if (!r || level == null || level <= 0) return null;
  const name = typeof r.basis === 'string' ? r.basis : '';
  // Engines write "2x_atr14" (multiple x ATR period) for the ATR floor.
  const basis = /(^|_)atr/.test(name) ? 'atr' : name || 'other';
  return { level, distancePct: finiteNumber(r.distance_pct), basis };
}

/**
 * One symbol's row, or null when the payload has no block, the block is a
 * newer shape than this build can read, or the symbol is not in it.
 */
export function readConditionBoard<K extends string>(
  data: Record<string, unknown> | null | undefined,
  symbol: string,
  keys: readonly K[],
): ConditionBoardRow<K> | null {
  const block = asRecord(data?.signal_board);
  if (!block) return null;
  const version = finiteNumber(block.schema_version);
  if (version != null && version > CONDITION_BOARD_SCHEMA_VERSION) return null;
  const row = asRecord(asRecord(block.tickers)?.[symbol]);
  if (!row) return null;
  const conditions = readConditions(row.checklist, keys);
  return {
    asOfDate: asString(block.as_of_date),
    evidenceAsOf: asString(block.evidence_as_of),
    price: finiteNumber(row.price),
    conditions,
    // Counted from the items shown, by direction. The engine's own `met` /
    // `adverse_met` also count keys this app has no wording for (dropped
    // above), so they can disagree with the rows on screen; for the keys
    // shown both rules give the same count. Without `direction` (older
    // data) nothing is adverse and this is the old count.
    met: conditions.filter((c) => c.met).length,
    adverseMet: conditions.filter((c) => c.adverse).length,
    total: conditions.length,
    invalidation: readInvalidation(row.invalidation),
    raw: row,
  };
}

/**
 * The block's optional market-wide part, or null when the payload has none,
 * the block is a newer shape, or no condition the app has wording for is in it.
 */
export function readConditionMarket<K extends string>(
  data: Record<string, unknown> | null | undefined,
  keys: readonly K[],
): ConditionMarketView<K> | null {
  const block = asRecord(data?.signal_board);
  if (!block) return null;
  const version = finiteNumber(block.schema_version);
  if (version != null && version > CONDITION_BOARD_SCHEMA_VERSION) return null;
  const market = asRecord(block.market);
  if (!market) return null;
  const items = asRecord(market.checklist)?.items;
  const byKey = new Map<string, Record<string, unknown>>();
  if (Array.isArray(items)) {
    for (const item of items) {
      const r = asRecord(item);
      if (r && typeof r.key === 'string' && !byKey.has(r.key)) byKey.set(r.key, r);
    }
  }
  const conditions = readConditions(market.checklist, keys).map((c) => {
    const r = byKey.get(c.key);
    const samples = finiteNumber(r?.samples);
    const horizon = finiteNumber(r?.horizon_days);
    return {
      ...c,
      samples: samples != null && samples >= 0 ? Math.round(samples) : null,
      horizonDays: horizon != null && horizon > 0 ? Math.round(horizon) : null,
    };
  });
  if (conditions.length === 0) return null;
  return { asOfDate: asString(market.as_of_date) ?? asString(block.as_of_date), conditions, raw: market };
}

/** Signed fixed-decimal string ("+2.4", "-3.9", "0.0"). */
export function signedFixed(n: number, digits = 1): string {
  const rounded = Number(n.toFixed(digits));
  if (rounded === 0) return (0).toFixed(digits);
  return rounded > 0 ? `+${rounded.toFixed(digits)}` : rounded.toFixed(digits);
}
