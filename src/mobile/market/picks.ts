/**
 * Reader of the engines' optional `picks` block (us-stocks-core
 * `docs/MARKET_PULSE.md`, the same shape in US, TW and Options): 4 stocks and
 * up to 8 more, chosen by what changed in the last finished session. Facts,
 * not advice. Anything malformed is dropped, so a card never shows "NaN" or
 * a half-filled sentence. Pure.
 */
import type { CardMessage } from '../i18n/card-text';

/** The newest block shape this reader understands. */
export const PICKS_SCHEMA_VERSION = 1;
export const PICKS_SHOWN = 4;
const PICKS_MORE = 8;

export type PickReasonKey = 'move' | 'volume' | 'largest';

export interface StockPick {
  symbol: string;
  sector: string;
  /** The session's change in percent; null when the engine could not compute it. */
  changePct: number | null;
  reason: PickReasonKey;
  /** The move against this stock's usual daily range. */
  moveRatio: number | null;
  /** The volume against the mean of the 20 days before. */
  volumeRatio: number | null;
  marketCapRank: number | null;
  sessionDate: string;
}

export interface StockPicks {
  sessionDate: string;
  /** Shown first, at most 4. */
  items: StockPick[];
  /** For 「換一批」, at most 8. */
  more: StockPick[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const positive = (v: unknown): number | null => { const n = finite(v); return n != null && n > 0 ? n : null; };
const day = (v: unknown): string | null => (typeof v === 'string' && DAY.test(v) ? v : null);

function readList(raw: unknown, sessionDate: string, seen: Set<string>, limit: number): StockPick[] {
  const out: StockPick[] = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (out.length === limit) break;
    const r = record(entry);
    const symbol = typeof r?.symbol === 'string' ? r.symbol.trim() : '';
    if (!r || symbol === '' || seen.has(symbol)) continue;
    seen.add(symbol);
    const why = record(r.reason);
    out.push({
      symbol,
      sector: typeof r.sector === 'string' ? r.sector : '',
      changePct: finite(r.change_pct),
      // A reason this build does not know says nothing about a change.
      reason: why?.key === 'move' || why?.key === 'volume' ? why.key : 'largest',
      moveRatio: positive(why?.move_ratio),
      volumeRatio: positive(why?.volume_ratio),
      marketCapRank: positive(why?.market_cap_rank),
      sessionDate: day(r.session_date) ?? sessionDate,
    });
  }
  return out;
}

/** The block of a dashboard payload; null when it is missing, newer than this build or empty. */
export function readPicks(data: Record<string, unknown> | null | undefined): StockPicks | null {
  const block = record(data?.picks);
  if (!block) return null;
  const version = finite(block.schema_version);
  if (version != null && version > PICKS_SCHEMA_VERSION) return null;
  const sessionDate = day(block.session_date);
  if (!sessionDate) return null;
  const seen = new Set<string>();
  const items = readList(block.items, sessionDate, seen, PICKS_SHOWN);
  const more = readList(block.more, sessionDate, seen, PICKS_MORE);
  return items.length > 0 ? { sessionDate, items, more } : null;
}

/** From here the multiple itself says something; below it the move is just larger than on a usual day. */
export const TELLING_MOVE_RATIO = 1.5;

/** Why the stock is on the list, in numbers the block really has. */
export function pickReason(pick: StockPick): CardMessage {
  if (pick.reason === 'move' && pick.moveRatio != null && pick.changePct) {
    if (pick.moveRatio < TELLING_MOVE_RATIO) return { key: pick.changePct > 0 ? 'picks.reason.largerRise' : 'picks.reason.largerFall' };
    return { key: pick.changePct > 0 ? 'picks.reason.moveUp' : 'picks.reason.moveDown', params: { ratio: pick.moveRatio } };
  }
  if (pick.reason === 'volume' && pick.volumeRatio != null) return { key: 'picks.reason.volume', params: { ratio: pick.volumeRatio } };
  return pick.marketCapRank != null ? { key: 'picks.reason.largest', params: { rank: pick.marketCapRank } } : { key: 'picks.reason.large' };
}

/** How many sets 「換一批」 goes through. */
export function pickPageCount(picks: StockPicks): number {
  return 1 + Math.ceil(picks.more.length / PICKS_SHOWN);
}

/** One set of at most 4: the engine's first choice, then the others; wraps around. */
export function pickPage(picks: StockPicks, page: number): StockPick[] {
  const at = page % pickPageCount(picks);
  return at === 0 ? picks.items : picks.more.slice((at - 1) * PICKS_SHOWN, at * PICKS_SHOWN);
}

export const PICKS_KEYS = [
  'picks.title', 'picks.notAdvice', 'picks.add', 'picks.added', 'picks.addAll', 'picks.others', 'picks.undo', 'picks.addedOne', 'picks.addedMany',
  'picks.reason.largerRise', 'picks.reason.largerFall', 'picks.reason.moveUp', 'picks.reason.moveDown', 'picks.reason.volume', 'picks.reason.largest', 'picks.reason.large',
] as const;
