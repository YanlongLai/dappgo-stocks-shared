import type { AdMobConsent, ConsentInfo } from './admob-consent';
import type { PromptCoordinator } from '../consent/prompt-coordinator';
// The 2.1.0 flow wired as an app wires it: UMP + ATT core, prompt coordinator, collection.
const mockRn = { Platform: { OS: 'ios', Version: '18.0' }, AppState: { currentState: 'active', addEventListener: (_: string, l: (s: string) => void) => { listeners.push(l); return { remove() {} }; } } };
let listeners: ((s: string) => void)[] = [];
jest.mock('react-native', () => mockRn);
const mockAtt = { status: 'undetermined', canAskAgain: true };
const mockAttRequest = jest.fn();
jest.mock('expo-tracking-transparency', () => ({ isAvailable: () => true, getTrackingPermissionsAsync: async () => ({ ...mockAtt }), requestTrackingPermissionsAsync: mockAttRequest }), { virtual: true });

const DAY = 24 * 60 * 60_000;
const base = { isConsentFormAvailable: true, privacyOptionsRequirementStatus: 'REQUIRED' as const };
const OWED: ConsentInfo = { ...base, status: 'REQUIRED', canRequestAds: false };
const ANSWERED: ConsentInfo = { ...base, status: 'OBTAINED', canRequestAds: true };
const ELSEWHERE: ConsentInfo = { ...base, status: 'NOT_REQUIRED', canRequestAds: true, isConsentFormAvailable: false, privacyOptionsRequirementStatus: 'NOT_REQUIRED' };
const update = jest.fn(); const form = jest.fn(); const privacy = jest.fn(); const choices = jest.fn(); const info = jest.fn(); const initialize = jest.fn();
let data: Map<string, string>;
let native: { analytics: boolean; crash: boolean };
const flush = async () => { for (let n = 0; n < 150; n++) await Promise.resolve(); };
function state(next: string) { mockRn.AppState.currentState = next; listeners.slice().forEach((l) => l(next)); }

type App = { ads: AdMobConsent; prompts: PromptCoordinator; collection: any; canLoad: () => boolean; npa: () => unknown };
/** A cold start. `entitled: false` is an ad-free user. */
async function open({ entitled = true, flow = true, appAds = () => true } = {}): Promise<App> {
  jest.resetModules(); listeners = []; mockRn.AppState.currentState = 'active';
  const storage = { getItem: async (k: string) => data.get(k) ?? null, setItem: async (k: string, v: string) => { data.set(k, v); }, removeItem: async (k: string) => { data.delete(k); } };
  const analytics = require('./analytics-consent').createAnalyticsConsent(storage);
  const collection = require('../consent/collection-consent').createCollectionConsent({
    storage, analyticsSwitch: analytics,
    loadAnalytics: () => ({ setConsent: async () => undefined, setAnalyticsCollectionEnabled: async (on: boolean) => { native.analytics = on; } }),
    loadCrashlytics: () => ({ recordError() {}, setCrashlyticsCollectionEnabled: async (on: boolean) => { native.crash = on; }, sendUnsentReports() {}, deleteUnsentReports() {} }),
  });
  const prompts: PromptCoordinator = require('../consent/prompt-coordinator').createPromptCoordinator({ storage });
  const ads: AdMobConsent = require('./admob-consent').createAdMobConsent({
    canUseAppAds: appAds, canRequestAdsForEntitlement: () => entitled, analytics,
    loadNativeAdsApi: () => ({ default: () => ({ initialize }), AdsConsent: { requestInfoUpdate: update, loadAndShowConsentFormIfRequired: form, showPrivacyOptionsForm: privacy, getUserChoices: choices, getConsentInfo: info } }),
    ...(flow ? { flow: { prompts, onUmp: collection.noteUmp } } : {}),
  });
  const { canUseAdRequest, adRequestOptions } = require('./ad-request-options');
  void prompts.start(); await collection.start();
  await ads.initializeConsentForAnalytics();
  await ads.initializeAdMob(); await flush();
  return {
    ads, prompts, collection,
    canLoad: () => canUseAdRequest(ads.getAdConsentSnapshot(), mockRn.Platform.OS, mockRn.AppState.currentState === 'active'),
    npa: () => adRequestOptions(ads.getAdConsentSnapshot(), mockRn.Platform.OS),
  };
}

beforeEach(() => {
  data = new Map(); native = { analytics: false, crash: false };
  Object.assign(mockAtt, { status: 'undetermined', canAskAgain: true });
  mockAttRequest.mockReset().mockImplementation(async () => { mockAtt.status = 'granted'; return { ...mockAtt }; });
  update.mockReset().mockResolvedValue(ELSEWHERE); form.mockReset().mockResolvedValue(ANSWERED); privacy.mockReset().mockResolvedValue(ANSWERED);
  info.mockReset().mockResolvedValue({ ...base, status: 'UNKNOWN', canRequestAds: false });
  choices.mockReset().mockResolvedValue({ storeAndAccessInformationOnDevice: true, createAPersonalisedAdsProfile: true, selectPersonalisedAds: true });
  initialize.mockReset().mockResolvedValue(undefined);
  jest.useFakeTimers(); jest.setSystemTime(new Date(2026, 11, 14, 9));
});
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

describe.each(['ios', 'android'])('%s', (os) => {
  beforeEach(() => { mockRn.Platform.OS = os; });

  it('outside the region: ads load and collection runs in the first open; nothing is asked', async () => {
    const app = await open();
    expect(app.canLoad()).toBe(true);
    expect(native).toEqual({ analytics: true, crash: true });
    expect(form).not.toHaveBeenCalled();
    expect(mockAttRequest).not.toHaveBeenCalled();
    expect(app.prompts.canShow('tour')).toBe('yes');
  });

  it('in the region: the form only, then ads and collection follow the answer', async () => {
    update.mockResolvedValue(OWED);
    let answer = () => {};
    form.mockImplementation(() => new Promise((r) => { answer = () => r(ANSWERED); }));
    const opening = open(); await flush();
    expect(form).toHaveBeenCalledTimes(1);
    expect(native).toEqual({ analytics: false, crash: false });
    answer(); const app = await opening;
    expect(native).toEqual({ analytics: true, crash: true });
    expect(app.canLoad()).toBe(true);
    expect(mockAttRequest).not.toHaveBeenCalled();
    expect([app.prompts.canShow('tour'), app.prompts.canShow('card')]).toEqual(['no', 'no']);
  });

  it('refused: nothing is collected, also at the next start before UMP answers', async () => {
    update.mockResolvedValue(OWED); choices.mockResolvedValue({ storeAndAccessInformationOnDevice: false });
    await open();
    expect(native).toEqual({ analytics: false, crash: false });
    update.mockRejectedValue(new Error('offline')); native.analytics = true;
    await open();
    expect(native).toEqual({ analytics: false, crash: false });
  });

  it('first launch offline: nothing is sent; it recovers without a restart', async () => {
    update.mockRejectedValue(new Error('offline'));
    const app = await open();
    expect(native).toEqual({ analytics: false, crash: false });
    expect(app.canLoad()).toBe(false);
    update.mockResolvedValue(ELSEWHERE);
    await jest.advanceTimersByTimeAsync(30_000); await flush();
    expect(native).toEqual({ analytics: true, crash: true });
    expect(app.canLoad()).toBe(true);
  });

  it.each([true, false])('started without network: ads come back in the same process, by timer or on return (flow %s)', async (flow) => {
    mockAtt.status = 'granted';
    for (const reconnect of [() => jest.advanceTimersByTimeAsync(30_000), async () => { state('background'); state('active'); }]) {
      update.mockReset().mockRejectedValue(new Error('offline'));
      const app = await open({ flow });
      expect(app.canLoad()).toBe(false);
      const changed = jest.fn(); app.ads.subscribeAdConsent(changed);
      update.mockResolvedValue(ELSEWHERE);
      await reconnect(); await flush();
      expect(app.canLoad()).toBe(true);
      expect(changed).toHaveBeenCalled(); // what wakes the banners and full-screen ads
      expect(await app.ads.initializeAdMob()).toBe(true);
    }
  });

  it.each([true, false])('started without network: the stored answer allows ads meanwhile, no form (flow %s)', async (flow) => {
    mockAtt.status = 'granted';
    update.mockRejectedValue(new Error('offline')); info.mockResolvedValue(ANSWERED);
    const app = await open({ flow });
    expect(app.canLoad()).toBe(true);
    expect(form).not.toHaveBeenCalled();
    choices.mockResolvedValue({});
    info.mockResolvedValue({ ...ANSWERED, canRequestAds: false });
    expect((await open({ flow })).canLoad()).toBe(false);
  });

  it('gives up its timers after three failures; the next return to the app tries again', async () => {
    update.mockRejectedValue(new Error('offline'));
    await open({ entitled: false });
    const before = update.mock.calls.length;
    await jest.advanceTimersByTimeAsync(3 * 60 * 60_000);
    expect(update.mock.calls.length).toBe(before + 3);
    update.mockResolvedValue(ELSEWHERE);
    state('background'); state('active'); await flush();
    expect(native.analytics).toBe(true);
  });

  it('offline after an upgrade: UMP still knows the old answer', async () => {
    update.mockRejectedValue(new Error('offline')); info.mockResolvedValue(ANSWERED);
    await open();
    expect(native).toEqual({ analytics: true, crash: true });
  });

  it('ad-free users: collection follows the stored answer, no form', async () => {
    update.mockResolvedValue(ANSWERED);
    await open({ entitled: false });
    expect(native.analytics).toBe(true);
    update.mockResolvedValue(OWED);
    await open({ entitled: false });
    expect(native.analytics).toBe(false);
    expect(form).not.toHaveBeenCalled();
  });

  it('a form that fails to open gives the slot back and sends nothing', async () => {
    update.mockResolvedValue(OWED); form.mockRejectedValue(new Error('form'));
    const app = await open();
    expect(native.analytics).toBe(false);
    expect(app.canLoad()).toBe(false);
    expect(app.prompts.canShow('tour')).toBe('yes');
  });

  it('a form left unanswered comes back in a new open of the same process', async () => {
    update.mockResolvedValue(OWED); form.mockResolvedValue(OWED);
    await open();
    expect(form).toHaveBeenCalledTimes(1);
    form.mockResolvedValue(ANSWERED);
    state('background'); jest.setSystemTime(Date.now() + 60 * 60_000); state('active'); await flush();
    expect(form).toHaveBeenCalledTimes(2);
    expect(native.analytics).toBe(true);
  });

  it('changing the answer in the privacy form stops collection; no ATT on top of it', async () => {
    update.mockResolvedValue(ANSWERED);
    await open(); jest.setSystemTime(Date.now() + DAY);
    mockAtt.canAskAgain = true;
    const app = await open({ entitled: false });
    choices.mockResolvedValue({ storeAndAccessInformationOnDevice: false });
    await expect(app.ads.openAdPrivacyOptions()).resolves.toEqual({ status: 'shown' }); await flush();
    expect(native).toEqual({ analytics: false, crash: false });
    expect(mockAttRequest).not.toHaveBeenCalled();
  });
});

describe('ATT', () => {
  beforeEach(() => { mockRn.Platform.OS = 'ios'; });

  it.each([
    ['allowed outside the region: personalized', ELSEWHERE, 'granted', null, false],
    ['refused outside the region: not personalized', ELSEWHERE, 'denied', null, true],
    ['allowed, but the form refused personalization: not personalized', ANSWERED, 'granted', { storeAndAccessInformationOnDevice: true, createAPersonalisedAdsProfile: false, selectPersonalisedAds: false }, true],
    ['allowed, but UMP reports no status: not personalized', { ...ELSEWHERE, status: undefined }, 'granted', null, true],
  ])('%s', async (_, ump, att, purposes, npa) => {
    update.mockResolvedValue(ump); choices.mockResolvedValue(purposes ?? {});
    Object.assign(mockAtt, { status: att, canAskAgain: false });
    const app = await open();
    expect(app.canLoad()).toBe(true);
    expect(app.npa()).toEqual({ requestNonPersonalizedAdsOnly: npa });
  });

  it('second open: asked once; before it non-personalized ads, after it the answer', async () => {
    update.mockResolvedValue(ANSWERED);
    const first = await open();
    expect(first.ads.getAdConsentSnapshot().trackingStatus).toBe('deferred');
    expect(first.canLoad()).toBe(true);
    expect(first.npa()).toEqual({ requestNonPersonalizedAdsOnly: true });
    expect(initialize).toHaveBeenCalled();
    const second = await open();
    expect(mockAttRequest).toHaveBeenCalledTimes(1);
    expect(second.npa()).toEqual({ requestNonPersonalizedAdsOnly: false });
    expect(second.prompts.canShow('tour')).toBe('no');
    jest.setSystemTime(Date.now() + DAY);
    const third = await open();
    expect(mockAttRequest).toHaveBeenCalledTimes(1);
    expect(third.prompts.canShow('tour')).toBe('yes');
  });

  it('not over the welcome guide that opened meanwhile; the next open asks', async () => {
    await open();
    let held = false;
    update.mockImplementation(async () => { held = true; return ELSEWHERE; });
    await open({ appAds: () => !held });
    expect(mockAttRequest).not.toHaveBeenCalled();
    update.mockReset().mockResolvedValue(ELSEWHERE);
    await open();
    expect(mockAttRequest).toHaveBeenCalledTimes(1);
  });

  it('refused: ads stay non-personalized and it is not asked again', async () => {
    update.mockResolvedValue(ANSWERED);
    mockAttRequest.mockImplementation(async () => { mockAtt.status = 'denied'; mockAtt.canAskAgain = false; return { ...mockAtt }; });
    await open(); await open(); const app = await open();
    expect(mockAttRequest).toHaveBeenCalledTimes(1);
    expect(app.canLoad()).toBe(true);
    expect(app.npa()).toEqual({ requestNonPersonalizedAdsOnly: true });
  });

  it('answered in 2.0.x: nothing is asked and the slot stays free', async () => {
    mockAtt.status = 'denied'; mockAtt.canAskAgain = false;
    await open(); const app = await open();
    expect(mockAttRequest).not.toHaveBeenCalled();
    expect(app.prompts.canShow('tour')).toBe('yes');
  });

  it('never in the open, or on the day, of the UMP form', async () => {
    update.mockResolvedValue(OWED);
    await open();
    update.mockResolvedValue(ANSWERED);
    await open();
    expect(mockAttRequest).not.toHaveBeenCalled();
    jest.setSystemTime(Date.now() + DAY);
    await open();
    expect(mockAttRequest).toHaveBeenCalledTimes(1);
  });

  it('a system prompt’s inactive/active cycle asks nothing twice and ads come back', async () => {
    await open();
    mockAttRequest.mockImplementation(async () => { state('inactive'); mockAtt.status = 'granted'; state('active'); return { ...mockAtt }; });
    const app = await open(); await flush();
    expect(mockAttRequest).toHaveBeenCalledTimes(1);
    expect(app.canLoad()).toBe(true);
  });
});

it('without the option 2.0.x behaviour stays: ATT in the first open', async () => {
  mockRn.Platform.OS = 'ios';
  await open({ flow: false });
  expect(mockAttRequest).toHaveBeenCalledTimes(1);
});
