import { AppState, Platform } from 'react-native';
import { withNativePresentation } from '../utils/native-presentation';
import { resolveTrackingAuthorization } from './tracking-authorization';
import { canUseAdRequest, type TrackingAdConsent } from './ad-request-options';
import { DENIED_AD_CONSENT, resolveAdConsent, type AdPurposeChoices } from './consent';
import type { UmpResult } from '../consent/collection-rules';
import type { PromptCoordinator } from '../consent/prompt-coordinator';
import type { AdPrivacyOptionsResult } from './ad-privacy-options';
export type { AdPrivacyOptionsResult } from './ad-privacy-options';

export type ConsentInfo = {
  /** UMP consent status; REQUIRED = the user still owes an answer (EEA/UK/CH first run). */
  status?: 'UNKNOWN' | 'REQUIRED' | 'NOT_REQUIRED' | 'OBTAINED';
  canRequestAds: boolean;
  isConsentFormAvailable: boolean;
  privacyOptionsRequirementStatus: 'UNKNOWN' | 'REQUIRED' | 'NOT_REQUIRED';
};
/** The part of react-native-google-mobile-ads this uses (the app owns the dependency and loads it). */
export type NativeAdsApi = {
  default: () => { initialize: () => Promise<unknown> };
  AdsConsent: {
    requestInfoUpdate: (options?: Record<string, unknown>) => Promise<ConsentInfo>;
    loadAndShowConsentFormIfRequired: () => Promise<ConsentInfo>;
    showPrivacyOptionsForm: () => Promise<ConsentInfo>;
    getUserChoices: () => Promise<AdPurposeChoices>;
    getConsentInfo?: () => Promise<ConsentInfo>;
  };
};
export type UmpDebugEnv = Record<string, string | undefined>;

export type AdMobConsentDeps = {
  /** App-wide ad gate (update policy, store operation, UI holds). */
  canUseAppAds: () => boolean;
  /** Entitlement gate: false for ad-free / Pro users (per app). */
  canRequestAdsForEntitlement: () => boolean;
  /** The app's first-party analytics switch (createAnalyticsConsent instance). */
  analytics: {
    getAnalyticsConsent: () => boolean;
    subscribeAnalyticsConsent: (listener: () => void) => () => void;
    initializeAnalyticsConsent: () => Promise<void>;
  };
  /** Returns null in Expo Go; otherwise require('react-native-google-mobile-ads'). A throw counts as null. */
  loadNativeAdsApi: () => NativeAdsApi | null;
  /** Literal process.env.EXPO_PUBLIC_* reads (Expo inlines only direct accesses, so they stay in the app). */
  umpDebugEnv?: () => UmpDebugEnv;
  /** Waits before a failed consent update (no network) is tried again while the app stays open. */
  retryMs?: readonly number[];
  /** The 2.1.0 consent flow (docs/CONSENT.md). Left out: everything behaves as in 2.0.x. */
  flow?: AdMobConsentFlow;
};

export type AdMobConsentFlow = {
  /** Decides which prompt this app open may show. ATT is then asked from the second open on. */
  prompts: PromptCoordinator;
  /** createCollectionConsent().noteUmp: every result UMP gives, also when no ad will load. */
  onUmp: (result: UmpResult) => void;
};
const RETRY_MS = [30_000, 120_000, 600_000] as const;

/**
 * QA only: EXPO_PUBLIC_UMP_DEBUG_GEOGRAPHY=EEA|NOT_EEA (+ optional EXPO_PUBLIC_UMP_TEST_DEVICE_IDS, comma list of
 * UMP hashed ids; emulators need none) forces a UMP geography. Ignored in production-profile builds.
 */
export function umpDebugOptions(env: UmpDebugEnv): Record<string, unknown> {
  if ((env.EXPO_PUBLIC_APP_BUILD_PROFILE ?? 'production') === 'production') return {};
  const geography = ({ EEA: 1, NOT_EEA: 2 } as Record<string, number>)[(env.EXPO_PUBLIC_UMP_DEBUG_GEOGRAPHY ?? '').toUpperCase()];
  if (!geography) return {};
  const ids = (env.EXPO_PUBLIC_UMP_TEST_DEVICE_IDS ?? '').split(',').map(v => v.trim()).filter(Boolean);
  return { debugGeography: geography, ...(ids.length ? { testDeviceIdentifiers: ids } : {}) };
}

/**
 * GDPR/UMP + ATT consent core. Call once, at module load of the app's `admob.native.ts`:
 * creating it subscribes to the analytics switch and, on iOS, registers the AppState listener,
 * which must run before consumers' foreground callbacks (so keep the call at that module's top level,
 * imported before ad consumers). It also owns the UMP re-present guard (App Review 2.1(a)).
 */
export function createAdMobConsent(deps: AdMobConsentDeps) {
  let snapshot: TrackingAdConsent = Platform.OS === 'ios' ? Object.freeze({
    ...DENIED_AD_CONSENT, trackingStatus: 'pending', trackingAuthorized: false, requestEpoch: 0,
  }) : DENIED_AD_CONSENT;
  const listeners = new Set<() => void>();
  let generation = 0;
  let consentUpdate: Promise<void> | null = null;
  let privacyUpdate: Promise<AdPrivacyOptionsResult> | null = null;
  let sdkInitialization: Promise<unknown> | null = null;
  let needsConsentRefresh = false;
  // The UMP form may be presented on a cold start and after a real background trip only. A system
  // prompt (ATT, Face ID) only makes the app inactive; re-presenting the form then could stack it
  // under another screen where it stays hidden and holds focus (App Review 2.1(a), Options 2.0.3).
  let mayPresentConsentForm = true;
  const flow = deps.flow;
  let umpFailed = false;
  let formOwed = false;
  let retries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  /** Flow only. The answer counts for collection even when an app-state change makes it stale for ads. */
  async function reportUmp(api: NativeAdsApi, info: ConsentInfo): Promise<void> {
    if (!flow) return;
    formOwed = info.status === 'REQUIRED';
    let storage: boolean | undefined;
    if (info.status === 'OBTAINED') {
      try { storage = (await api.AdsConsent.getUserChoices()).storeAndAccessInformationOnDevice === true; } catch { /* Unknown. */ }
    }
    flow.onUmp({ status: info.status, storage });
  }
  function umpSucceeded(): void {
    umpFailed = false;
    retries = 0;
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  }
  /**
   * No answer from UMP, mostly because there is no network. It is asked again after a while and on every return
   * to the app. Returns UMP's own state from an earlier run when that has an answer: it stays valid meanwhile.
   */
  async function umpUpdateFailed(api: NativeAdsApi): Promise<ConsentInfo | null> {
    umpFailed = true;
    flow?.prompts.settle('ump');
    const wait = (deps.retryMs ?? RETRY_MS)[retries];
    if (!retryTimer && wait !== undefined) {
      retries += 1;
      retryTimer = setTimeout(() => { retryTimer = null; retryUmp(); }, wait);
    }
    try {
      const info = await api.AdsConsent.getConsentInfo?.();
      if (info && (info.status === 'OBTAINED' || info.status === 'NOT_REQUIRED')) {
        await reportUmp(api, info);
        return info;
      }
    } catch { /* Keep the last known answer. */ }
    return null;
  }
  function retryUmp(): void {
    if (!umpFailed || AppState.currentState !== 'active' || consentUpdate || privacyUpdate) return;
    const api = getNativeAdsApi();
    if (!api) return;
    if (deps.canRequestAdsForEntitlement() && deps.canUseAppAds()) {
      needsConsentRefresh = true;
      void initializeAdMob();
    } else void refreshConsent(api, false);
  }

  /**
   * Where GDPR applies (UMP status OBTAINED), analytics also needs the user's TCF purpose 1 (store and/or access
   * information on a device), the same rule as the News app; REQUIRED/UNKNOWN (no answer yet) is denied. Outside
   * regulated regions (NOT_REQUIRED, or an SDK without status) the app's own analytics switch decides.
   */
  let umpAllowsAnalytics = true;
  function umpAnalyticsPermission(info: ConsentInfo, choices: AdPurposeChoices | null): boolean {
    if (info.status === 'OBTAINED') return choices?.storeAndAccessInformationOnDevice === true;
    if (info.status === 'REQUIRED' || info.status === 'UNKNOWN') return false;
    return true;
  }
  function analyticsAllowed(ready: boolean): boolean {
    return ready && deps.analytics.getAnalyticsConsent() === true && umpAllowsAnalytics;
  }

  function getAdConsentSnapshot(): TrackingAdConsent { return snapshot; }
  function subscribeAdConsent(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
  function publish(next: TrackingAdConsent): void {
    snapshot = Object.freeze({
      ...next,
      ...(Platform.OS === 'ios' ? {
        trackingStatus: next.trackingStatus ?? 'pending',
        trackingAuthorized: next.trackingAuthorized === true, requestEpoch: generation,
      } : {}),
      analyticsStorage: analyticsAllowed(next.ready),
    });
    for (const listener of listeners) {
      try { listener(); } catch { /* A consumer cannot block withdrawal. */ }
    }
  }
  deps.analytics.subscribeAnalyticsConsent(() => {
    if (snapshot.analyticsStorage !== analyticsAllowed(snapshot.ready)) publish(snapshot);
  });
  function canRequestNow(): boolean {
    return canUseAdRequest(snapshot, Platform.OS, AppState.currentState === 'active');
  }
  function getNativeAdsApi(): NativeAdsApi | null {
    try { return deps.loadNativeAdsApi(); } catch { return null; }
  }
  async function applyInfo(api: NativeAdsApi, info: ConsentInfo, revision: number, requireChoices = false, interactive = true): Promise<void> {
    let choices: AdPurposeChoices | null = null;
    try { choices = await api.AdsConsent.getUserChoices(); } catch (error) {
      // A failed user-initiated refresh must not be reported as shown/not-required.
      if (requireChoices) throw error;
      /* Unknown purposes deny on startup. */
    }
    if (revision !== generation) return;
    umpAllowsAnalytics = umpAnalyticsPermission(info, choices);
    const consent: TrackingAdConsent = { ...resolveAdConsent(info.canRequestAds, choices), purposesApply: info.status !== 'NOT_REQUIRED' };
    if (!interactive) {
      // Analytics-only pass (no ad is about to load): publish the stored UMP answer so analytics can start,
      // but never show the UMP form or the ATT prompt here. Ads stay off on iOS until the interactive pass
      // has asked ATT; a form that is still owed (EEA, first run) is shown by the next ad initialization.
      needsConsentRefresh = Platform.OS === 'ios' || info.isConsentFormAvailable;
      publish(Platform.OS === 'ios' ? {
        ...consent, canRequestAds: false, adStorage: false, adUserData: false, adPersonalization: false,
        trackingAuthorized: false, trackingStatus: 'pending', requestEpoch: generation,
      } : consent);
      return;
    }
    if (Platform.OS === 'ios') publish({
      ...consent, canRequestAds: false, adStorage: false, adUserData: false, adPersonalization: false,
      trackingAuthorized: false, trackingStatus: 'pending', requestEpoch: generation,
    });
    const trackingStatus = Platform.OS === 'ios' && info.canRequestAds
      ? await resolveTrackingAuthorization(flow && {
        // The welcome guide may have opened while UMP was asked: not on top of it.
        claim: async () => deps.canUseAppAds() && flow.prompts.request('att'), release: () => flow.prompts.release('att'),
      }) : 'pending';
    if (trackingStatus !== 'pending' || !info.canRequestAds) flow?.prompts.settle('att');
    const trackingAuthorized = trackingStatus === 'granted';
    if (revision !== generation) return;
    needsConsentRefresh = false;
    publish(Platform.OS === 'ios' ? {
      ...consent,
      canRequestAds: consent.canRequestAds && AppState.currentState === 'active',
      adStorage: consent.adStorage,
      adUserData: consent.adUserData && trackingAuthorized,
      adPersonalization: consent.adPersonalization && trackingAuthorized,
      trackingAuthorized, trackingStatus, requestEpoch: generation,
    } : consent);
  }
  /** True when UMP has an answer to apply: consent not required, or already obtained (whatever the choices). */
  function hasConsentAnswer(info: ConsentInfo): boolean {
    if (info.status) return info.status === 'NOT_REQUIRED' || info.status === 'OBTAINED';
    return info.canRequestAds || !info.isConsentFormAvailable;
  }

  function refreshConsent(api: NativeAdsApi, interactive = true): Promise<void> {
    if (!consentUpdate) {
      const revision = generation;
      const pending = (async () => {
        try {
          let info = await api.AdsConsent.requestInfoUpdate({ tagForUnderAgeOfConsent: false, ...umpDebugOptions(deps.umpDebugEnv?.() ?? {}) });
          umpSucceeded();
          if (flow) {
            umpFailed = info.status === 'UNKNOWN'; // tried again on the next return to the app
            await reportUmp(api, info);
            if (info.status !== 'REQUIRED') flow.prompts.settle('ump');
          }
          if (revision !== generation) return;
          if (!interactive && !hasConsentAnswer(info)) {
            // Consent is required and not given yet (or UMP cannot tell): publish nothing, so analytics stays
            // denied until the user answers the form, which the next interactive (ad) pass shows.
            needsConsentRefresh = true;
            return;
          }
          if (interactive) {
            const presentForm = mayPresentConsentForm;
            mayPresentConsentForm = false;
            if (flow) {
              // Only an owed form takes the open's slot; the SDK shows nothing in the other cases.
              if (info.status === 'REQUIRED' && info.isConsentFormAvailable && presentForm && await flow.prompts.request('ump')) {
                try {
                  info = await withNativePresentation(() => api.AdsConsent.loadAndShowConsentFormIfRequired());
                } catch (error) { flow.prompts.release('ump'); throw error; }
                await reportUmp(api, info);
              }
              flow.prompts.settle('ump');
            } else if (info.isConsentFormAvailable && presentForm) info = await withNativePresentation(() => api.AdsConsent.loadAndShowConsentFormIfRequired());
          }
          await applyInfo(api, info, revision, false, interactive);
        } catch {
          const stored = await umpUpdateFailed(api);
          if (revision !== generation) return;
          if (stored?.canRequestAds) await applyInfo(api, stored, revision, false, interactive);
          else {
            needsConsentRefresh = false;
            publish({ ...DENIED_AD_CONSENT, ready: true,
              ...(Platform.OS === 'ios' ? { trackingStatus: 'unavailable-or-error' as const } : {}) });
          }
        }
      })();
      consentUpdate = pending;
      void pending.finally(() => { if (consentUpdate === pending) consentUpdate = null; });
    }
    return consentUpdate;
  }

  /**
   * Make the stored consent answer available to analytics even when no ad will load this session
   * (ad-free / Pro users, onboarding, update gate, any UI hold). Without this, analytics stayed denied
   * until an ad initialized, so those sessions were never counted (PR 17 follow-up, 2026-12-03).
   * Never shows the UMP form or the ATT prompt; never initializes the ads SDK.
   */
  async function initializeConsentForAnalytics(): Promise<void> {
    await deps.analytics.initializeAnalyticsConsent();
    if (snapshot.ready) return;
    if (Platform.OS === 'ios' && AppState.currentState !== 'active') return;
    const api = getNativeAdsApi();
    if (!api) return;
    if (privacyUpdate) await privacyUpdate;
    if (consentUpdate) await consentUpdate;
    if (snapshot.ready) return;
    await refreshConsent(api, false);
  }

  async function initializeAdMob(): Promise<boolean> {
    void deps.analytics.initializeAnalyticsConsent();
    if (!(deps.canRequestAdsForEntitlement() && deps.canUseAppAds())) return false;
    if (Platform.OS === 'ios' && AppState.currentState !== 'active') return false;
    const revision = generation;
    const api = getNativeAdsApi();
    if (!api) return false;
    if (privacyUpdate) await privacyUpdate;
    // Never overlap CMP operations, including the inactive/active cycle of a prompt.
    if (consentUpdate) await consentUpdate;
    if (revision !== generation || !deps.canUseAppAds() || !deps.canRequestAdsForEntitlement()) return false;
    if (!snapshot.ready || needsConsentRefresh) await refreshConsent(api);
    if (revision !== generation || !canRequestNow() || !deps.canUseAppAds() || !deps.canRequestAdsForEntitlement()) return false;
    try {
      // Single SDK initialization across callers and privacy refreshes.
      if (!sdkInitialization) {
        sdkInitialization = api.default().initialize();
      }
      await sdkInitialization;
      return revision === generation && canRequestNow() && deps.canUseAppAds() && deps.canRequestAdsForEntitlement();
    } catch { return false; }
  }

  // Register before consumers' foreground callbacks. Also invalidate on leaving
  // active: no pre-Settings cached ad can race a resume callback ahead of the read.
  if (Platform.OS === 'ios') {
    let priorState = AppState.currentState;
    AppState.addEventListener('change', (state) => {
      if (state === priorState) return;
      priorState = state;
      if (state === 'background') mayPresentConsentForm = true;
      ++generation;
      needsConsentRefresh = true;
      publish({
        ...snapshot, canRequestAds: false, adStorage: false, adUserData: false,
        adPersonalization: false, trackingAuthorized: false, trackingStatus: 'pending', requestEpoch: generation,
      });
      if (state === 'active') void initializeAdMob();
    });
  }

  AppState.addEventListener('change', (state) => { if (state === 'active') retryUmp(); });
  if (flow) {
    // iOS re-reads consent on every return (above). Android only when an owed form is still unanswered, so
    // that ads that may already load are left alone.
    flow.prompts.onNewOpen(() => {
      if (Platform.OS === 'ios' || !formOwed) return;
      mayPresentConsentForm = true;
      needsConsentRefresh = true;
      void initializeAdMob();
    });
  }

  /** Open existing UMP choices; revoke cached permissions before asynchronous work. */
  function openAdPrivacyOptions(): Promise<AdPrivacyOptionsResult> {
    if (privacyUpdate) return privacyUpdate;
    const api = getNativeAdsApi();
    ++generation;
    const revision = generation;
    const deny = () => {
      needsConsentRefresh = false;
      publish({ ...DENIED_AD_CONSENT, ready: true,
        ...(Platform.OS === 'ios' ? { trackingStatus: 'unavailable-or-error' as const } : {}) });
    };
    if (!api) {
      deny();
      return Promise.resolve({ status: 'unavailable', reason: 'sdk-unavailable' });
    }
    // Assign the shared promise and revoke before invoking even a synchronous SDK stub.
    const pending = Promise.resolve().then(async (): Promise<AdPrivacyOptionsResult> => {
      let stage: 'info-update' | 'form' | 'apply' = 'info-update';
      try {
        if (consentUpdate) await consentUpdate;
        if (revision !== generation) return { status: 'superseded' };
        const info = await api.AdsConsent.requestInfoUpdate({ tagForUnderAgeOfConsent: false, ...umpDebugOptions(deps.umpDebugEnv?.() ?? {}) });
        umpSucceeded();
        await reportUmp(api, info);
        if (revision !== generation) return { status: 'superseded' };
        if (info.privacyOptionsRequirementStatus === 'NOT_REQUIRED') {
          stage = 'apply';
          await applyInfo(api, info, revision, true);
          return revision === generation ? { status: 'not-required' } : { status: 'superseded' };
        }
        if (info.privacyOptionsRequirementStatus !== 'REQUIRED') {
          deny();
          return { status: 'unavailable', reason: 'unknown-status' };
        }
        stage = 'form';
        flow?.prompts.noteUserPrompt('ump');
        const updated = await withNativePresentation(() => api.AdsConsent.showPrivacyOptionsForm());
        if (flow) await reportUmp(api, updated);
        if (revision !== generation) return { status: 'superseded' };
        if (updated.privacyOptionsRequirementStatus !== 'REQUIRED' &&
            updated.privacyOptionsRequirementStatus !== 'NOT_REQUIRED') {
          deny();
          return { status: 'unavailable', reason: 'unknown-status' };
        }
        stage = 'apply';
        await applyInfo(api, updated, revision, true);
        return revision === generation ? { status: 'shown' } : { status: 'superseded' };
      } catch {
        if (revision !== generation) return { status: 'superseded' };
        deny();
        return { status: 'error', stage };
      }
    });
    privacyUpdate = pending;
    publish(DENIED_AD_CONSENT);
    void pending.finally(() => { if (privacyUpdate === pending) privacyUpdate = null; });
    return pending;
  }
  /** @deprecated Use the purpose snapshot. This never reports ad-request eligibility. */
  async function canRequestAdsForAnalytics(): Promise<boolean> {
    return getAdConsentSnapshot().analyticsStorage;
  }

  return {
    getAdConsentSnapshot, subscribeAdConsent, initializeConsentForAnalytics, initializeAdMob,
    openAdPrivacyOptions, canRequestAdsForAnalytics,
  };
}
export type AdMobConsent = ReturnType<typeof createAdMobConsent>;
