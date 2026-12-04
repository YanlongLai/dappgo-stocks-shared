import type { AdMobConsent } from './admob-consent';
// 2.0.3 App Review 2.1(a): on a fresh install the ATT prompt's inactive/active cycle re-ran the UMP
// form while another prompt was up; the form stayed hidden but focused. Present it on a cold start
// and after a real background trip only.
const mockInfoUpdate = jest.fn();
const mockForm = jest.fn();
const mockChoices = jest.fn();
const mockInitialize = jest.fn();
const mockGet = jest.fn();
const mockRequest = jest.fn();
let mockStateListeners: ((state: string) => void)[] = [];
jest.mock('react-native', () => ({
  Platform: { OS: 'ios', Version: '18.0' },
  AppState: { currentState: 'active', addEventListener: (_event: string, listener: (state: string) => void) => {
    mockStateListeners.push(listener); return { remove: jest.fn() };
  } },
}));
jest.mock('expo-tracking-transparency', () => ({
  isAvailable: () => true, getTrackingPermissionsAsync: mockGet, requestTrackingPermissionsAsync: mockRequest,
}), { virtual: true });
jest.mock('expo-constants', () => ({ __esModule: true, default: { executionEnvironment: 'standalone' }, ExecutionEnvironment: { StoreClient: 'storeClient' } }), { virtual: true });
jest.mock('react-native-google-mobile-ads', () => ({
  __esModule: true, default: () => ({ initialize: mockInitialize }),
  AdsConsent: { requestInfoUpdate: mockInfoUpdate, getUserChoices: mockChoices,
    showPrivacyOptionsForm: mockForm, loadAndShowConsentFormIfRequired: mockForm },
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
const info = { canRequestAds: true, isConsentFormAvailable: true, privacyOptionsRequirementStatus: 'REQUIRED' };
const denied = { status: 'denied', canAskAgain: false };
async function flush() { for (let n = 0; n < 50; n++) await Promise.resolve(); }
function state(next: string) {
  require('react-native').AppState.currentState = next;
  mockStateListeners.slice().forEach((listener) => listener(next));
}

describe('UMP form presentation', () => {
  beforeEach(() => {
    jest.resetModules();
    mockStorage = newStorage();
    mockStateListeners = [];
    mockInfoUpdate.mockReset().mockResolvedValue(info);
    mockForm.mockReset().mockResolvedValue(info);
    mockChoices.mockReset().mockResolvedValue({ storeAndAccessInformationOnDevice: true });
    mockInitialize.mockReset().mockResolvedValue(undefined);
    mockGet.mockReset().mockResolvedValue({ status: 'undetermined', canAskAgain: true });
    mockRequest.mockReset().mockResolvedValue(denied);
  });

  it('presents the form once at launch; a system prompt cycle refreshes info without re-presenting it', async () => {
    const { ads } = load();
    await ads.initializeAdMob();
    expect(mockForm).toHaveBeenCalledTimes(1);
    state('inactive'); state('active'); await flush();
    expect(mockInfoUpdate.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(mockForm).toHaveBeenCalledTimes(1);
  });

  it('may present the form again after the app really went to the background', async () => {
    const { ads } = load();
    await ads.initializeAdMob();
    state('inactive'); state('background'); state('active'); await flush();
    expect(mockForm).toHaveBeenCalledTimes(2);
  });
});
