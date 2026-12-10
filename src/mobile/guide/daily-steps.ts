/**
 * 「今天 3 步」: a short reading list on the dashboard that resets every
 * market day. Pure model plus a small persisted controller; the app supplies
 * the steps, the market's time zone, its storage and its analytics.
 *
 * - The day is the market's calendar day (America/New_York for US and
 *   Options, Asia/Taipei for TW); a new day starts with nothing done.
 * - Not shown on days the market is closed (`isTradingDay`, default Mon–Fri;
 *   apps inject their holiday calendar).
 * - ✕ hides the card for the rest of that day only.
 * - No streaks: yesterday's progress is simply dropped.
 */
import type { KeyValueStorage } from '../storage/key-value-storage';

export type MarketTimeZone = 'America/New_York' | 'Asia/Taipei';

const HOUR = 3_600_000;

/** Day of month of the n-th Sunday (n >= 1) of a month, UTC calendar. */
function nthSunday(year: number, month: number, n: number): number {
  const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return 1 + ((7 - firstDow) % 7) + (n - 1) * 7;
}

/**
 * UTC offset in hours of a market time zone at an instant. New York follows
 * US daylight time (second Sunday of March 02:00 to first Sunday of November
 * 02:00 local); Taipei is UTC+8 all year. No Intl needed (Hermes-safe).
 */
export function marketUtcOffset(timeZone: MarketTimeZone, at: number): number {
  if (timeZone === 'Asia/Taipei') return 8;
  const year = new Date(at - 5 * HOUR).getUTCFullYear();
  const start = Date.UTC(year, 2, nthSunday(year, 2, 2), 7); // 02:00 EST = 07:00 UTC
  const end = Date.UTC(year, 10, nthSunday(year, 10, 1), 6); // 02:00 EDT = 06:00 UTC
  return at >= start && at < end ? -4 : -5;
}

/** The market's calendar day as 'YYYY-MM-DD'. */
export function marketDayKey(timeZone: MarketTimeZone, now: Date | number): string {
  const at = typeof now === 'number' ? now : now.getTime();
  const local = new Date(at + marketUtcOffset(timeZone, at) * HOUR);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`;
}

/**
 * Milliseconds from `now` to the market's next midnight (when the day key
 * changes). Handles a daylight-time switch earlier the same day.
 */
export function msUntilNextMarketDay(timeZone: MarketTimeZone, now: Date | number): number {
  const at = typeof now === 'number' ? now : now.getTime();
  const DAY = 24 * HOUR;
  const local = at + marketUtcOffset(timeZone, at) * HOUR;
  const nextLocal = Math.floor(local / DAY) * DAY + DAY;
  const guess = nextLocal - marketUtcOffset(timeZone, at) * HOUR;
  const next = nextLocal - marketUtcOffset(timeZone, guess) * HOUR;
  return Math.max(0, next - at);
}

/** Default trading-day rule: Monday to Friday (apps pass a holiday-aware one). */
export function isWeekdayKey(day: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return false;
  const dow = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return dow >= 1 && dow <= 5;
}

/** One day's progress. Stored as JSON by the controller. */
export interface DailyStepsState {
  day: string;
  /** Step ids done today, in the order they were done. */
  done: readonly string[];
  /** ✕ pressed today. */
  hidden: boolean;
  /** The card was shown today (the start event went out). */
  started: boolean;
}

/** Analytics, the same shape as GuideEvent (type + guide + step number / count). */
export type DailyStepsEvent =
  | { type: 'daily_steps_started'; guide: string; steps: number; day: string }
  | { type: 'daily_step_done'; guide: string; step: number; stepId: string; day: string }
  | { type: 'daily_steps_completed'; guide: string; steps: number; day: string }
  | { type: 'daily_steps_hidden'; guide: string; done: number; day: string };

export function emptyDailySteps(day: string): DailyStepsState {
  return { day, done: [], hidden: false, started: false };
}

/** Today's state: the stored one if it is today's, otherwise a fresh day. */
export function rollDailySteps(state: DailyStepsState | null | undefined, day: string): DailyStepsState {
  return state != null && state.day === day ? state : emptyDailySteps(day);
}

/** Read stored JSON; anything malformed reads as null (a fresh day). */
export function parseDailySteps(raw: string | null | undefined): DailyStepsState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<DailyStepsState> | null;
    if (!v || typeof v.day !== 'string' || !Array.isArray(v.done)) return null;
    return {
      day: v.day,
      done: v.done.filter((id): id is string => typeof id === 'string'),
      hidden: v.hidden === true,
      started: v.started === true,
    };
  } catch {
    return null;
  }
}

export interface DailyStepsView {
  /** Show the card at all (trading day, switch on, not hidden). */
  visible: boolean;
  /** Current step ids that are done, in step order. */
  done: string[];
  doneCount: number;
  total: number;
  /** Every current step done: the card folds to one line. */
  completed: boolean;
  /** First step not done yet. */
  next: string | null;
}

/**
 * What the card shows. `steps` is today's list (it may change: Pro swaps
 * step ③, an empty watchlist replaces step ②); only ids in it count.
 */
export function dailyStepsView(
  state: DailyStepsState,
  steps: readonly string[],
  opts: { enabled: boolean; tradingDay: boolean },
): DailyStepsView {
  const done = steps.filter((id) => state.done.includes(id));
  const completed = steps.length > 0 && done.length === steps.length;
  return {
    visible: opts.enabled && opts.tradingDay && !state.hidden && steps.length > 0,
    done,
    doneCount: done.length,
    total: steps.length,
    completed,
    next: steps.find((id) => !state.done.includes(id)) ?? null,
  };
}

type Result = { state: DailyStepsState; events: DailyStepsEvent[] };

/** First showing today: the start event, once per day. */
export function noteDailyStepsShown(state: DailyStepsState, guide: string, steps: readonly string[]): Result {
  if (state.started || state.hidden) return { state, events: [] };
  return { state: { ...state, started: true }, events: [{ type: 'daily_steps_started', guide, steps: steps.length, day: state.day }] };
}

/**
 * Mark a step done. Idempotent (a second call sends nothing); ignored for an
 * id not in `steps` and while hidden. The last step also sends 'completed'.
 */
export function markDailyStepDone(state: DailyStepsState, guide: string, steps: readonly string[], stepId: string): Result {
  const at = steps.indexOf(stepId);
  if (at < 0 || state.hidden || state.done.includes(stepId)) return { state, events: [] };
  const next = { ...state, done: [...state.done, stepId] };
  const events: DailyStepsEvent[] = [{ type: 'daily_step_done', guide, step: at + 1, stepId, day: state.day }];
  if (steps.every((id) => next.done.includes(id))) events.push({ type: 'daily_steps_completed', guide, steps: steps.length, day: state.day });
  return { state: next, events };
}

/** ✕: hide for the rest of today. Once per day. */
export function hideDailySteps(state: DailyStepsState, guide: string, steps: readonly string[]): Result {
  if (state.hidden) return { state, events: [] };
  const done = steps.filter((id) => state.done.includes(id)).length;
  return { state: { ...state, hidden: true }, events: [{ type: 'daily_steps_hidden', guide, done, day: state.day }] };
}

// ── Persisted controller ────────────────────────────────────────────────────

export interface DailyStepsConfig {
  /** Analytics id and storage key part, e.g. 'daily3'. */
  guide: string;
  timeZone: MarketTimeZone;
  storage: KeyValueStorage;
  /** Storage key (default `dappgo.dailySteps.<guide>`). */
  storageKey?: string;
  now?: () => number;
  isTradingDay?: (day: string) => boolean;
  onEvent?: (event: DailyStepsEvent) => void;
}

export interface DailyStepsSnapshot {
  state: DailyStepsState;
  tradingDay: boolean;
  /** False until the stored state has been read. */
  loaded: boolean;
}

export interface DailyStepsController {
  /** Read storage once (later calls return the same promise). */
  load(): Promise<void>;
  /** Today's snapshot; rolls to a new day when the market day changed. Stable between changes. */
  getSnapshot(): DailyStepsSnapshot;
  subscribe(listener: () => void): () => void;
  /** Re-check the day (call on focus / app foreground). */
  refresh(): void;
  /** Milliseconds until the market day changes (for a rollover timer). */
  msUntilNextDay(): number;
  shown(steps: readonly string[]): Promise<void>;
  markDone(steps: readonly string[], stepId: string): Promise<void>;
  hide(steps: readonly string[]): Promise<void>;
}

/**
 * One controller per app (create it once, outside render). Changes made
 * before storage is read wait for it, so a quick tick is never overwritten
 * by the stored state. Writes go out in order.
 */
export function createDailySteps(config: DailyStepsConfig): DailyStepsController {
  const now = config.now ?? Date.now;
  const tradingDayOf = config.isTradingDay ?? isWeekdayKey;
  const key = config.storageKey ?? `dappgo.dailySteps.${config.guide}`;
  const listeners = new Set<() => void>();
  const today = () => marketDayKey(config.timeZone, now());
  let state = emptyDailySteps(today());
  let loaded = false;
  let snapshot: DailyStepsSnapshot = { state, tradingDay: tradingDayOf(state.day), loaded };
  let loading: Promise<void> | null = null;
  let writes: Promise<unknown> = Promise.resolve();

  const publish = () => {
    snapshot = { state, tradingDay: tradingDayOf(state.day), loaded };
    for (const l of [...listeners]) l();
  };
  const roll = () => {
    const rolled = rollDailySteps(state, today());
    if (rolled !== state) { state = rolled; return true; }
    return false;
  };
  const save = (value: DailyStepsState) => {
    const json = JSON.stringify(value);
    writes = writes.then(() => config.storage.setItem(key, json)).catch(() => undefined);
    return writes.then(() => undefined);
  };
  const apply = async (fn: (s: DailyStepsState) => Result) => {
    await load();
    roll();
    const { state: next, events } = fn(state);
    if (next === state) { publish(); return; }
    state = next;
    publish();
    for (const e of events) config.onEvent?.(e);
    await save(next);
  };

  function load(): Promise<void> {
    if (!loading) {
      loading = (async () => {
        let stored: DailyStepsState | null = null;
        try { stored = parseDailySteps(await config.storage.getItem(key)); } catch { stored = null; }
        state = rollDailySteps(stored, today());
        loaded = true;
        publish();
      })();
    }
    return loading;
  }

  return {
    load,
    getSnapshot() {
      if (roll()) snapshot = { state, tradingDay: tradingDayOf(state.day), loaded };
      return snapshot;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    refresh() { if (roll()) publish(); },
    msUntilNextDay: () => msUntilNextMarketDay(config.timeZone, now()),
    shown: (steps) => apply((s) => noteDailyStepsShown(s, config.guide, steps)),
    markDone: (steps, stepId) => apply((s) => markDailyStepDone(s, config.guide, steps, stepId)),
    hide: (steps) => apply((s) => hideDailySteps(s, config.guide, steps)),
  };
}
