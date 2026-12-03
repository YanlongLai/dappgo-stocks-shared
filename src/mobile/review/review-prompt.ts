import { evaluateReviewEligibility, type ReviewEligibility } from './review-eligibility';
import {
  getReviewSession, markReviewPurchaseActivity, markReviewSessionContentView, resetReviewSession,
} from './review-session';
import type { createReviewPromptStore } from './review-store';

/** Delay after returning to a list, so the request lands on a settled screen. */
export const REVIEW_PROMPT_DELAY_MS = 1000;

export type ReviewPromptStore = ReturnType<typeof createReviewPromptStore>;

/**
 * What the rating prompt needs from the app. Everything is read at call time, so the app can
 * pass thin functions over its own modules (and tests can mock those modules as before).
 */
export interface ReviewPromptDeps {
  /** The app's persisted counters (createReviewPromptStore). */
  store: ReviewPromptStore;
  /** Current purchase flow status; anything but 'idle' suppresses the prompt (ad-free snapshot). */
  purchaseStatus(): string;
  /** True while the app is in the foreground (AppState 'active'). */
  isForeground(): boolean;
  /** True while an in-app modal is showing. */
  isModalOpen(): boolean;
  /** Native rating prompt availability and request (store-review wrapper). */
  isStoreReviewAvailable(): Promise<boolean>;
  requestStoreReview(): Promise<void>;
  /** Analytics event after a request is counted. */
  logRequested(requestCount: number, daysActive: number): void;
}

export interface ReviewPrompt {
  recordReviewAppOpen(now?: number): void;
  /** Call where a report or stock/ticker detail screen is viewed. */
  recordReviewContentView(): void;
  currentReviewEligibility(now?: number, modalOpen?: boolean): ReviewEligibility;
  /**
   * Requests the system rating prompt if every rule holds right now.
   * Counters are persisted before the native call so a crash cannot cause a repeat.
   */
  maybeRequestReview(opts?: { now?: number; modalOpen?: boolean }): Promise<boolean>;
  resetReviewPromptState(): void;
}

export function createReviewPrompt(deps: ReviewPromptDeps): ReviewPrompt {
  const { store } = deps;

  /** Run once the persisted counters are loaded, so early increments are not overwritten by hydration. */
  function afterHydration(run: () => void): void {
    const persist = store.persist;
    if (persist.hasHydrated()) run();
    else {
      const stop = persist.onFinishHydration(() => { stop(); run(); });
    }
  }

  function recordReviewAppOpen(now: number = Date.now()): void {
    afterHydration(() => store.getState().recordAppOpen(now));
  }

  function recordReviewContentView(): void {
    markReviewSessionContentView();
    afterHydration(() => store.getState().recordContentView());
  }

  function currentReviewEligibility(now: number = Date.now(), modalOpen = false): ReviewEligibility {
    const session = getReviewSession();
    const purchaseStatus = deps.purchaseStatus();
    if (purchaseStatus !== 'idle') markReviewPurchaseActivity(now);
    const { daysActive, contentViews, requestCount, lastRequestAt } = store.getState();
    return evaluateReviewEligibility({
      counters: { daysActive, contentViews, requestCount, lastRequestAt: lastRequestAt > 0 ? lastRequestAt : null },
      session: {
        errorShown: session.errorShown,
        lastFullscreenAdAt: session.lastFullscreenAdAt,
        purchaseStatus,
        lastPurchaseActivityAt: getReviewSession().lastPurchaseActivityAt,
        foreground: deps.isForeground(),
        modalOpen: modalOpen || deps.isModalOpen(),
        sessionContentViews: session.contentViews,
        paywallShown: session.paywallShown,
      },
      now,
    });
  }

  async function maybeRequestReview(opts: { now?: number; modalOpen?: boolean } = {}): Promise<boolean> {
    const now = opts.now ?? Date.now();
    if (!currentReviewEligibility(now, opts.modalOpen).eligible) return false;
    if (!(await deps.isStoreReviewAvailable())) return false;
    // The native check is async; the world may have changed.
    if (!currentReviewEligibility(opts.now ?? Date.now(), opts.modalOpen).eligible) return false;
    store.getState().recordRequest(now);
    const { requestCount, daysActive } = store.getState();
    deps.logRequested(requestCount, daysActive);
    try {
      await deps.requestStoreReview();
    } catch {
      // The system decides whether to show anything; failures are not actionable.
    }
    return true;
  }

  function resetReviewPromptState(): void {
    store.getState().reset();
    resetReviewSession();
  }

  return { recordReviewAppOpen, recordReviewContentView, currentReviewEligibility, maybeRequestReview, resetReviewPromptState };
}
