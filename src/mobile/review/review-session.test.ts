import {
  getReviewSession, markReviewFullscreenAd, markReviewPaywallShown, markReviewPurchaseActivity,
  markReviewSessionContentView, markReviewSessionError, resetReviewSession,
} from './review-session';

beforeEach(() => resetReviewSession());

it('starts empty', () => {
  expect(getReviewSession()).toEqual({
    errorShown: false, lastFullscreenAdAt: null, lastPurchaseActivityAt: null, contentViews: 0, paywallShown: false,
  });
});

it('records each signal', () => {
  markReviewSessionError();
  markReviewFullscreenAd(1000);
  markReviewPurchaseActivity(2000);
  markReviewSessionContentView();
  markReviewSessionContentView();
  markReviewPaywallShown();
  expect(getReviewSession()).toEqual({
    errorShown: true, lastFullscreenAdAt: 1000, lastPurchaseActivityAt: 2000, contentViews: 2, paywallShown: true,
  });
});

it('reset starts a fresh session', () => {
  markReviewSessionError();
  resetReviewSession();
  expect(getReviewSession().errorShown).toBe(false);
});
