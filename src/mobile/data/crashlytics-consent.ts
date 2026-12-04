/**
 * Crash reports use the same gate as Firebase analytics_storage: the Settings switch must be on AND
 * the published ad consent must allow analytics. In GDPR regions (EEA/UK/CH) that needs a UMP answer
 * with TCF purpose 1, because Crashlytics stores an installation ID on the device. Before the consent
 * snapshot is ready, collection stays off. The app passes its Crashlytics loader and consent sources.
 */
export type CrashlyticsInstance = {
  recordError(error: Error): void;
  setCrashlyticsCollectionEnabled(enabled: boolean): Promise<unknown> | void;
  setAttribute?: (name: string, value: string) => Promise<unknown> | void;
};

export interface CrashlyticsConsentDeps {
  /** Lazily load native Crashlytics; null where it is not available (web, tests, Expo Go). */
  loadCrashlytics(): CrashlyticsInstance | null;
  /** The Settings analytics switch (first-party choice). */
  analyticsSwitch: { get(): boolean; hydrated(): boolean; subscribe(listener: () => void): () => void };
  /** The published ad consent snapshot (UMP / ATT). */
  adConsent: { get(): { ready?: boolean; analyticsStorage?: boolean }; subscribe(listener: () => void): () => void };
}

export interface CrashlyticsConsent {
  /**
   * Keep native Crashlytics disabled until the first-party analytics choice has been hydrated, then
   * mirror that choice for the lifetime of the app. Returns a stop function.
   */
  initializeCrashlyticsConsent(): () => void;
  /** Record a consent-gated non-fatal with the static screen/section context only. */
  recordError(error: Error, screen?: string): void;
}

export function createCrashlyticsConsent(deps: CrashlyticsConsentDeps): CrashlyticsConsent {
  let instance: CrashlyticsInstance | null | undefined;
  function load(): CrashlyticsInstance | null {
    if (instance !== undefined) return instance;
    try { instance = deps.loadCrashlytics(); } catch { instance = null; }
    return instance;
  }

  function isCollectionAllowed(): boolean {
    if (!deps.analyticsSwitch.hydrated() || !deps.analyticsSwitch.get()) return false;
    const consent = deps.adConsent.get();
    return consent.ready === true && consent.analyticsStorage === true;
  }

  function initializeCrashlyticsConsent(): () => void {
    const crashlytics = load();
    if (!crashlytics) return () => {};

    let active = true;
    let queue: Promise<void> = Promise.resolve();
    const applyConsent = () => {
      const enabled = isCollectionAllowed();
      queue = queue
        .then(async () => {
          if (!active) return;
          try {
            await crashlytics.setCrashlyticsCollectionEnabled(enabled);
          } catch {
            // A later consent notification can retry the native transition.
          }
        })
        .catch(() => {
          // Keep future consent changes serialized after an unexpected rejection.
        });
    };

    const unsubscribeSwitch = deps.analyticsSwitch.subscribe(applyConsent);
    const unsubscribeConsent = deps.adConsent.subscribe(applyConsent);
    // Native config also defaults to off; this first call makes the JS boundary
    // explicit before asynchronous consent hydration completes.
    applyConsent();

    return () => {
      active = false;
      unsubscribeSwitch();
      unsubscribeConsent();
    };
  }

  function recordError(error: Error, screen = 'unnamed'): void {
    if (!isCollectionAllowed()) return;
    const crashlytics = load();
    if (!crashlytics) return;
    try {
      if (crashlytics.setAttribute) {
        void Promise.resolve(crashlytics.setAttribute('screen', screen)).catch(() => {});
      }
      crashlytics.recordError(error);
    } catch {
      // Diagnostics must never change the existing error UI or app flow.
    }
  }

  return { initializeCrashlyticsConsent, recordError };
}
