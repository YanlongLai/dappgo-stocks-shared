/** A still-crossed alert may notify again after this long. */
export const ALERT_COOLDOWN_MS = 60 * 60 * 1000;

export interface AlertTriggerLike { alert: { id: string }; triggeredAt: string }

/** Latest trigger time per alert id from any number of sources (ms since epoch). */
export function lastTriggerTimes(...sources: Array<Iterable<[string, string]>>): Map<string, number> {
  const latest = new Map<string, number>();
  for (const source of sources) {
    for (const [id, iso] of source) {
      const at = Date.parse(iso);
      if (Number.isFinite(at) && at > (latest.get(id) ?? Number.NEGATIVE_INFINITY)) latest.set(id, at);
    }
  }
  return latest;
}

/** Crossed alerts whose last trigger is older than the cooldown (or that never triggered). */
export function dueTriggers<T extends AlertTriggerLike>(crossed: readonly T[], last: Map<string, number>, now = Date.now(), cooldownMs = ALERT_COOLDOWN_MS): T[] {
  return crossed.filter((trigger) => now - (last.get(trigger.alert.id) ?? Number.NEGATIVE_INFINITY) >= cooldownMs);
}

export function historyEntries(history: readonly AlertTriggerLike[]): Array<[string, string]> {
  return history.map((h) => [h.alert.id, h.triggeredAt]);
}
