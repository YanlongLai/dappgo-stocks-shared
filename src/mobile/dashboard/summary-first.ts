/**
 * Pure models for the summary-first dashboard shared by the stock apps: the
 * verdict sentence, the "my stocks" rows, the market tiles' helpers and the
 * block order. Everything is built from numbers the dashboard already shows,
 * so the verdict and the tiles under it can never disagree. No React, no
 * native modules: each app adapts its own payload to these inputs.
 */

export type SummaryRegime = 'risk_on' | 'risk_off' | 'mixed' | 'neutral';
export type SummaryVolRegime = 'calm' | 'choppy' | 'high';

// ── Layout ──────────────────────────────────────────────────────────────────

export type DashboardLayoutVersion = 'v2' | 'v3';

/** `v3` (summary first) only when the build asks for it; anything else keeps the app's shipped layout. */
export function resolveDashboardLayout(flag: string | null | undefined): DashboardLayoutVersion {
  return String(flag ?? '').trim().toLowerCase() === 'v3' ? 'v3' : 'v2';
}

/**
 * The content blocks above the first ad. Ads, the AI summary, news and the
 * footer are not in this list on purpose: their places are fixed by the ad
 * policy, so no configuration can move or drop them.
 */
export const DASHBOARD_BLOCKS = ['verdict', 'myStocks', 'valuation', 'market'] as const;
export type DashboardBlock = (typeof DASHBOARD_BLOCKS)[number];

/** Default summary-first order. The order is data, so it can change without touching a screen. */
export const SUMMARY_FIRST_ORDER: readonly DashboardBlock[] = DASHBOARD_BLOCKS;

/**
 * Cleans an order that came from configuration: unknown names and repeats are
 * dropped, and any block left out is appended in its default place, so a bad
 * value can reorder the blocks but never hide one.
 */
export function normalizeBlockOrder(order: readonly string[] | null | undefined): DashboardBlock[] {
  const known = new Set<string>(DASHBOARD_BLOCKS);
  const out: DashboardBlock[] = [];
  for (const name of order ?? []) {
    if (known.has(name) && !out.includes(name as DashboardBlock)) out.push(name as DashboardBlock);
  }
  for (const name of DASHBOARD_BLOCKS) if (!out.includes(name)) out.push(name);
  return out;
}

// ── Verdict ─────────────────────────────────────────────────────────────────

export interface VerdictInput {
  regime?: SummaryRegime | 'unknown' | null;
  volRegime?: SummaryVolRegime | null;
  /** Share of tracked stocks above their 20-day average, 0–100. */
  breadthPct: number | null;
  advanceDecline: { up: number; down: number; total: number };
}

/** A translation key and its values; the screen turns each into one full sentence. */
export interface VerdictSentence {
  key: string;
  params: Record<string, string>;
}

export interface Verdict {
  /** Why the regime reads as it does: volatility and breadth. Null when neither is known. */
  reason: VerdictSentence | null;
  /** What happened today. Null without price changes. */
  today: VerdictSentence | null;
  /** Today's direction disagrees with the regime word, so the sentence says "even so". */
  contrast: boolean;
}

const whole = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function buildVerdict(input: VerdictInput): Verdict {
  const { regime, volRegime, breadthPct, advanceDecline: ad } = input;
  const pct = whole(breadthPct) ? String(Math.round(breadthPct)) : null;

  let reason: VerdictSentence | null = null;
  if (volRegime && pct) reason = { key: `dashboard.verdict.reason.${volRegime}`, params: { pct } };
  else if (volRegime) reason = { key: `dashboard.verdict.reason.${volRegime}Only`, params: {} };
  else if (pct) reason = { key: 'dashboard.verdict.reason.breadth', params: { pct } };

  const hasToday = ad.total > 0 && ad.up + ad.down > 0;
  const contrast = hasToday && ((regime === 'risk_off' && ad.up > ad.down) || (regime === 'risk_on' && ad.down > ad.up));
  const today: VerdictSentence | null = hasToday
    ? { key: contrast && reason ? 'dashboard.verdict.todayContrast' : 'dashboard.verdict.today', params: { up: String(ad.up), down: String(ad.down) } }
    : null;
  return { reason, today, contrast: contrast && !!reason };
}

/** Joins the sentences: no space between full-width sentences, one space otherwise. */
export function joinVerdict(sentences: readonly (string | null | undefined)[], language: string): string {
  const parts = sentences.map((s) => (s ?? '').trim()).filter(Boolean);
  return parts.join(/^(zh|ja)/i.test(language) ? '' : ' ');
}

// ── My stocks ───────────────────────────────────────────────────────────────

export interface MyStockQuote {
  price?: number | null;
  changePct?: number | null;
  name?: string | null;
}

export interface MyStockAlert {
  symbol: string;
  /** What changed today, already worded. */
  line: string;
  reason: 'favorite' | 'viewed';
}

export interface MyStockRow {
  symbol: string;
  name: string | null;
  price: number | null;
  changePct: number | null;
  /** Today's change in words, or null when nothing changed. */
  line: string | null;
  source: 'favorite' | 'viewed';
}

export const MY_STOCKS_ROWS = 3;

/**
 * Rows for the "my stocks" block. Stocks with a change today come first
 * (favorites before often-viewed ones), then the remaining favorites by the
 * size of today's move. A favorite with no quote today is left out; `total`
 * still counts every favorite, for the link to the full list.
 */
export function buildMyStocks(input: {
  favorites: readonly string[];
  quotes: Record<string, MyStockQuote | undefined>;
  alerts: readonly MyStockAlert[];
  limit?: number;
}): { rows: MyStockRow[]; total: number } {
  const limit = input.limit ?? MY_STOCKS_ROWS;
  const favorites = Array.from(new Set(input.favorites.map((s) => s.toUpperCase())));
  const favoriteSet = new Set(favorites);
  const row = (symbol: string, line: string | null, source: MyStockRow['source']): MyStockRow | null => {
    const q = input.quotes[symbol];
    if (!q) return null;
    return { symbol, name: q.name ?? null, price: whole(q.price) ? q.price : null, changePct: whole(q.changePct) ? q.changePct : null, line, source };
  };
  const move = (r: MyStockRow) => Math.abs(r.changePct ?? 0);

  const seen = new Set<string>();
  const changed: MyStockRow[] = [];
  for (const alert of input.alerts) {
    const symbol = alert.symbol.toUpperCase();
    if (seen.has(symbol)) continue;
    const built = row(symbol, alert.line, favoriteSet.has(symbol) ? 'favorite' : 'viewed');
    if (!built) continue;
    seen.add(symbol);
    changed.push(built);
  }
  // Stable: favorites first, the alert order (most important first) kept inside each group.
  changed.sort((a, b) => Number(b.source === 'favorite') - Number(a.source === 'favorite'));

  const quiet = favorites
    .filter((s) => !seen.has(s))
    .map((s) => row(s, null, 'favorite'))
    .filter((r): r is MyStockRow => r !== null)
    .sort((a, b) => move(b) - move(a) || a.symbol.localeCompare(b.symbol));

  return { rows: [...changed, ...quiet].slice(0, limit), total: favorites.length };
}

// ── Market tiles ────────────────────────────────────────────────────────────

export type PutCallLean = 'calls' | 'puts' | 'even';

/** Below 0.7 more calls than puts trade, above 1.0 more puts; between is called balanced. */
export function putCallLean(ratio: number | null | undefined): PutCallLean | null {
  if (!whole(ratio) || ratio < 0) return null;
  if (ratio < 0.7) return 'calls';
  if (ratio > 1) return 'puts';
  return 'even';
}

/** Signals that are neither bullish nor bearish; never below zero. */
export function neutralSignals(signals: { bullish: number; bearish: number; total: number }): number {
  const rest = signals.total - signals.bullish - signals.bearish;
  return Number.isFinite(rest) ? Math.max(0, rest) : 0;
}

/** Median of the finite values; null when there are none. */
export function median(values: readonly unknown[]): number | null {
  const sorted = values.filter(whole).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
