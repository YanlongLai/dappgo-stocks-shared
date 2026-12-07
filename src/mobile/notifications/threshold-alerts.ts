/**
 * Threshold alerts, shared by every app: "tell me when this number goes above / below X".
 *
 * The engine does not know what the number is. Each app says how to read it from its latest data
 * (`read`): a stock's last close (US / TW / Options price alerts), an option contract's bid
 * (Options credit alerts), a score, a counter. One engine gives all of them the same rules:
 *   - a crossed alert notifies once, and a still-crossed alert repeats only after the cooldown;
 *   - the "already notified" claim is saved before the notification is sent, so a crash, a
 *     foreground refresh and a background task can never announce the same alert twice;
 *   - never prompts for permission.
 */
import { ALERT_COOLDOWN_MS, dueTriggers, historyEntries, lastTriggerTimes } from '../alerts/alert-cooldown';

export type ThresholdDirection = 'above' | 'below';
export interface ThresholdAlert { id: string; enabled: boolean; direction: ThresholdDirection; threshold: number }
export interface ThresholdTrigger<A extends ThresholdAlert = ThresholdAlert> { alert: A; value: number; triggeredAt: string }

/** above: value >= threshold. below: value <= threshold. No de-duplication here. */
export function isCrossed(direction: ThresholdDirection, value: number, threshold: number): boolean {
  return direction === 'above' ? value >= threshold : value <= threshold;
}

/** Enabled alerts whose value has crossed the threshold right now. */
export function crossedAlerts<A extends ThresholdAlert>(
  alerts: readonly A[], read: (alert: A) => number | null | undefined, now: Date = new Date(),
): ThresholdTrigger<A>[] {
  const at = now.toISOString();
  const out: ThresholdTrigger<A>[] = [];
  for (const alert of alerts) {
    if (!alert.enabled) continue;
    const value = read(alert);
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    if (isCrossed(alert.direction, value, alert.threshold)) out.push({ alert, value, triggeredAt: at });
  }
  return out;
}

type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };

export type ThresholdAlertRunnerDeps<A extends ThresholdAlert, Snapshot> = {
  storage: () => Storage;
  /** Where the "last notified" claims are kept (one key per app and alert kind). */
  storageKey: string;
  /** Wait for persisted alerts / preferences (a headless background launch starts cold). */
  hydrate?: () => Promise<void>;
  alerts: () => readonly A[];
  /** Earlier triggers kept by the app (for the in-app history and as a backup for the claims). */
  history: () => ReadonlyArray<{ alert: { id: string }; triggeredAt: string }>;
  /** The number an alert watches, from the latest data; null when the data no longer has it. */
  read: (alert: A, snapshot: Snapshot) => number | null | undefined;
  /** False when the user switched this alert kind off or the OS permission is not granted. */
  canNotify: () => boolean | Promise<boolean>;
  /** Save new triggers in the app's history. */
  record: (triggers: ThresholdTrigger<A>[]) => void;
  /** Send one notification (best effort). */
  notify: (trigger: ThresholdTrigger<A>) => Promise<unknown> | unknown;
  cooldownMs?: number;
  now?: () => number;
};

type SavedClaims = { lastNotified?: unknown; date?: unknown; alertIds?: unknown };

export function createThresholdAlertRunner<A extends ThresholdAlert, Snapshot>(deps: ThresholdAlertRunnerDeps<A, Snapshot>) {
  const now = deps.now ?? Date.now;
  // Foreground refreshes and the headless task can overlap in one JS runtime: serialize the
  // read / claim / notify sequence. A failed check must not block the next one.
  let queue: Promise<unknown> = Promise.resolve();

  async function run(snapshot: Snapshot): Promise<number> {
    await deps.hydrate?.();
    if (!(await deps.canNotify())) return 0;
    const alerts = deps.alerts();
    if (!alerts.some((alert) => alert.enabled)) return 0;
    const at = now();
    const crossed = crossedAlerts(alerts, (alert) => deps.read(alert, snapshot), new Date(at));
    if (crossed.length === 0) return 0;

    const raw = await deps.storage().getItem(deps.storageKey);
    let saved: SavedClaims = {};
    try { saved = raw ? JSON.parse(raw) ?? {} : {}; } catch { /* malformed: recover from the history */ }
    const savedEntries: Array<[string, string]> = [];
    if (saved.lastNotified && typeof saved.lastNotified === 'object') {
      for (const [id, iso] of Object.entries(saved.lastNotified as Record<string, unknown>)) {
        if (typeof iso === 'string') savedEntries.push([id, iso]);
      }
    } else if (typeof saved.date === 'string' && Array.isArray(saved.alertIds)) {
      // Legacy once-a-day claim: treat as notified at that day's start.
      for (const id of saved.alertIds) if (typeof id === 'string') savedEntries.push([id, `${saved.date}T00:00:00Z`]);
    }
    const last = lastTriggerTimes(savedEntries, historyEntries(deps.history()));
    const fresh = dueTriggers(crossed, last, at, deps.cooldownMs ?? ALERT_COOLDOWN_MS);

    const activeIds = new Set(alerts.map((alert) => alert.id));
    const lastNotified: Record<string, string> = {};
    for (const [id, time] of last) if (activeIds.has(id)) lastNotified[id] = new Date(time).toISOString();
    for (const trigger of fresh) lastNotified[trigger.alert.id] = trigger.triggeredAt;
    // Save the claim BEFORE notifying so a crash cannot announce the same alert twice.
    const next = JSON.stringify({ lastNotified });
    if (raw !== next) await deps.storage().setItem(deps.storageKey, next);
    if (fresh.length === 0) return 0;

    deps.record(fresh);
    for (const trigger of fresh) {
      try { await deps.notify(trigger); } catch { /* delivery is best effort; the in-app history still shows it */ }
    }
    return fresh.length;
  }

  /** Check the latest data; returns how many alerts were newly announced. Never throws into the caller's refresh. */
  function evaluate(snapshot: Snapshot): Promise<number> {
    const evaluation = queue.then(() => run(snapshot));
    queue = evaluation.catch(() => undefined);
    return evaluation;
  }

  return { evaluate };
}

/** How many alerts one item (a stock, a contract) may have. */
export const MAX_ALERTS_PER_ITEM = 3;
export const MAX_TRIGGER_HISTORY = 20;

/** Pure list operations behind every app's alert store (zustand or any other). */
export const alertList = {
  /** Null when `key` already has `max` alerts. */
  add<A extends { id: string; createdAt: string }>(
    alerts: readonly A[], draft: Omit<A, 'id' | 'createdAt'>, sameItem: (alert: A) => boolean,
    max: number = MAX_ALERTS_PER_ITEM, now: number = Date.now(), random: () => number = Math.random,
  ): A[] | null {
    if (alerts.filter(sameItem).length >= max) return null;
    const id = `${now.toString(36)}-${random().toString(36).slice(2, 8)}`;
    return [...alerts, { ...draft, id, createdAt: new Date(now).toISOString() } as A];
  },
  remove<A extends { id: string }>(alerts: readonly A[], id: string): A[] { return alerts.filter((alert) => alert.id !== id); },
  toggle<A extends { id: string; enabled: boolean }>(alerts: readonly A[], id: string): A[] {
    return alerts.map((alert) => (alert.id === id ? { ...alert, enabled: !alert.enabled } : alert));
  },
  recordTriggers<T>(history: readonly T[], triggers: readonly T[], max: number = MAX_TRIGGER_HISTORY): T[] {
    return triggers.length === 0 ? [...history] : [...triggers, ...history].slice(0, max);
  },
};
