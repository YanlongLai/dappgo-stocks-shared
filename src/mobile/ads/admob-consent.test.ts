import type { AdMobConsent } from './admob-consent';
import { umpDebugOptions } from './admob-consent';
const mockInfo = { canRequestAds: true, isConsentFormAvailable: false, privacyOptionsRequirementStatus: 'REQUIRED' };
const mockUpdate = jest.fn();
const mockChoices = jest.fn();
const mockPrivacy = jest.fn();
const mockInitialize = jest.fn();
jest.mock('react-native', () => ({ Platform: { OS: 'android' }, AppState: { currentState: 'active', addEventListener: jest.fn() } }));
jest.mock('expo-constants', () => ({
  __esModule: true, default: { executionEnvironment: 'standalone' },
  ExecutionEnvironment: { StoreClient: 'storeClient' },
}), { virtual: true });
jest.mock('react-native-google-mobile-ads', () => ({
  __esModule: true, default: () => ({ initialize: mockInitialize }),
  AdsConsent: { requestInfoUpdate: mockUpdate, getUserChoices: mockChoices,
    showPrivacyOptionsForm: mockPrivacy, loadAndShowConsentFormIfRequired: mockUpdate },
}), { virtual: true });
let mockStorage = newStorage();
function newStorage() {
  return { getItem: jest.fn().mockResolvedValue(null), setItem: jest.fn().mockResolvedValue(undefined),
    removeItem: jest.fn().mockResolvedValue(undefined) };
}

// The app wiring (each app's src/ads/admob.native.ts) in test form: fresh analytics switch + consent core.
function load() {
  const { createAnalyticsConsent } = require('./analytics-consent');
  const analytics = createAnalyticsConsent(mockStorage);
  const { createAdMobConsent } = require('./admob-consent');
  const ads: AdMobConsent = createAdMobConsent({
    canUseAppAds: () => true, canRequestAdsForEntitlement: () => true, analytics,
    loadNativeAdsApi: () => (require('expo-constants').default.executionEnvironment === 'storeClient'
      ? null : require('react-native-google-mobile-ads')),
  });
  return { ads, analytics };
}

describe('analytics consent without an ad (PR 17 follow-up)', () => {
  const isInfoRequest = (call: unknown[]) => call.length === 1 && typeof call[0] === 'object';
  const infoRequests = () => mockUpdate.mock.calls.filter(isInfoRequest).length;
  const formShows = () => mockUpdate.mock.calls.filter((call: unknown[]) => !isInfoRequest(call)).length;
  beforeEach(() => {
    jest.resetModules();
    mockStorage = newStorage();
    mockUpdate.mockReset().mockResolvedValue({ ...mockInfo, status: 'NOT_REQUIRED' });
    mockChoices.mockReset().mockResolvedValue({ storeAndAccessInformationOnDevice: true });
    mockInitialize.mockReset().mockResolvedValue(undefined);
  });

  it('consent not required: the stored answer becomes ready for analytics without the form or the ads SDK', async () => {
    const { ads } = load();
    expect(ads.getAdConsentSnapshot()).toMatchObject({ ready: false, analyticsStorage: false });
    await ads.initializeConsentForAnalytics();
    expect(ads.getAdConsentSnapshot()).toMatchObject({ ready: true, analyticsStorage: true });
    expect([infoRequests(), formShows()]).toEqual([1, 0]);
    expect(mockInitialize).not.toHaveBeenCalled();
    await ads.initializeConsentForAnalytics(); // idempotent once ready
    expect(infoRequests()).toBe(1);
  });

  it.each([
    ['REQUIRED (EEA/UK/CH, never answered)', { status: 'REQUIRED', canRequestAds: false, isConsentFormAvailable: true }],
    ['UNKNOWN status', { status: 'UNKNOWN', canRequestAds: false, isConsentFormAvailable: true }],
    ['no status, form owed (older SDK shape)', { status: undefined, canRequestAds: false, isConsentFormAvailable: true }],
  ])('%s: analytics stays denied until the user answers the form', async (_label, info) => {
    mockUpdate.mockResolvedValue({ ...mockInfo, ...info });
    const { ads } = load();
    await ads.initializeConsentForAnalytics();
    expect(ads.getAdConsentSnapshot()).toMatchObject({ ready: false, analyticsStorage: false, canRequestAds: false });
    expect(formShows()).toBe(0);
    expect(mockChoices).not.toHaveBeenCalled(); // nothing applied
    // The form is shown only by the interactive (ad) pass; after the answer the usual rules apply.
    mockUpdate.mockResolvedValue({ ...mockInfo, status: 'OBTAINED', canRequestAds: true, isConsentFormAvailable: true });
    await ads.initializeAdMob();
    expect(formShows()).toBe(1);
    expect(ads.getAdConsentSnapshot().ready).toBe(true);
  });

  it.each([
    ['Do not consent (all purposes off)', { storeAndAccessInformationOnDevice: false }, false],
    ['limited: purpose 1 off', { storeAndAccessInformationOnDevice: false, measureAdPerformance: true }, false],
    ['consented to purpose 1', { storeAndAccessInformationOnDevice: true }, true],
  ])('GDPR region, stored answer "%s": analytics follows the answer on every launch', async (_label, choices, expected) => {
    mockUpdate.mockResolvedValue({ ...mockInfo, status: 'OBTAINED', canRequestAds: true, isConsentFormAvailable: true });
    mockChoices.mockResolvedValue(choices);
    const { ads } = load();
    await ads.initializeConsentForAnalytics();
    expect(ads.getAdConsentSnapshot()).toMatchObject({ ready: true, analyticsStorage: expected });
    // The interactive (ad) pass applies the same rule.
    jest.resetModules();
    mockStorage = newStorage();
    const { ads: interactive } = load();
    await interactive.initializeAdMob();
    expect(interactive.getAdConsentSnapshot().analyticsStorage).toBe(expected);
  });

  it('a stored denial or limited choice is re-applied as denied for every ad purpose', async () => {
    mockUpdate.mockResolvedValue({ ...mockInfo, status: 'OBTAINED', canRequestAds: true, isConsentFormAvailable: true });
    mockChoices.mockResolvedValue({ storeAndAccessInformationOnDevice: false, selectBasicAds: false, selectPersonalisedAds: false });
    const { ads } = load();
    await ads.initializeConsentForAnalytics();
    expect(ads.getAdConsentSnapshot()).toMatchObject({ ready: true, adStorage: false, adUserData: false, adPersonalization: false });
    expect(formShows()).toBe(0);
    // Same result as the interactive pass for the same stored answer (no new grant from the analytics-only pass).
    jest.resetModules();
    mockStorage = newStorage();
    const { ads: interactive } = load();
    await interactive.initializeAdMob();
    const { analyticsStorage, adStorage, adUserData, adPersonalization } = interactive.getAdConsentSnapshot();
    expect(ads.getAdConsentSnapshot()).toMatchObject({ analyticsStorage, adStorage, adUserData, adPersonalization });
  });

  it('a stored Settings OFF is read at launch and keeps analytics denied', async () => {
    mockStorage.getItem.mockResolvedValueOnce('false');
    const { ads } = load();
    await ads.initializeConsentForAnalytics();
    expect(ads.getAdConsentSnapshot()).toMatchObject({ ready: true, analyticsStorage: false });
  });

  it('the Settings toggle OFF always wins', async () => {
    const { ads, analytics: consent } = load();
    await consent.initializeAnalyticsConsent(); // launch order: hydrate first
    await consent.setAnalyticsConsent(false);
    await ads.initializeConsentForAnalytics();
    expect(ads.getAdConsentSnapshot()).toMatchObject({ ready: true, analyticsStorage: false });
    await consent.setAnalyticsConsent(true);
    expect(ads.getAdConsentSnapshot().analyticsStorage).toBe(true);
    await consent.setAnalyticsConsent(false); // withdrawal after ready
    expect(ads.getAdConsentSnapshot().analyticsStorage).toBe(false);
  });

  it('a failed info update settles as ready + denied instead of waiting forever', async () => {
    mockUpdate.mockRejectedValueOnce(new Error('offline'));
    const { ads } = load();
    await ads.initializeConsentForAnalytics();
    expect(ads.getAdConsentSnapshot()).toMatchObject({ ready: true, canRequestAds: false });
  });

  it('UMP debug geography is a QA-only switch: ignored in production builds', () => {
    expect(umpDebugOptions({ EXPO_PUBLIC_APP_BUILD_PROFILE: 'production', EXPO_PUBLIC_UMP_DEBUG_GEOGRAPHY: 'EEA' })).toEqual({});
    expect(umpDebugOptions({ EXPO_PUBLIC_UMP_DEBUG_GEOGRAPHY: 'EEA' })).toEqual({}); // no profile = production
    expect(umpDebugOptions({ EXPO_PUBLIC_APP_BUILD_PROFILE: 'qa', EXPO_PUBLIC_UMP_DEBUG_GEOGRAPHY: 'eea', EXPO_PUBLIC_UMP_TEST_DEVICE_IDS: ' a1, b2 ' }))
      .toEqual({ debugGeography: 1, testDeviceIdentifiers: ['a1', 'b2'] });
    expect(umpDebugOptions({ EXPO_PUBLIC_APP_BUILD_PROFILE: 'qa', EXPO_PUBLIC_UMP_DEBUG_GEOGRAPHY: 'mars' })).toEqual({});
  });
});

describe('native purpose consent', () => {
  beforeEach(() => {
    jest.resetModules();
    mockStorage = newStorage();
    mockUpdate.mockReset().mockResolvedValue(mockInfo);
    mockChoices.mockReset().mockResolvedValue({ storeAndAccessInformationOnDevice: true });
    mockPrivacy.mockReset().mockResolvedValue({ ...mockInfo, canRequestAds: false });
    mockInitialize.mockReset().mockResolvedValue(undefined);
  });
  it('shares SDK initialization and never treats ads permission as analytics', async () => {
    const { ads } = load();
    expect(ads.getAdConsentSnapshot().ready).toBe(false);
    expect(await Promise.all([ads.initializeAdMob(), ads.initializeAdMob()])).toEqual([true, true]);
    expect(mockInitialize).toHaveBeenCalledTimes(1);
    expect(ads.getAdConsentSnapshot()).toMatchObject({ analyticsStorage: true, adStorage: true, adUserData: false });
  });
  it('does not initialize the SDK when requests are denied', async () => {
    mockUpdate.mockResolvedValue({ ...mockInfo, canRequestAds: false });
    const { ads } = load();
    expect(await ads.initializeAdMob()).toBe(false);
    expect(mockInitialize).not.toHaveBeenCalled();
  });
  it('combines independent analytics opt-in with UMP and revokes without changing ad purposes', async () => {
    mockUpdate.mockResolvedValue({ ...mockInfo, canRequestAds: false });
    const { ads, analytics: consent } = load();
    await ads.initializeAdMob();
    await consent.setAnalyticsConsent(false);
    expect(ads.getAdConsentSnapshot().analyticsStorage).toBe(false);
    await consent.setAnalyticsConsent(true);
    expect(ads.getAdConsentSnapshot()).toMatchObject({ canRequestAds: false, analyticsStorage: true, adStorage: true, adUserData: false });
    const pending = consent.setAnalyticsConsent(false);
    expect(ads.getAdConsentSnapshot().analyticsStorage).toBe(false);
    await pending;
  });
  it('deduplicates privacy calls and lets initialization subscribers await the refresh', async () => {
    const { ads } = load();
    await ads.initializeAdMob();
    let reentrant: Promise<boolean> | undefined;
    const stop = ads.subscribeAdConsent(() => {
      if (!ads.getAdConsentSnapshot().ready) reentrant = ads.initializeAdMob();
    });
    const first = ads.openAdPrivacyOptions();
    expect(ads.openAdPrivacyOptions()).toBe(first);
    await first;
    expect(await reentrant).toBe(false);
    expect(mockPrivacy).toHaveBeenCalledTimes(1);
    expect(mockInitialize).toHaveBeenCalledTimes(1);
    stop();
  });
  it('revokes synchronously, notifies subscribers and refreshes after privacy choices', async () => {
    const { ads } = load();
    await ads.initializeAdMob();
    const listener = jest.fn();
    const stop = ads.subscribeAdConsent(listener);
    const pending = ads.openAdPrivacyOptions();
    expect(ads.getAdConsentSnapshot().canRequestAds).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    await pending;
    expect(ads.getAdConsentSnapshot()).toMatchObject({ ready: true, canRequestAds: false });
    expect(await ads.initializeAdMob()).toBe(false);
    stop();
  });
  it('denies unknown purposes on SDK choices error and fails open for content on update error', async () => {
    const { ads } = load();
    mockChoices.mockRejectedValue(new Error('unavailable'));
    expect(await ads.initializeAdMob()).toBe(true);
    expect(ads.getAdConsentSnapshot().adStorage).toBe(false);
    mockUpdate.mockRejectedValue(new Error('offline'));
    expect(await ads.openAdPrivacyOptions()).toEqual({ status: 'error', stage: 'info-update' });
    expect(ads.getAdConsentSnapshot()).toMatchObject({ ready: true, canRequestAds: false, analyticsStorage: true });
  });
  it('ignores a stale startup response after privacy withdrawal', async () => {
    let resolve!: (info: typeof mockInfo) => void;
    mockUpdate.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    const { ads } = load();
    const startup = ads.initializeAdMob();
    const privacy = ads.openAdPrivacyOptions();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    resolve(mockInfo);
    await privacy;
    expect(await startup).toBe(false);
    expect(ads.getAdConsentSnapshot().canRequestAds).toBe(false);
    expect(mockInitialize).not.toHaveBeenCalled();
  });
  it('does not restore eligibility after SDK initialization races withdrawal', async () => {
    let finish!: () => void;
    mockInitialize.mockImplementationOnce(() => new Promise<void>(r => { finish = r; }));
    const { ads } = load();
    const startup = ads.initializeAdMob();
    while (!finish) await Promise.resolve();
    await ads.openAdPrivacyOptions();
    finish();
    expect(await startup).toBe(false);
  });
});
