import { FullscreenAdmission, type AdmissionToken, type FullscreenFormat, type FullscreenTrigger } from './admission';
import type { AdLifecycle } from './telemetry';
import { startStartupAppOpenController } from './startup-app-open-controller';

const INITIAL_RETRY_MS = 30_000;
const MAX_RETRY_MS = 10 * 60 * 1000;
const MAX_CONSECUTIVE_FAILURES = 5;
const INTERSTITIAL_PRELOAD_MS = 4 * 60 * 1000;
const INTERSTITIAL_ELIGIBLE_MS = 5 * 60 * 1000;

export type FullscreenAdEvent = 'loaded' | 'opened' | 'closed' | 'error' | 'clicked' | 'paid';
export type FullscreenAd = {
  load(): void;
  show(): Promise<void>;
  subscribe(listener: (event: FullscreenAdEvent, payload?: unknown) => void): () => void;
};
type Consent = { canRequestAds: boolean; adStorage: boolean; adUserData: boolean; adPersonalization: boolean };
export type FullscreenDependencies = {
  format: FullscreenFormat;
  admission: FullscreenAdmission;
  prepare(): Promise<{ launchCount: number }>;
  initialize(): Promise<boolean>;
  consent(): Consent;
  subscribeConsent(listener: () => void): () => void;
  foreground(): boolean;
  background?(): boolean;
  // Omitted/unknown routes deny app-open; evaluated again at presentation time.
  appOpenRouteAllowed?(): boolean;
  subscribeForeground(listener: (active: boolean) => void): () => void;
  create(): FullscreenAd;
  persistExposure(timestamp: number): void;
  reporter(startup: boolean, trigger?: FullscreenTrigger): (event: AdLifecycle, paid?: unknown) => void;
  now(): number;
  // Explicit startup-only mode never reuses cold-start inventory on warm resumes.
  appOpenMode?: 'legacy' | 'startup-only';
  startupDecision?(): 'pending' | 'allowed' | 'denied';
  // Identity/privacy/SDK preparation has its own budget, before inventory loading.
  startupReadinessMs?: number;
  startupWindowMs: number;
  /** Launch number (1-based) from which App Open may load and show in resume mode. Default 3. */
  appOpenMinimumLaunches?: number;
  /**
   * Interstitial only: the first request waits for a demand (refreshInventory() when the user
   * opens a research detail) instead of a timed preload. A demand made before the preload age
   * is dropped rather than queued. Once a demand is accepted, the session keeps inventory as
   * before (refill after close, consent changes, expiry). Timed preloads that never reached a
   * qualifying exit were ~99% of interstitial requests (AdMob show rate under 1%).
   */
  interstitialOnDemand?: boolean;
};
export type FullscreenController = {
  startupReady: Promise<void>;
  isReadyToShow(trigger?: FullscreenTrigger): boolean;
  refreshInventory(): void;
  showIfEligible(trigger?: FullscreenTrigger): Promise<boolean>;
  stop(): void;
};

/** Dependency-free lifecycle; SDK, consent, clocks and persistence are injected. */
export function startFullscreenController(deps: FullscreenDependencies): FullscreenController {
  if (deps.format === 'app_open' && deps.appOpenMode === 'startup-only') return startStartupAppOpenController(deps);
  let resolveStartup!: () => void;
  const startupReady = new Promise<void>((resolve) => { resolveStartup = resolve; });
  let stopped = false;
  let prepared = false;
  let sdkReady = false;
  let initializing = false;
  let consentGeneration = 0;
  let lastInitializationGeneration = -1;
  let launchCount = 0;
  let startupOpen = deps.startupWindowMs > 0;
  const startupDeadline = deps.now() + deps.startupWindowMs;
  let startupTimer: ReturnType<typeof setTimeout> | null = null;
  let failOpenTimer: ReturnType<typeof setTimeout> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;
  let lastFailureAt = 0;
  let nextLoadAllowedAt = 0;
  const interstitialOnDemand = deps.format === 'interstitial' && deps.interstitialOnDemand === true;
  let inventoryRequested = deps.format !== 'rewarded' && !interstitialOnDemand;
  let current: { ad: FullscreenAd; loadedAt: number | null; invalidated: boolean; remove: () => void; report: ReturnType<FullscreenDependencies['reporter']> } | null = null;
  let token: AdmissionToken | null = null;
  let activeStartedAt: number | null = deps.foreground() ? deps.now() : null;
  let activeMs = 0;
  let consentKey = JSON.stringify(deps.consent());
  const appOpenMinimumLaunches = Math.max(1, Math.floor(deps.appOpenMinimumLaunches ?? 3));

  const settleStartup = () => {
    startupOpen = false;
    if (startupTimer) clearTimeout(startupTimer);
    if (failOpenTimer) clearTimeout(failOpenTimer);
    startupTimer = failOpenTimer = null;
    resolveStartup();
  };
  if (startupOpen) startupTimer = setTimeout(() => { if (!token) settleStartup(); else startupOpen = false; }, deps.startupWindowMs);
  else settleStartup();

  const clear = () => {
    current?.remove();
    current = null;
  };
  const release = (owned: AdmissionToken | null) => {
    if (owned) deps.admission.release(owned, deps.now());
    if (token === owned) token = null;
  };
  const cancelRetry = () => {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
  };
  const activeTime = () => activeMs + (activeStartedAt === null ? 0 : Math.max(0, deps.now() - activeStartedAt));
  const retry = () => {
    failures++;
    lastFailureAt = deps.now();
    nextLoadAllowedAt = lastFailureAt + Math.min(INITIAL_RETRY_MS * 2 ** (failures - 1), MAX_RETRY_MS);
    if (failures < MAX_CONSECUTIVE_FAILURES) load();
  };
  const eligible = (trigger: FullscreenTrigger = 'automatic') => {
    if (deps.format === 'rewarded') return trigger === 'rewarded_opt_in';
    if (deps.format === 'app_open') return launchCount >= appOpenMinimumLaunches;
    const active = activeTime();
    return Number.isFinite(active) && active >= INTERSTITIAL_ELIGIBLE_MS;
  };

  const show = async (startup = false, trigger: FullscreenTrigger = 'automatic'): Promise<boolean> => {
    const entry = current;
    if (stopped || token || !prepared || !sdkReady || !entry || entry.loadedAt === null ||
        !eligible(trigger) || !deps.consent().canRequestAds || !deps.foreground()) return false;
    if (deps.format === 'app_open' && deps.appOpenRouteAllowed?.() !== true) return false;
    const age = deps.now() - entry.loadedAt;
    if (age < 0 || age >= (deps.format === 'app_open' ? 4 : 1) * 60 * 60 * 1000) {
      clear(); load(); return false;
    }
    if (startup && (!startupOpen || deps.now() >= startupDeadline)) return false;
    const owned = deps.admission.acquire(deps.format, {
      now: deps.now(), foreground: deps.foreground(), canRequestAds: deps.consent().canRequestAds,
      safeBoundary: deps.format !== 'app_open' || deps.appOpenRouteAllowed?.() === true,
      trigger,
    });
    if (!owned) return false;
    token = owned;
    // Warm presentations keep the request's reporter and its per-ad paid dedup.
    // Startup gets its presentation placement before any paid callback is accepted.
    if (startup || deps.format === 'rewarded') entry.report = deps.reporter(startup, trigger);
    entry.report('show_attempt');
    if (startup) {
      startupOpen = false;
      // Existing startup fail-open limit only releases content, never the fullscreen mutex.
      failOpenTimer = setTimeout(settleStartup, 30_000);
    }
    try {
      await entry.ad.show();
      return true;
    } catch {
      if (current !== entry || token !== owned) return false;
      if (!stopped && !entry.invalidated) entry.report('show_failed');
      release(owned);
      clear();
      settleStartup();
      retry();
      return false;
    }
  };

  const load = (source: 'automatic' | 'refresh' | 'resume' = 'automatic') => {
    if (stopped || !prepared || !sdkReady || !deps.consent().canRequestAds || !deps.foreground() ||
        !inventoryRequested || current ||
        (deps.format === 'app_open' && launchCount < appOpenMinimumLaunches)) return;
    // Only explicit demand or a real resume may reopen exhausted inventory.
    if (failures >= MAX_CONSECUTIVE_FAILURES && source !== 'resume' &&
        !(source === 'refresh' && deps.now() - lastFailureAt >= MAX_RETRY_MS)) return;
    const preloadWait = deps.format === 'interstitial' ? INTERSTITIAL_PRELOAD_MS - activeTime() : 0;
    // An early demand is not remembered: the next detail visit asks again.
    if (interstitialOnDemand && preloadWait > 0) { inventoryRequested = false; return; }
    const delay = Math.max(0, nextLoadAllowedAt - deps.now(), preloadWait);
    if (!Number.isFinite(delay)) return;
    if (delay > 0) {
      // One timer covers backoff and the remaining foreground preload time.
      if (!retryTimer) retryTimer = setTimeout(() => { retryTimer = null; load(source); }, delay);
      return;
    }
    cancelRetry();
    const report = deps.reporter(false);
    report('request');
    try {
      const ad = deps.create();
      const entry = { ad, loadedAt: null as number | null, invalidated: false, remove: () => {}, report };
      current = entry;
      entry.remove = ad.subscribe((event, payload) => {
        if (current !== entry) return;
        // A stopped/withdrawn controller retains ONLY the terminal listeners of a
        // presentation already in progress, so another controller cannot overlap it.
        if (event === 'closed' || event === 'error') {
          if (!stopped && !entry.invalidated) entry.report(event === 'closed' ? 'closed' : token ? 'show_failed' : 'load_failed');
          const owned = token;
          release(owned);
          clear();
          settleStartup();
          if (event === 'error') retry();
          else {
            if (deps.format === 'rewarded') inventoryRequested = false;
            load();
          }
          return;
        }
        if (event === 'opened' && token) {
          const timestamp = deps.admission.impression(token, deps.now());
          if (timestamp !== null) deps.persistExposure(timestamp);
        }
        if (stopped || entry.invalidated || !deps.consent().canRequestAds) return;
        if (event === 'loaded') {
          failures = 0;
          nextLoadAllowedAt = 0;
          entry.loadedAt = deps.now();
          entry.report('loaded');
          if (deps.format === 'app_open' && startupOpen) void show(true);
        } else if (event === 'opened') entry.report('opened');
        else if (event === 'clicked') entry.report('clicked');
        else if (event === 'paid' && token) entry.report('paid', payload);
      });
      ad.load();
    } catch {
      report('load_failed');
      clear();
      settleStartup();
      retry();
    }
  };

  const removeForeground = deps.subscribeForeground((active) => {
    if (!active) {
      cancelRetry();
      if (activeStartedAt !== null) {
        activeMs += Math.max(0, deps.now() - activeStartedAt);
        activeStartedAt = null;
      }
    } else if (active && activeStartedAt === null) {
      activeStartedAt = deps.now();
      if (deps.format === 'app_open') void show();
      load('resume');
    }
  });
  const initialize = async () => {
    if (stopped || !prepared || initializing || sdkReady ||
        lastInitializationGeneration === consentGeneration ||
        (deps.format === 'app_open' && launchCount < appOpenMinimumLaunches)) return;
    initializing = true;
    const generation = consentGeneration;
    lastInitializationGeneration = generation;
    try {
      sdkReady = await deps.initialize();
      if (!sdkReady) settleStartup();
      load();
    } catch {
      sdkReady = false;
      settleStartup();
    } finally {
      initializing = false;
      // Coalesce consent changes while the SDK was pending into one latest-
      // generation attempt. A failed attempt never retries its own generation.
      if (!stopped && !sdkReady && generation !== consentGeneration &&
          deps.consent().canRequestAds) void initialize();
    }
  };
  const removeConsent = deps.subscribeConsent(() => {
    const nextKey = JSON.stringify(deps.consent());
    if (nextKey === consentKey) return;
    consentKey = nextKey;
    consentGeneration++;
    cancelRetry();
    failures = 0;
    if (deps.format === 'rewarded') inventoryRequested = false;
    // Purpose changes invalidate requests made under the previous consent.
    if (!token) clear();
    else if (current) current.invalidated = true;
    if (!deps.consent().canRequestAds) settleStartup();
    else {
      load();
      void initialize().catch(settleStartup);
    }
  });

  void (async () => {
    const state = await deps.prepare();
    if (stopped) return;
    launchCount = state.launchCount;
    prepared = true;
    // Cooldown and excluded/unknown routes already rule out startup display.
    // Release content now, including when initialize() remains pending; a later
    // safe route may permit a warm resume but never reopens this startup window.
    if (deps.format === 'app_open' && (deps.admission.isCoolingDown(deps.now()) ||
        deps.appOpenRouteAllowed?.() !== true)) settleStartup();
    if (deps.format === 'app_open' && launchCount < appOpenMinimumLaunches) { settleStartup(); return; }
    await initialize();
  })().catch(settleStartup);

  return {
    startupReady,
    isReadyToShow: (trigger = 'automatic') => {
      const entry = current;
      if (stopped || token || !prepared || !sdkReady || !entry || entry.invalidated ||
          entry.loadedAt === null || !eligible(trigger) || !deps.foreground() ||
          !deps.consent().canRequestAds) return false;
      const age = deps.now() - entry.loadedAt;
      if (!Number.isFinite(age) || age < 0 || age >= (deps.format === 'app_open' ? 4 : 1) * 60 * 60 * 1000) return false;
      return deps.admission.canAcquire(deps.format, {
        now: deps.now(), foreground: deps.foreground(), canRequestAds: deps.consent().canRequestAds,
        safeBoundary: deps.format !== 'app_open' || deps.appOpenRouteAllowed?.() === true, trigger,
      });
    },
    refreshInventory: () => {
      if (stopped || token || !deps.foreground()) return;
      if (current?.loadedAt !== null && current?.loadedAt !== undefined) {
        const age = deps.now() - current.loadedAt;
        if (!Number.isFinite(age) || age < 0 || age >= (deps.format === 'app_open' ? 4 : 1) * 60 * 60 * 1000) clear();
      }
      inventoryRequested = true;
      load('refresh');
    },
    showIfEligible: (trigger) => show(false, trigger),
    stop: () => {
      stopped = true;
      settleStartup();
      removeConsent();
      removeForeground();
      cancelRetry();
      // Native show cannot be cancelled. Keep its lock through close/error.
      if (!token) clear();
    },
  };
}

