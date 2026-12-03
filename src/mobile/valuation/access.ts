import type { ValuationIndexEntry } from './valuation-v2';

/** Weeks of the band chart a non-subscriber sees on other stocks (about 30 days). */
export const TEASER_WEEKS = 5;

export interface HubRows {
  /** Rows shown with every detail. */
  open: ValuationIndexEntry[];
  /** How many ranked rows stay hidden behind the subscription. */
  lockedCount: number;
}

export interface ValuationAccess {
  /** The one stock every user can open in full, so the page can be judged before subscribing. */
  SAMPLE_SYMBOL: string;
  isSampleSymbol(symbol: string): boolean;
  /**
   * Which ranked rows a user sees. A subscriber sees all of them. Everyone else
   * sees only the sample stock; the rest are counted, never named.
   *
   * `total` is the number of ranked stocks in the whole universe. A preview from
   * the gateway carries only the sample rows, so the count comes from there.
   */
  hubRows(ranked: readonly ValuationIndexEntry[], entitled: boolean, total?: number): HubRows;
}

/** Valuation access rules for one app; each app passes its own sample stock (US/Options 'AAPL', TW '2330'). */
export function createValuationAccess(sampleSymbol: string): ValuationAccess {
  const SAMPLE_SYMBOL = sampleSymbol.toUpperCase();
  const isSampleSymbol = (symbol: string): boolean => symbol.toUpperCase() === SAMPLE_SYMBOL;
  const hubRows = (ranked: readonly ValuationIndexEntry[], entitled: boolean, total: number = ranked.length): HubRows => {
    if (entitled) return { open: [...ranked], lockedCount: 0 };
    const open = ranked.filter((entry) => isSampleSymbol(entry.symbol));
    return { open, lockedCount: Math.max(0, Math.max(total, ranked.length) - open.length) };
  };
  return { SAMPLE_SYMBOL, isSampleSymbol, hubRows };
}
