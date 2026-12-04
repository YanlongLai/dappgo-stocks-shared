let mockEntitled = false;
let mockAllowed = true;
const mockEvents: [string, unknown][] = [];
import { createProPaywall } from './purchase-entry';
import { getReviewSession, resetReviewSession } from '../review/review-session';

const { closeProPaywall, openProPaywall, useProPaywallStore } = createProPaywall({
  isRevenueCatAllowed: () => mockAllowed,
  isProEntitledNow: () => mockEntitled,
  logEntryTap: (source) => { mockEvents.push(['pro_paywall_entry_tap', { source }]); },
});

beforeEach(() => { mockEntitled = false; mockAllowed = true; mockEvents.length = 0; useProPaywallStore.setState({ source: null }); resetReviewSession(); });

test('an entry opens the paywall, logs the tap and silences the rating prompt', () => {
  openProPaywall('valuation_hub');
  expect(useProPaywallStore.getState().source).toBe('valuation_hub');
  expect(mockEvents).toEqual([['pro_paywall_entry_tap', { source: 'valuation_hub' }]]);
  expect(getReviewSession().paywallShown).toBe(true);
  closeProPaywall();
  expect(useProPaywallStore.getState().source).toBeNull();
});

test('the paywall never opens for a subscriber or where RevenueCat is not allowed', () => {
  mockEntitled = true;
  openProPaywall('valuation_detail');
  mockEntitled = false; mockAllowed = false;
  openProPaywall('settings');
  expect(useProPaywallStore.getState().source).toBeNull();
  expect(mockEvents).toEqual([]);
  expect(getReviewSession().paywallShown).toBe(false);
});
