/**
 * A short full-screen "ad coming up" notice shown right before a timed
 * interstitial, so a full-screen ad never appears unannounced. The notice also
 * blocks touches, so no tap made during it lands on the ad.
 */
export const AD_NOTICE_MS = 1_500;

type NoticeTarget = {
  showIfEligible: () => Promise<boolean>;
  /** Only native controllers can say whether an ad is loaded; without it no notice is shown. */
  isReadyToShow?: () => boolean;
};

const listeners = new Set<() => void>();
let visible = false;

function setVisible(next: boolean): void {
  if (visible === next) return;
  visible = next;
  listeners.forEach((listener) => listener());
}

export function isAdNoticeVisible(): boolean {
  return visible;
}

export function subscribeAdNotice(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

/**
 * Shows the notice only when an ad is ready, waits, then asks the controller to
 * show. The controller re-checks every gate (entitlement, consent, cooldown,
 * foreground), so a notice is never followed by an ad that is not allowed.
 */
export async function showWithAdNotice(target: NoticeTarget, wait: (ms: number) => Promise<void> = sleep): Promise<boolean> {
  if (visible || target.isReadyToShow?.() !== true) return false;
  setVisible(true);
  try {
    await wait(AD_NOTICE_MS);
  } finally {
    setVisible(false);
  }
  return target.showIfEligible();
}
