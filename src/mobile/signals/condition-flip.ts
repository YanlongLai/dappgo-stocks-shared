/**
 * The rows of the 2.1.0 conditions card, from the `signal_board` readers:
 * grouped into trend, flows and cautions, each with today's number and, on
 * the back, the backtest verdict. There is deliberately no count of
 * conditions met: they are not votes. Pure.
 */
import type { CardMessage } from '../i18n/card-text';
import {
  asRecord, finiteNumber, type ConditionBoardRow, type ConditionDirection, type ConditionItem, type ConditionMarketView, type ConditionVerdict,
} from './condition-board';

export type ConditionGroup = 'trend' | 'flows' | 'cautions';
export const CONDITION_GROUPS: readonly ConditionGroup[] = ['trend', 'flows', 'cautions'];

/** Every condition the three engines publish today. */
export const CONDITION_GROUP_OF: Readonly<Record<string, ConditionGroup>> = {
  trend_up: 'trend', volume_confirms: 'trend', stronger_than_market: 'trend', momentum_strong: 'trend',
  foreign_buying: 'flows', foreign_streak_3: 'flows', trust_streak_3: 'flows', margin_rising: 'flows',
  options_rich: 'flows', options_cheap: 'flows', positive_gamma: 'flows',
  earnings_soon: 'cautions', vix_backwardation: 'cautions', vix_elevated: 'cautions',
};

export interface ConditionFlipRow {
  key: string;
  group: ConditionGroup;
  /** `adverse`: it holds, and the backtest says it points down. */
  state: 'met' | 'adverse' | 'notMet';
  /** Today's number; null when the data has none. */
  value: CardMessage | null;
  verdict: ConditionVerdict;
  direction: ConditionDirection | null;
  horizonDays: number | null;
  samples: number | null;
}

export interface ConditionFlipExtras {
  /** The price against its 50-day average, in percent (`distanceFromAverage`); the block does not carry it. */
  vsAveragePct?: number | null;
}

/** How far the last close is from the mean of the last `days` closes, in percent; null with too few closes. */
export function distanceFromAverage(closes: readonly number[], days = 50): number | null {
  const last = closes.slice(-days);
  if (last.length < days || !last.every((c) => Number.isFinite(c) && c > 0)) return null;
  return (last[last.length - 1] / (last.reduce((a, b) => a + b, 0) / days) - 1) * 100;
}

const num = (key: string, name: string, value: unknown): CardMessage | null => {
  const n = finiteNumber(value);
  return n == null ? null : { key: `conditions.value.${key}`, params: { [name]: n } };
};

/** Net buying (+) or selling (−) days in a row. */
const streak = (value: unknown): CardMessage | null => {
  const days = finiteNumber(value);
  return days ? { key: days > 0 ? 'conditions.value.buyStreak' : 'conditions.value.sellStreak', params: { days: Math.abs(days) } } : null;
};

/** Today's number behind one condition, from the engine's row. */
export function conditionValue(key: string, raw: Record<string, unknown>, extras: ConditionFlipExtras = {}): CardMessage | null {
  const chips = asRecord(raw.chips) ?? {};
  switch (key) {
    case 'trend_up': return num('vsAverage', 'pct', extras.vsAveragePct);
    case 'volume_confirms': return num('volume', 'ratio', asRecord(raw.trend)?.volume_ratio);
    case 'stronger_than_market': return num('vsMarket', 'pct', raw.rel_strength_20d);
    case 'foreign_buying': {
      // Five-day net buying as a share of the volume.
      const rel = finiteNumber(chips.foreign_5d_rel);
      return rel == null ? null : num('foreignShare', 'pct', rel * 100);
    }
    case 'foreign_streak_3': return streak(chips.foreign_streak);
    case 'trust_streak_3': return streak(chips.trust_streak);
    case 'margin_rising': return num('margin', 'pct', chips.margin_chg_5d_pct);
    case 'options_rich':
    case 'options_cheap': return num('ivGap', 'points', raw.vrp);
    case 'earnings_soon': return num('earningsDays', 'days', raw.days_to_earnings);
    case 'vix_backwardation':
    case 'vix_elevated': return num('vix', 'value', raw.vix);
    default: return null;
  }
}

/** Rows in display order: trend, flows, cautions, and the engine's order inside each. */
export function conditionFlipRows(
  board: ConditionBoardRow | null,
  market: ConditionMarketView | null = null,
  extras: ConditionFlipExtras = {},
  groupOf: Readonly<Record<string, ConditionGroup>> = CONDITION_GROUP_OF,
): ConditionFlipRow[] {
  const row = (item: ConditionItem & { horizonDays?: number | null; samples?: number | null }, raw: Record<string, unknown>): ConditionFlipRow => ({
    key: item.key,
    // A condition without a group is something to read, not a trend.
    group: groupOf[item.key] ?? 'cautions',
    state: item.adverse ? 'adverse' : item.met ? 'met' : 'notMet',
    value: conditionValue(item.key, raw, extras),
    verdict: item.evidence,
    direction: item.direction,
    horizonDays: item.horizonDays ?? null,
    samples: item.samples ?? null,
  });
  const rows = [
    ...(board?.conditions ?? []).map((c) => row(c, board!.raw)),
    ...(market?.conditions ?? []).map((c) => row(c, market!.raw)),
  ];
  return CONDITION_GROUPS.flatMap((group) => rows.filter((r) => r.group === group));
}

/**
 * What the backtest found: the verdict, then which way it points when that is
 * known. No direction for a verdict that found nothing.
 */
export function backtestMessages(row: Pick<ConditionFlipRow, 'verdict' | 'direction' | 'horizonDays' | 'samples'>): CardMessage[] {
  const out: CardMessage[] = [{ key: `conditions.verdict.${row.verdict}` }];
  const found = row.verdict === 'edge' || row.verdict === 'weak' || row.verdict === 'reverse';
  if (found && row.direction) out.push({ key: `conditions.direction.${row.direction}` });
  if (row.verdict !== 'untested' && row.horizonDays != null) out.push({ key: 'conditions.horizon', params: { days: row.horizonDays } });
  if (row.verdict !== 'untested' && row.samples != null) out.push({ key: 'conditions.samples', params: { count: row.samples } });
  return out;
}

/** Fixed keys. Each condition also needs `conditions.label.<key>` and `conditions.explain.<key>`. */
export const CONDITION_FLIP_KEYS = [
  'conditions.title', 'conditions.notSignal', 'conditions.backTitle', 'conditions.backSubtitle', 'conditions.evidenceAsOf',
  'conditions.showBack', 'conditions.showFront', 'conditions.hint', 'conditions.hintBack',
  'conditions.group.trend', 'conditions.group.flows', 'conditions.group.cautions',
  'conditions.state.met', 'conditions.state.notMet', 'conditions.state.adverse',
  'conditions.value.vsAverage', 'conditions.value.volume', 'conditions.value.vsMarket', 'conditions.value.foreignShare', 'conditions.value.buyStreak', 'conditions.value.sellStreak',
  'conditions.value.margin', 'conditions.value.ivGap', 'conditions.value.earningsDays', 'conditions.value.vix',
  'conditions.verdict.edge', 'conditions.verdict.weak', 'conditions.verdict.no_evidence', 'conditions.verdict.reverse',
  'conditions.verdict.too_little_data', 'conditions.verdict.untested', 'conditions.direction.up', 'conditions.direction.down',
  'conditions.horizon', 'conditions.samples',
] as const;
