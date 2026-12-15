/**
 * Days on which 「今天 3 步」 was finished. Kept apart from the steps
 * themselves: its own storage key, so progress stored by 2.0.8 still loads,
 * and going back to the old card (or the old app) loses nothing.
 *
 * It only ever rewards:
 * - `total` counts finished days and never goes down.
 * - `run` counts them in a row. Days the market is closed are skipped, not
 *   missed. After a missed trading day the card goes back to saying the total
 *   (`streakView`); nothing is lost and nothing says so.
 */
import type { CardMessage } from '../i18n/card-text';
import type { KeyValueStorage } from '../storage/key-value-storage';
import { isWeekdayKey } from './daily-steps';

export interface DailyStreakState {
  /** The last finished market day, 'YYYY-MM-DD'; null before the first. */
  last: string | null;
  run: number;
  total: number;
  /** The user folded the card to a bar. Stays until they open it again. */
  collapsed: boolean;
}

export const EMPTY_STREAK: DailyStreakState = { last: null, run: 0, total: 0, collapsed: false };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
/** A longer break is a missed day without looking at the calendar. */
const MAX_GAP_DAYS = 31;

/** Stored JSON, or a fresh state for anything malformed (also nothing stored: an update from 2.0.8). */
export function parseDailyStreak(raw: string | null | undefined): DailyStreakState {
  if (!raw) return EMPTY_STREAK;
  try {
    const v = JSON.parse(raw) as Partial<DailyStreakState> | null;
    if (!v || typeof v !== 'object') return EMPTY_STREAK;
    const collapsed = v.collapsed === true;
    const count = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0);
    const last = typeof v.last === 'string' && DAY.test(v.last) && Number.isFinite(Date.parse(v.last)) ? v.last : null;
    const run = count(v.run);
    if (!last || run === 0) return { ...EMPTY_STREAK, total: count(v.total), collapsed };
    return { last, run, total: Math.max(run, count(v.total)), collapsed };
  } catch {
    return EMPTY_STREAK;
  }
}

/** True when a day the market was open lies strictly between the two days. */
function missedBetween(from: string, to: string, isTradingDay: (day: string) => boolean): boolean {
  const start = Date.parse(from);
  const gap = Math.round((Date.parse(to) - start) / DAY_MS);
  if (gap > MAX_GAP_DAYS) return true;
  for (let i = 1; i < gap; i += 1) if (isTradingDay(new Date(start + i * DAY_MS).toISOString().slice(0, 10))) return true;
  return false;
}

/** Today's steps are all done. The same day twice, or a clock set back, changes nothing. */
export function completeStreakDay(state: DailyStreakState, day: string, isTradingDay: (day: string) => boolean = isWeekdayKey): DailyStreakState {
  if (!DAY.test(day) || (state.last != null && day <= state.last)) return state;
  const run = state.last != null && !missedBetween(state.last, day, isTradingDay) ? state.run + 1 : 1;
  return { ...state, last: day, run, total: state.total + 1 };
}

export interface DailyStreakView {
  /** Finished days in a row up to now; 0 after a missed trading day. */
  run: number;
  total: number;
}

export function streakView(state: DailyStreakState, day: string, isTradingDay: (day: string) => boolean = isWeekdayKey): DailyStreakView {
  const alive = state.last != null && (day <= state.last || !missedBetween(state.last, day, isTradingDay));
  return { run: alive ? state.run : 0, total: state.total };
}

/** 「連續 5 天」 from two days in a row, otherwise 「已完成 12 天」; null before the first finished day. */
export function streakMessage(view: DailyStreakView): CardMessage | null {
  if (view.run >= 2) return { key: 'dailySteps.streak', params: { days: view.run } };
  return view.total > 0 ? { key: 'dailySteps.total', params: { days: view.total } } : null;
}

export interface DailyStreakConfig {
  /** The same id as the steps' controller, e.g. 'daily3'. */
  guide: string;
  storage: KeyValueStorage;
  /** Storage key (default `dappgo.dailyStreak.<guide>`). */
  storageKey?: string;
  /** The app's holiday calendar, the same as the steps' controller (default Monday to Friday). */
  isTradingDay?: (day: string) => boolean;
}

export interface DailyStreakController {
  load(): Promise<void>;
  getSnapshot(): { state: DailyStreakState; loaded: boolean };
  subscribe(listener: () => void): () => void;
  view(day: string): DailyStreakView;
  /** Today's steps are done. Safe to call on every render of a finished card. */
  complete(day: string): Promise<void>;
  setCollapsed(collapsed: boolean): Promise<void>;
  /** 「刪除我的資料」: forget everything, also in storage. */
  clear(): Promise<void>;
}

/** One controller per app, next to `createDailySteps`. Changes made before storage is read wait for it. */
export function createDailyStreak(config: DailyStreakConfig): DailyStreakController {
  const key = config.storageKey ?? `dappgo.dailyStreak.${config.guide}`;
  const isTradingDay = config.isTradingDay ?? isWeekdayKey;
  const listeners = new Set<() => void>();
  let snapshot: { state: DailyStreakState; loaded: boolean } = { state: EMPTY_STREAK, loaded: false };
  let loading: Promise<void> | null = null;
  let writes: Promise<unknown> = Promise.resolve();

  const publish = (state: DailyStreakState) => {
    snapshot = { state, loaded: true };
    for (const l of [...listeners]) l();
  };
  const queue = (write: () => unknown) => {
    writes = writes.then(write).catch(() => undefined);
    return writes.then(() => undefined);
  };
  const load = () => {
    loading ??= (async () => {
      let raw: string | null = null;
      try { raw = await config.storage.getItem(key); } catch { raw = null; }
      publish(parseDailyStreak(raw));
    })();
    return loading;
  };
  const apply = async (change: (state: DailyStreakState) => DailyStreakState) => {
    await load();
    const next = change(snapshot.state);
    if (next === snapshot.state) return;
    publish(next);
    await queue(() => config.storage.setItem(key, JSON.stringify(next)));
  };
  return {
    load,
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    view: (day) => streakView(snapshot.state, day, isTradingDay),
    complete: (day) => apply((s) => completeStreakDay(s, day, isTradingDay)),
    setCollapsed: (collapsed) => apply((s) => (s.collapsed === collapsed ? s : { ...s, collapsed })),
    async clear() {
      await load();
      publish(EMPTY_STREAK);
      await queue(() => config.storage.removeItem(key));
    },
  };
}

export const DAILY_PROGRESS_KEYS = [
  'dailySteps.title', 'dailySteps.left', 'dailySteps.progress', 'dailySteps.minutes', 'dailySteps.allDone', 'dailySteps.tomorrow', 'dailySteps.finished',
  'dailySteps.stepDone', 'dailySteps.collapse', 'dailySteps.expand', 'dailySteps.streak', 'dailySteps.total',
] as const;
