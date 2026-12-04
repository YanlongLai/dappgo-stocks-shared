import type { AdPrivacyOptionsResult } from './ad-privacy-options';
import type { AdMobConsent } from './admob-consent';
import { adRequestOptions, canUseAdRequest } from './ad-request-options';

const mockUpdate = jest.fn();
const mockChoices = jest.fn();
const mockForm = jest.fn();
const mockInitialize = jest.fn();
const mockTracking = jest.fn();
let mockOS = 'android';
let mockState = 'active';
let mockSdkMissing = false;
let mockStateListeners: ((state: string) => void)[] = [];
jest.mock('react-native', () => ({
  Platform: { get OS() { return mockOS; } },
  AppState: {
    get currentState() { return mockState; },
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mockStateListeners.push(listener); return { remove: jest.fn() };
    },
  },
}));
jest.mock('expo-constants', () => ({
  __esModule: true, default: { executionEnvironment: 'standalone' },
  ExecutionEnvironment: { StoreClient: 'storeClient' },
}), { virtual: true });
jest.mock('./tracking-authorization', () => ({ resolveTrackingAuthorization: mockTracking }));
jest.mock('react-native-google-mobile-ads', () => {
  if (mockSdkMissing) throw new Error('SDK unavailable');
  return { __esModule: true, default: () => ({ initialize: mockInitialize }),
    AdsConsent: { requestInfoUpdate: mockUpdate, getUserChoices: mockChoices,
      showPrivacyOptionsForm: mockForm, loadAndShowConsentFormIfRequired: mockForm } };
}, { virtual: true });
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
const required = { canRequestAds: true, isConsentFormAvailable: false, privacyOptionsRequirementStatus: 'REQUIRED' };
const notRequired = { ...required, privacyOptionsRequirementStatus: 'NOT_REQUIRED' };
const choices = { storeAndAccessInformationOnDevice: true, useLimitedDataToSelectAds: true,
  createAPersonalisedAdsProfile: true, selectPersonalisedAds: true };
function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
async function flush() { for (let n = 0; n < 30; n++) await Promise.resolve(); }
function background() {
  mockState = 'background';
  mockStateListeners.slice().forEach(listener => listener(mockState));
}
function expectDenied(ads: AdMobConsent) {
  expect(ads.getAdConsentSnapshot()).toMatchObject({
    canRequestAds: false, adStorage: false, adUserData: false, adPersonalization: false,
  });
}

describe.each(['android', 'ios'])('typed privacy results on %s', os => {
  beforeEach(() => {
    jest.resetModules();
    mockStorage = newStorage();
    mockOS = os; mockState = 'active'; mockStateListeners = []; mockSdkMissing = false;
    mockUpdate.mockReset().mockResolvedValue(required);
    mockChoices.mockReset().mockResolvedValue(choices);
    mockForm.mockReset().mockResolvedValue({ ...required, canRequestAds: false });
    mockTracking.mockReset().mockResolvedValue('denied');
    mockInitialize.mockReset().mockResolvedValue(undefined);
  });

  it('returns not-required only after current update and purpose application succeed', async () => {
    mockUpdate.mockResolvedValue(notRequired);
    const { ads } = load();
    expect(await ads.openAdPrivacyOptions()).toEqual({ status: 'not-required' });
    expect(mockForm).not.toHaveBeenCalled();
    expect(mockChoices).toHaveBeenCalledTimes(1);
    expect(mockInitialize).not.toHaveBeenCalled();
    expect(ads.getAdConsentSnapshot()).toMatchObject({
      canRequestAds: true, adStorage: true, adUserData: false, adPersonalization: os !== 'ios',
    });
    expect(canUseAdRequest(ads.getAdConsentSnapshot(), os, true)).toBe(true);
    expect(adRequestOptions(ads.getAdConsentSnapshot(), os)).toEqual(os === 'ios'
      ? { requestNonPersonalizedAdsOnly: true } : undefined);
  });
  it.each(['UNKNOWN', 'FUTURE_VALUE', '', undefined])('never applies or grants unknown status %s', async status => {
    mockUpdate.mockResolvedValue({ ...required, privacyOptionsRequirementStatus: status });
    const { ads } = load();
    expect(await ads.openAdPrivacyOptions()).toEqual({ status: 'unavailable', reason: 'unknown-status' });
    expectDenied(ads);
    expect(mockChoices).not.toHaveBeenCalled();
    expect(mockTracking).not.toHaveBeenCalled();
    expect(mockForm).not.toHaveBeenCalled();
    expect(mockInitialize).not.toHaveBeenCalled();
  });
  it.each(['UNKNOWN', 'FUTURE_VALUE', '', undefined])('denies an unknown post-form status %s', async status => {
    mockForm.mockResolvedValue({ ...required, privacyOptionsRequirementStatus: status });
    const { ads } = load();
    expect(await ads.openAdPrivacyOptions()).toEqual({ status: 'unavailable', reason: 'unknown-status' });
    expectDenied(ads);
    expect(mockForm).toHaveBeenCalledTimes(1);
    expect(mockChoices).not.toHaveBeenCalled();
    expect(mockTracking).not.toHaveBeenCalled();
    expect(mockInitialize).not.toHaveBeenCalled();
  });
  it('returns unavailable and remains denied when the native SDK is missing', async () => {
    mockSdkMissing = true;
    const { ads } = load();
    expect(await ads.openAdPrivacyOptions()).toEqual({ status: 'unavailable', reason: 'sdk-unavailable' });
    expectDenied(ads);
    expect(mockUpdate).not.toHaveBeenCalled();
  });
  it('does not load the native SDK in Expo Go', async () => {
    require('expo-constants').default.executionEnvironment = 'storeClient';
    const { ads } = load();
    expect(await ads.openAdPrivacyOptions()).toEqual({ status: 'unavailable', reason: 'sdk-unavailable' });
    expectDenied(ads);
    expect(mockUpdate).not.toHaveBeenCalled();
  });
  it.each(['info-update', 'form', 'apply'] as const)('reports rejected %s without success or permission', async stage => {
    if (stage === 'info-update') mockUpdate.mockRejectedValue(new Error('Publisher misconfiguration: no forms configured'));
    if (stage === 'form') mockForm.mockRejectedValue(new Error('Form failed'));
    if (stage === 'apply') mockChoices.mockRejectedValue(new Error('Purpose read failed'));
    const { ads } = load();
    expect(await ads.openAdPrivacyOptions()).toEqual({ status: 'error', stage });
    expectDenied(ads);
    expect(mockInitialize).not.toHaveBeenCalled();
  });
  it('does not report not-required if purpose application rejects', async () => {
    mockUpdate.mockResolvedValue(notRequired);
    mockChoices.mockRejectedValue(new Error('Purpose read failed'));
    const { ads } = load();
    expect(await ads.openAdPrivacyOptions()).toEqual({ status: 'error', stage: 'apply' });
    expectDenied(ads);
  });
  it('captures synchronous SDK exceptions after revocation and allows an explicit retry', async () => {
    mockUpdate.mockImplementationOnce(() => { throw new Error('SDK exception'); });
    const { ads } = load();
    const pending = ads.openAdPrivacyOptions();
    expectDenied(ads);
    expect(await pending).toEqual({ status: 'error', stage: 'info-update' });
    mockUpdate.mockResolvedValue(notRequired);
    expect(await ads.openAdPrivacyOptions()).toEqual({ status: 'not-required' });
  });
  it('deduplicates callers and reports shown without claiming consent granted', async () => {
    mockChoices.mockResolvedValue({});
    const { ads } = load();
    const first: Promise<AdPrivacyOptionsResult> = ads.openAdPrivacyOptions();
    expect(ads.openAdPrivacyOptions()).toBe(first);
    expectDenied(ads);
    expect(await first).toEqual({ status: 'shown' });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockForm).toHaveBeenCalledTimes(1);
    expectDenied(ads);
  });
  it('keeps the independent detailed Analytics opt-in on a privacy failure', async () => {
    const { ads, analytics } = load();
    await analytics.setAnalyticsConsent(true);
    mockUpdate.mockRejectedValue(new Error('offline'));
    expect((await ads.openAdPrivacyOptions()).status).toBe('error');
    expect(analytics.getAnalyticsConsent()).toBe(true);
    expect(ads.getAdConsentSnapshot().analyticsStorage).toBe(true);
    expectDenied(ads);
  });

  if (os === 'ios') {
    it.each([
      ['info-update', false], ['info-update', true], ['form', false], ['form', true],
      ['apply', false], ['apply', true],
    ] as const)('supersedes stale %s completion (reject=%s)', async (stage, reject) => {
      const wait = deferred();
      const operation = stage === 'info-update' ? mockUpdate : stage === 'form' ? mockForm : mockChoices;
      operation.mockReturnValueOnce(wait.promise);
      const { ads } = load();
      const pending = ads.openAdPrivacyOptions();
      await flush();
      expect(operation).toHaveBeenCalledTimes(1);
      background();
      if (reject) wait.reject(new Error('late failure'));
      else wait.resolve(stage === 'apply' ? choices : required);
      expect(await pending).toEqual({ status: 'superseded' });
      expectDenied(ads);
    });
    it('does not report not-required after its apply completion becomes stale', async () => {
      mockUpdate.mockResolvedValue(notRequired);
      const wait = deferred(); mockChoices.mockReturnValueOnce(wait.promise);
      const { ads } = load();
      const pending = ads.openAdPrivacyOptions(); await flush();
      background(); wait.resolve(choices);
      expect(await pending).toEqual({ status: 'superseded' });
      expectDenied(ads);
    });
    it('cannot restore a stale ATT grant after privacy form completion', async () => {
      mockForm.mockResolvedValue(required);
      const wait = deferred(); mockTracking.mockReturnValueOnce(wait.promise);
      const { ads } = load();
      const pending = ads.openAdPrivacyOptions(); await flush();
      expect(mockTracking).toHaveBeenCalledTimes(1);
      background(); wait.resolve('granted');
      expect(await pending).toEqual({ status: 'superseded' });
      expectDenied(ads);
      expect(ads.getAdConsentSnapshot().trackingAuthorized).toBe(false);
    });
    it('reports a rejected ATT application as apply error without granting tracking', async () => {
      mockForm.mockResolvedValue(required);
      mockTracking.mockRejectedValue(new Error('tracking application failed'));
      const { ads } = load();
      expect(await ads.openAdPrivacyOptions()).toEqual({ status: 'error', stage: 'apply' });
      expectDenied(ads);
    });
  }
});
