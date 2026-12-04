import { memoryStorage } from '../storage/memory-storage';
import { createAdFreeIntroGate } from './ad-free-intro-gate';
import { createAdFreeNudge } from './ad-free-nudge-runtime';
import { createAdFreeSheet } from './purchase-entry';

let mockEntitled = false;
const mockEvents: [string, unknown][] = [];
const storage = memoryStorage();
const mockStore = storage.data;
let mockOnboarded = true;
let mockHydrated = true;
const AD_FREE_NUDGE_KEY = '@dappgo/us-stocks/ad-free-nudge/v1';

const { useAdFreeSheetStore, openAdFreeSheet } = createAdFreeSheet({
  isRevenueCatAllowed: () => true,
  isAdFreeEntitledNow: () => mockEntitled,
  isProEntitledNow: () => false,
  logEntryTap: (source) => { mockEvents.push(['adfree_entry_tap', { source }]); },
});
const gate = createAdFreeIntroGate({ hasHydrated: () => mockHydrated, hasCompletedOnboarding: () => mockOnboarded });
const { resetAdFreeIntroGateForTests, setAppLaunchCount } = gate;
const { dismissAdFreeNudge, onFullscreenAdClosed, onInterstitialClosed, resetAdFreeNudgeForTests } = createAdFreeNudge({
  storageKey: AD_FREE_NUDGE_KEY,
  getStorage: () => storage,
  isWeb: () => false,
  isEntitled: () => mockEntitled,
  sheet: { getState: () => useAdFreeSheetStore.getState(), openAdFreeSheet },
  gate,
  logNudgeDismiss: () => { mockEvents.push(['adfree_nudge_dismiss', {}]); },
});

const DAY = 24 * 60 * 60 * 1000;
const T0 = 1_800_000_000_000;
const visible = () => useAdFreeSheetStore.getState().nudgeVisible;
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

beforeEach(() => {
  mockEntitled = false; mockEvents.length = 0; mockStore.clear(); resetAdFreeNudgeForTests();
  mockOnboarded = true; mockHydrated = true; resetAdFreeIntroGateForTests(); setAppLaunchCount(2);
  useAdFreeSheetStore.setState({ source: null, nudgeVisible: false });
});

test('shows after an interstitial and persists the shown time', async () => {
  await onInterstitialClosed(T0);
  expect(visible()).toBe(true);
  await flush();
  expect(JSON.parse(mockStore.get(AD_FREE_NUDGE_KEY)!)).toEqual({ lastShownAt: T0, dismissCount: 0, introShownAt: null });
});
test('at most once per 7 days', async () => {
  await onInterstitialClosed(T0);
  useAdFreeSheetStore.setState({ nudgeVisible: false });
  await onInterstitialClosed(T0 + 6 * DAY);
  expect(visible()).toBe(false);
  await onInterstitialClosed(T0 + 7 * DAY);
  expect(visible()).toBe(true);
});
test('never again after three dismissals, and the count survives a restart', async () => {
  let now = T0;
  for (let i = 0; i < 3; i++) {
    await onInterstitialClosed(now);
    expect(visible()).toBe(true);
    await dismissAdFreeNudge();
    expect(visible()).toBe(false);
    now += 8 * DAY;
  }
  await flush();
  resetAdFreeNudgeForTests();
  await onInterstitialClosed(now + 60 * DAY);
  expect(visible()).toBe(false);
  expect(mockEvents.filter(([n]) => n === 'adfree_nudge_dismiss')).toHaveLength(3);
});
test('never for entitled users', async () => {
  mockEntitled = true;
  await onInterstitialClosed(T0);
  expect(visible()).toBe(false);
});
test('does not stack on an open sheet or an already visible card', async () => {
  useAdFreeSheetStore.setState({ source: 'banner' });
  await onInterstitialClosed(T0);
  expect(visible()).toBe(false);
});
test('corrupt storage falls back to a clean state', async () => {
  mockStore.set(AD_FREE_NUDGE_KEY, '{oops');
  await onInterstitialClosed(T0);
  expect(visible()).toBe(true);
});

describe('first full-screen ad opens the paywall once', () => {
  const sheet = () => useAdFreeSheetStore.getState().source;
  test('first app-open close opens the full sheet with source auto and persists it', async () => {
    await onFullscreenAdClosed('app_open', T0);
    expect(sheet()).toBe('auto');
    expect(visible()).toBe(false);
    await flush();
    expect(JSON.parse(mockStore.get(AD_FREE_NUDGE_KEY)!).introShownAt).toBe(T0);
    expect(mockEvents).toContainEqual(['adfree_entry_tap', { source: 'auto' }]);
  });
  test('only once per install, also after a restart; later interstitials fall back to the card', async () => {
    await onFullscreenAdClosed('interstitial', T0);
    expect(sheet()).toBe('auto');
    useAdFreeSheetStore.setState({ source: null });
    await flush();
    resetAdFreeNudgeForTests();
    await onFullscreenAdClosed('app_open', T0 + DAY);
    expect(sheet()).toBeNull();
    expect(visible()).toBe(false);
    await onFullscreenAdClosed('interstitial', T0 + DAY);
    expect(sheet()).toBeNull();
    expect(visible()).toBe(true);
  });
  test('never for entitled users, never over an open sheet or card', async () => {
    mockEntitled = true;
    await onFullscreenAdClosed('app_open', T0);
    expect(sheet()).toBeNull();
    mockEntitled = false;
    useAdFreeSheetStore.setState({ nudgeVisible: true });
    await onFullscreenAdClosed('app_open', T0);
    expect(sheet()).toBeNull();
  });
  test('existing v1 card state still gets the intro once', async () => {
    mockStore.set(AD_FREE_NUDGE_KEY, JSON.stringify({ lastShownAt: T0 - DAY, dismissCount: 1 }));
    await onFullscreenAdClosed('interstitial', T0);
    expect(sheet()).toBe('auto');
  });
});

describe('the intro waits for onboarding and the second session', () => {
  const sheet = () => useAdFreeSheetStore.getState().source;
  const introShownAt = () => (mockStore.has(AD_FREE_NUDGE_KEY) ? JSON.parse(mockStore.get(AD_FREE_NUDGE_KEY)!).introShownAt : null);
  test('no paywall or card during onboarding, whatever the session', async () => {
    mockOnboarded = false;
    for (const launch of [1, 2, 5]) {
      setAppLaunchCount(launch);
      await onFullscreenAdClosed('app_open', T0);
      await onFullscreenAdClosed('interstitial', T0);
    }
    await flush();
    expect(sheet()).toBeNull();
    expect(visible()).toBe(false);
    expect(introShownAt()).toBeNull();
  });
  test('not before settings hydrate', async () => {
    mockHydrated = false;
    await onFullscreenAdClosed('app_open', T0);
    expect(sheet()).toBeNull();
  });
  test('first session: deferred even after onboarding, then opens once in a later session', async () => {
    setAppLaunchCount(1);
    mockOnboarded = false;
    await onFullscreenAdClosed('app_open', T0); // first ad during onboarding
    mockOnboarded = true;
    await onFullscreenAdClosed('interstitial', T0 + 60_000); // after onboarding, still the first session
    await flush();
    expect(sheet()).toBeNull();
    expect(visible()).toBe(false);
    expect(introShownAt()).toBeNull();
    resetAdFreeNudgeForTests(); setAppLaunchCount(2); // next cold start
    await onFullscreenAdClosed('app_open', T0 + 2 * DAY);
    expect(sheet()).toBe('auto');
    await flush();
    expect(introShownAt()).toBe(T0 + 2 * DAY);
    useAdFreeSheetStore.setState({ source: null });
    resetAdFreeNudgeForTests(); setAppLaunchCount(3);
    await onFullscreenAdClosed('app_open', T0 + 3 * DAY);
    expect(sheet()).toBeNull();
  });
  test('unknown launch count (storage failed) never opens the intro', async () => {
    resetAdFreeIntroGateForTests();
    await onFullscreenAdClosed('app_open', T0);
    expect(sheet()).toBeNull();
  });
});

test('web never shows the card or the intro', async () => {
  const web = createAdFreeNudge({
    storageKey: 'k', getStorage: () => storage, isWeb: () => true, isEntitled: () => false,
    sheet: { getState: () => useAdFreeSheetStore.getState(), openAdFreeSheet }, gate, logNudgeDismiss: () => undefined,
  });
  await web.onFullscreenAdClosed('app_open', T0);
  await web.onInterstitialClosed(T0);
  expect(useAdFreeSheetStore.getState()).toMatchObject({ source: null, nudgeVisible: false });
});
