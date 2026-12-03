export interface TimedTrigger { alert: { id: string }; triggeredAt: string }

/** Keep only the most recent trigger of each alert, newest first. */
export function latestTriggers<T extends TimedTrigger>(history: readonly T[]): T[] {
  const latest = new Map<string, T>();
  for (const trigger of history) {
    const seen = latest.get(trigger.alert.id);
    if (!seen || Date.parse(trigger.triggeredAt) > Date.parse(seen.triggeredAt)) latest.set(trigger.alert.id, trigger);
  }
  return [...latest.values()].sort((a, b) => Date.parse(b.triggeredAt) - Date.parse(a.triggeredAt));
}

/** Translation key and count for how long ago an alert triggered. */
export function triggerAge(triggeredAt: string, now = Date.now()): { key: 'alerts.ago.justNow' | 'alerts.ago.minutes' | 'alerts.ago.hours' | 'alerts.ago.days'; n: number } {
  const minutes = Math.max(0, Math.floor((now - Date.parse(triggeredAt)) / 60_000));
  if (!Number.isFinite(minutes) || minutes < 1) return { key: 'alerts.ago.justNow', n: 0 };
  if (minutes < 60) return { key: 'alerts.ago.minutes', n: minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { key: 'alerts.ago.hours', n: hours };
  return { key: 'alerts.ago.days', n: Math.floor(hours / 24) };
}
