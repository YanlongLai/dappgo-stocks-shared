import {
  evaluateReviewEligibility, localDayKey, REVIEW_RULES, type ReviewEligibilityInput,
} from './review-eligibility';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 10, 20, 12, 0, 0).getTime();

function input(over: { counters?: Partial<ReviewEligibilityInput['counters']>; session?: Partial<ReviewEligibilityInput['session']> } = {}): ReviewEligibilityInput {
  return {
    now: NOW,
    counters: { daysActive: 3, contentViews: 5, requestCount: 0, lastRequestAt: null, ...over.counters },
    session: {
      errorShown: false, lastFullscreenAdAt: null, purchaseStatus: 'idle',
      lastPurchaseActivityAt: null, foreground: true, modalOpen: false,
      sessionContentViews: 2, paywallShown: false, ...over.session,
    },
  };
}

describe('evaluateReviewEligibility', () => {
  it('is eligible at exactly the thresholds', () => {
    expect(evaluateReviewEligibility(input())).toEqual({ eligible: true, reason: 'eligible' });
  });

  it('needs at least 3 distinct active days', () => {
    expect(evaluateReviewEligibility(input({ counters: { daysActive: 2 } })).reason).toBe('active_days');
  });

  it('needs at least 5 content views', () => {
    expect(evaluateReviewEligibility(input({ counters: { contentViews: 4 } })).reason).toBe('content_views');
  });

  it('lets a heavy reader in after 2 days and 12 views, but not after 1 day', () => {
    expect(evaluateReviewEligibility(input({ counters: { daysActive: 2, contentViews: 12 } })).eligible).toBe(true);
    expect(evaluateReviewEligibility(input({ counters: { daysActive: 2, contentViews: 11 } })).reason).toBe('active_days');
    expect(evaluateReviewEligibility(input({ counters: { daysActive: 1, contentViews: 50 } })).reason).toBe('active_days');
  });

  it('needs 2 content views in this session, so the ask follows real use today', () => {
    expect(evaluateReviewEligibility(input({ session: { sessionContentViews: 1 } })).reason).toBe('session_engagement');
  });

  it('is blocked for the rest of the session once the purchase sheet was shown', () => {
    expect(evaluateReviewEligibility(input({ session: { paywallShown: true } })).reason).toBe('paywall_shown');
  });

  it('is blocked by an error state in this session', () => {
    expect(evaluateReviewEligibility(input({ session: { errorShown: true } })).reason).toBe('session_error');
  });

  it('is blocked for 60 s after a full-screen ad, then allowed', () => {
    expect(evaluateReviewEligibility(input({ session: { lastFullscreenAdAt: NOW - 59_999 } })).reason).toBe('recent_fullscreen_ad');
    expect(evaluateReviewEligibility(input({ session: { lastFullscreenAdAt: NOW - 60_000 } })).eligible).toBe(true);
  });

  it('is blocked while a purchase or restore is not idle', () => {
    for (const purchaseStatus of ['purchasing', 'restoring', 'pending', 'failed']) {
      expect(evaluateReviewEligibility(input({ session: { purchaseStatus } })).reason).toBe('purchase_flow');
    }
  });

  it('is blocked for 60 s after purchase activity ended', () => {
    expect(evaluateReviewEligibility(input({ session: { lastPurchaseActivityAt: NOW - 30_000 } })).reason).toBe('purchase_flow');
    expect(evaluateReviewEligibility(input({ session: { lastPurchaseActivityAt: NOW - 61_000 } })).eligible).toBe(true);
  });

  it('requires foreground and no modal', () => {
    expect(evaluateReviewEligibility(input({ session: { foreground: false } })).reason).toBe('background');
    expect(evaluateReviewEligibility(input({ session: { modalOpen: true } })).reason).toBe('modal_open');
  });

  it('allows at most 3 requests per install', () => {
    const old = NOW - 1000 * DAY;
    expect(evaluateReviewEligibility(input({ counters: { requestCount: 2, lastRequestAt: old } })).eligible).toBe(true);
    expect(evaluateReviewEligibility(input({ counters: { requestCount: 3, lastRequestAt: old } })).reason).toBe('max_requests');
  });

  it('requires 120 days since the last request', () => {
    const at = (days: number) => input({ counters: { requestCount: 1, lastRequestAt: NOW - days * DAY } });
    expect(evaluateReviewEligibility(at(119)).reason).toBe('cooldown');
    expect(evaluateReviewEligibility(at(REVIEW_RULES.minDaysBetweenRequests)).eligible).toBe(true);
  });

  it('fails closed when the last request is in the future (clock change)', () => {
    expect(evaluateReviewEligibility(input({ counters: { requestCount: 1, lastRequestAt: NOW + DAY } })).reason).toBe('cooldown');
  });
});

describe('localDayKey', () => {
  it('formats the local calendar day with zero padding', () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
    expect(localDayKey(new Date(2026, 10, 9, 0, 1).getTime())).toBe('2026-11-09');
  });
});
