import { changesSince, forYou, rollMarks, topViewed, type ForYouItem, type MarksHistory, type PersonalizationState, type StockMark } from './model';

/** AsyncStorage-shaped store; injected so this stays testable and platform-free. */
export interface MarksStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

/**
 * 今日提醒: roll today's marks for favorites + often-viewed stocks into the
 * stored two-day history, then list what changed (favorites first). Storage
 * errors are best effort: a broken read starts a new history.
 */
export async function refreshForYou({ storage, key, date, state, favorites, markOf, viewedLimit = 20, limit = 99 }: {
  storage: MarksStorage;
  key: string;
  date: string;
  state: PersonalizationState;
  favorites: ReadonlySet<string>;
  markOf: (symbol: string) => StockMark | null;
  viewedLimit?: number;
  limit?: number;
}): Promise<ForYouItem[]> {
  const watched = new Set([...favorites, ...topViewed(state, viewedLimit)]);
  const marks: Record<string, StockMark> = {};
  for (const symbol of watched) {
    const m = markOf(symbol);
    if (m) marks[symbol] = m;
  }
  let history: MarksHistory | null = null;
  try {
    history = JSON.parse((await storage.getItem(key)) ?? 'null') as MarksHistory | null;
  } catch {
    history = null;
  }
  const next = rollMarks(history, date, marks);
  try {
    await storage.setItem(key, JSON.stringify(next));
  } catch {
    /* best effort */
  }
  return forYou(state, changesSince(next), favorites, limit);
}
