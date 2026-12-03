/** Pure show/dismiss rules for the "More DappGo apps" dashboard card. */
export const CROSSPROMO_MIN_ACTIVE_DAYS = 3;
export const CROSSPROMO_SNOOZE_MS = 90 * 24 * 60 * 60 * 1000;

export interface CrossPromoInputs {
  /** Distinct local days the app was opened; 3 means the third active day. */
  daysActive: number;
  /** Epoch ms of the last dismissal, 0 when never dismissed. */
  dismissedAt: number;
  now: number;
}

export function shouldShowCrossPromo({ daysActive, dismissedAt, now }: CrossPromoInputs): boolean {
  if (!(daysActive >= CROSSPROMO_MIN_ACTIVE_DAYS)) return false;
  if (dismissedAt > 0 && now - dismissedAt < CROSSPROMO_SNOOZE_MS) return false;
  return true;
}
