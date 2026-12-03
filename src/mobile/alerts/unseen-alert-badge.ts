export interface SeenTrigger { alert: { id: string }; triggeredAt: string }

/**
 * Settings-tab badge: distinct alerts that triggered after the user last opened
 * Settings. Repeat triggers of one alert count once; the badge clears on visit.
 */
export function unseenAlertBadge(history: readonly SeenTrigger[], lastSeenAt: string | null): string | undefined {
  const since = lastSeenAt ? Date.parse(lastSeenAt) : Number.NEGATIVE_INFINITY;
  const unseen = new Set<string>();
  for (const trigger of history) {
    const at = Date.parse(trigger.triggeredAt);
    if (Number.isFinite(at) && at > since) unseen.add(trigger.alert.id);
  }
  if (unseen.size === 0) return undefined;
  return unseen.size > 99 ? '99+' : String(unseen.size);
}
