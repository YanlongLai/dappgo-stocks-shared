let mockEntitled = false;
const mockEvents: [string, unknown][] = [];
import { createAdFreeSheet } from './purchase-entry';
import { getReviewSession, resetReviewSession } from '../review/review-session';

let mockPro = false;
let mockAllowed = true;
const { closeAdFreeSheet, openAdFreeSheet, useAdFreeSheetStore } = createAdFreeSheet({
  isRevenueCatAllowed: () => mockAllowed,
  isAdFreeEntitledNow: () => mockEntitled,
  isProEntitledNow: () => mockPro,
  logEntryTap: (source) => { mockEvents.push(['adfree_entry_tap', { source }]); },
});

beforeEach(() => { mockEntitled = false; mockPro = false; mockAllowed = true; mockEvents.length = 0; useAdFreeSheetStore.setState({ source: null, nudgeVisible: false }); });

test.each(['settings', 'banner', 'ai_summary', 'interstitial'] as const)('%s opens the sheet and logs the entry tap', (source) => {
  openAdFreeSheet(source);
  expect(useAdFreeSheetStore.getState().source).toBe(source);
  expect(mockEvents).toEqual([['adfree_entry_tap', { source }]]);
  closeAdFreeSheet();
  expect(useAdFreeSheetStore.getState().source).toBeNull();
});
test('opening the purchase sheet silences the rating prompt for the session', () => {
  resetReviewSession();
  openAdFreeSheet('settings');
  expect(getReviewSession().paywallShown).toBe(true);
});
test('no entry opens the sheet for an entitled user', () => {
  mockEntitled = true;
  resetReviewSession();
  openAdFreeSheet('banner');
  expect(getReviewSession().paywallShown).toBe(false);
  expect(useAdFreeSheetStore.getState().source).toBeNull();
  expect(mockEvents).toEqual([]);
});
test('opening from the nudge hides the card', () => {
  useAdFreeSheetStore.setState({ nudgeVisible: true });
  openAdFreeSheet('interstitial');
  expect(useAdFreeSheetStore.getState().nudgeVisible).toBe(false);
});
test('a Pro subscriber or a build where RevenueCat is not allowed never gets the sheet or the card', () => {
  mockPro = true;
  openAdFreeSheet('banner');
  mockPro = false; mockAllowed = false;
  openAdFreeSheet('settings');
  useAdFreeSheetStore.getState().setNudgeVisible(true);
  expect(useAdFreeSheetStore.getState()).toMatchObject({ source: null, nudgeVisible: false });
  expect(mockEvents).toEqual([]);
});
