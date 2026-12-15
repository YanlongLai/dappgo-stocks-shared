/**
 * What the 2.1.0 valuation cards may say about one stock. The rules that must
 * not differ between the entry card, the valuation page and the apps:
 * no zone for a low-confidence range, "not applicable" for funds and
 * loss-making companies, and no number behind the lock. Pure.
 */
import type { CardMessage } from '../i18n/card-text';
import { meterPositionOfBand, priceBand, zoneBand, type ValuationBand } from './zone-palette';
import type { ValuationAnchor, ValuationDetail, ValuationIndexEntry } from './valuation-v2';

export type LowConfidenceReason = 'earnings' | 'shares' | 'data';

export type ValuationCardState =
  /** No range for this stock today. */
  | { kind: 'unavailable' }
  | { kind: 'not_applicable'; reason: 'fund' | 'loss' }
  /** There is a range, but it says little: no zone, no meter. */
  | { kind: 'low_confidence'; reason: LowConfidenceReason }
  /** The zone word only. Not even the gap: with today's price it gives the median away. */
  | { kind: 'locked'; band: ValuationBand }
  | { kind: 'full'; band: ValuationBand; price: number; low: number; base: number; high: number; gapPct: number };

/** Net income of the last four reported quarters is negative; null when it is not known. */
export function isLossMaking(detail: Pick<ValuationDetail, 'earnings_timeline'> | null | undefined): boolean | null {
  const quarters = [...(detail?.earnings_timeline ?? [])].sort((a, b) => a.period_end.localeCompare(b.period_end)).slice(-4);
  if (quarters.length < 4 || quarters.some((q) => q.net_income == null)) return null;
  return quarters.reduce((sum, q) => sum + q.net_income!, 0) < 0;
}

export function valuationCardState(
  entry: ValuationIndexEntry | null | undefined,
  { entitled, lossMaking = null }: { entitled: boolean; lossMaking?: boolean | null },
): ValuationCardState {
  if (!entry) return { kind: 'unavailable' };
  if (entry.status === 'not_applicable') return { kind: 'not_applicable', reason: 'fund' };
  if (lossMaking) return { kind: 'not_applicable', reason: 'loss' };
  const earnings = entry.warnings.includes('earnings_changed_sharply');
  const shares = entry.warnings.includes('share_count_changed');
  const { range, zone, current_price: price } = entry;
  if (entry.status !== 'ok' || !zone) return { kind: 'unavailable' };
  if (earnings || shares || entry.confidence === 'low') {
    return { kind: 'low_confidence', reason: earnings ? 'earnings' : shares ? 'shares' : 'data' };
  }
  // The same rule for every user, so the word never changes when the page is unlocked.
  const band = range && price != null ? priceBand(price, range.low, range.high) : zoneBand(zone);
  if (!entitled || !range || price == null) return { kind: 'locked', band };
  return { kind: 'full', band, price, ...range, gapPct: (price / range.base - 1) * 100 };
}

/** Where the mark goes: the real position, or the middle of the zone behind the lock. Null without a zone. */
export function valuationMark(state: ValuationCardState): number | null {
  if (state.kind === 'locked') return meterPositionOfBand(state.band);
  if (state.kind !== 'full') return null;
  return Math.min(1, Math.max(0, (state.price - state.low) / (state.high - state.low) / 3 + 1 / 3));
}

export function gapMessage(gapPct: number): CardMessage {
  const size = Math.round(Math.abs(gapPct));
  if (size === 0) return { key: 'valuation.gap.at' };
  return { key: gapPct > 0 ? 'valuation.gap.above' : 'valuation.gap.below', params: { absPct: size } };
}

/** The plain sentence for a state without a zone. */
export function noZoneKey(state: ValuationCardState): string | null {
  if (state.kind === 'low_confidence') return `valuation.low.${state.reason}`;
  if (state.kind === 'not_applicable') return `valuation.na.${state.reason}`;
  return state.kind === 'unavailable' ? 'valuation.unavailable' : null;
}

const ANCHOR_IDS: Readonly<Record<string, string>> = {
  pe_history: 'pe', ps_history: 'ps', pfcf_history: 'pfcf', pb_history: 'pb', peers: 'peers',
};

export interface ValuationAnchorRow {
  /** 'pe' | 'ps' | 'pfcf' | 'pb' | 'peers': `valuation.anchor.<id>` and `valuation.anchorNote.<id>`. */
  id: string;
  base: number;
  /** Share of the range, whole percent. */
  weightPct: number;
}

/** The anchors this stock's range is built from, heaviest first (a bank has price-to-book). Unknown ones are left out. */
export function valuationAnchorRows(anchors: readonly ValuationAnchor[] | null | undefined): ValuationAnchorRow[] {
  return (anchors ?? [])
    .filter((a) => ANCHOR_IDS[a.name] != null && a.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .map((a) => ({ id: ANCHOR_IDS[a.name], base: a.base, weightPct: Math.round(a.weight * 100) }));
}

export const VALUATION_CARD_KEYS = [
  'valuation.title', 'valuation.entryTitle', 'valuation.conclusion', 'valuation.now', 'valuation.now.short', 'valuation.meterA11y',
  'valuation.zone.below', 'valuation.zone.within', 'valuation.zone.above', 'valuation.headline',
  'valuation.gap.above', 'valuation.gap.below', 'valuation.gap.at',
  'valuation.unavailable', 'valuation.unavailable.note', 'valuation.low.earnings', 'valuation.low.earnings.note', 'valuation.low.shares', 'valuation.low.shares.note',
  'valuation.low.data', 'valuation.low.data.note', 'valuation.na.fund', 'valuation.na.fund.note', 'valuation.na.loss', 'valuation.na.loss.note',
  'valuation.lock.title', 'valuation.lock.detail', 'valuation.lock.trial', 'valuation.lock.trialNote', 'valuation.lock.plans',
  'valuation.back.title', 'valuation.back.subtitle', 'valuation.back.note', 'valuation.weight',
  'valuation.showBack', 'valuation.showFront', 'valuation.hint', 'valuation.hintBack',
  ...Object.values(ANCHOR_IDS).flatMap((id) => [`valuation.anchor.${id}`, `valuation.anchorNote.${id}`]),
];
