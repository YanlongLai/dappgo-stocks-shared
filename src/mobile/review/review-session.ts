/** In-memory, per-process signals that suppress the rating prompt. Never persisted. */

type Session = {
  errorShown: boolean;
  lastFullscreenAdAt: number | null;
  lastPurchaseActivityAt: number | null;
  contentViews: number;
  paywallShown: boolean;
};

const fresh = (): Session => ({
  errorShown: false, lastFullscreenAdAt: null, lastPurchaseActivityAt: null, contentViews: 0, paywallShown: false,
});

let session: Session = fresh();

export function markReviewSessionError(): void {
  session.errorShown = true;
}

export function markReviewFullscreenAd(now: number = Date.now()): void {
  session.lastFullscreenAdAt = now;
}

export function markReviewPurchaseActivity(now: number = Date.now()): void {
  session.lastPurchaseActivityAt = now;
}

export function markReviewSessionContentView(): void {
  session.contentViews += 1;
}

export function markReviewPaywallShown(): void {
  session.paywallShown = true;
}

export function getReviewSession(): Readonly<Session> {
  return session;
}

export function resetReviewSession(): void {
  session = fresh();
}
