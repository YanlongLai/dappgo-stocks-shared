/**
 * Pure eligibility rules for the system in-app rating prompt.
 * No I/O, no clock reads: callers pass counters, timestamps and session flags.
 */

export const REVIEW_RULES = {
  minActiveDays: 3,
  minContentViews: 5,
  /** Repeated feature use: a second way in for people who read a lot in fewer days. */
  heavyUseMinActiveDays: 2,
  heavyUseMinContentViews: 12,
  /** Reports / stock details read in this session before we ask: the ask follows real use today. */
  minSessionContentViews: 2,
  minDaysBetweenRequests: 120,
  maxRequests: 3,
  /** Quiet period after a full-screen ad or purchase/restore activity. */
  quietWindowMs: 60_000,
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export type ReviewCounters = {
  /** Distinct local calendar days on which the app was opened. */
  daysActive: number;
  /** Report / stock-detail views across the install lifetime. */
  contentViews: number;
  requestCount: number;
  /** Epoch ms of the last requestReview() call, null if never. */
  lastRequestAt: number | null;
};

export type ReviewSessionFlags = {
  /** An error boundary, offline/stale banner or failed load appeared this session. */
  errorShown: boolean;
  /** Epoch ms when a full-screen ad last opened this session. */
  lastFullscreenAdAt: number | null;
  /** Ad-free purchase status: anything but 'idle' is a purchase/restore in flight. */
  purchaseStatus: string;
  /** Epoch ms of the last non-idle purchase status this session. */
  lastPurchaseActivityAt: number | null;
  foreground: boolean;
  /** An app modal or a modal route is on screen. */
  modalOpen: boolean;
  /** Reports / stock details viewed since this process started. */
  sessionContentViews: number;
  /** The Remove Ads purchase sheet was opened this session. */
  paywallShown: boolean;
};

export type ReviewIneligibleReason =
  | 'max_requests'
  | 'cooldown'
  | 'active_days'
  | 'content_views'
  | 'session_engagement'
  | 'session_error'
  | 'paywall_shown'
  | 'recent_fullscreen_ad'
  | 'purchase_flow'
  | 'background'
  | 'modal_open';

export type ReviewEligibility =
  | { eligible: true; reason: 'eligible' }
  | { eligible: false; reason: ReviewIneligibleReason };

export type ReviewEligibilityInput = {
  counters: ReviewCounters;
  session: ReviewSessionFlags;
  now: number;
};

const no = (reason: ReviewIneligibleReason): ReviewEligibility => ({ eligible: false, reason });

function within(now: number, then: number | null, windowMs: number): boolean {
  // A timestamp in the future (clock change) counts as recent: fail closed.
  return then !== null && now - then < windowMs;
}

export function evaluateReviewEligibility({ counters, session, now }: ReviewEligibilityInput): ReviewEligibility {
  const { daysActive, contentViews, requestCount, lastRequestAt } = counters;
  if (requestCount >= REVIEW_RULES.maxRequests) return no('max_requests');
  if (within(now, lastRequestAt, REVIEW_RULES.minDaysBetweenRequests * DAY_MS)) return no('cooldown');
  const heavyUse =
    daysActive >= REVIEW_RULES.heavyUseMinActiveDays && contentViews >= REVIEW_RULES.heavyUseMinContentViews;
  if (!heavyUse) {
    if (daysActive < REVIEW_RULES.minActiveDays) return no('active_days');
    if (contentViews < REVIEW_RULES.minContentViews) return no('content_views');
  }
  if (session.sessionContentViews < REVIEW_RULES.minSessionContentViews) return no('session_engagement');
  if (session.errorShown) return no('session_error');
  // Someone who was just shown a price is not asked for a rating in the same session.
  if (session.paywallShown) return no('paywall_shown');
  if (within(now, session.lastFullscreenAdAt, REVIEW_RULES.quietWindowMs)) return no('recent_fullscreen_ad');
  if (session.purchaseStatus !== 'idle' || within(now, session.lastPurchaseActivityAt, REVIEW_RULES.quietWindowMs)) {
    return no('purchase_flow');
  }
  if (!session.foreground) return no('background');
  if (session.modalOpen) return no('modal_open');
  return { eligible: true, reason: 'eligible' };
}

/** Local calendar day key, e.g. "2026-11-09". */
export function localDayKey(now: number): string {
  const d = new Date(now);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}
