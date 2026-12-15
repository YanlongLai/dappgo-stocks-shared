/**
 * Decides at start-up, and after every change, whether Firebase Analytics and Crashlytics may collect, and applies
 * it. Rules: docs/CONSENT.md. Native collection is off in firebase.json; this is the only place that turns it on.
 *
 * The last known UMP result is stored, so from the second launch the decision needs no network. On the first
 * launch, and whenever UMP cannot tell, the answer is "wait": nothing is sent.
 */
import { AppState } from 'react-native';
import { ANALYTICS_CONSENT_KEY, type AnalyticsConsentStorage, type createAnalyticsConsent } from '../ads/analytics-consent';
import type { AdConsentSnapshot } from '../ads/consent';
import {
  decideCollection, nextConsentRecord, NO_CONSENT_RECORD, parseConsentRecord,
  type CollectionKind, type CollectionReason, type ConsentRecord, type UmpResult,
} from './collection-rules';
import { createAnalyticsApplier, createCrashApplier, type AnalyticsCollector, type CrashCollector } from './native-collection';
import { scrubError, scrubScreen, scrubUncaughtErrors } from './scrub-error';

export const CONSENT_RECORD_ENTRY = 'dappgo-consent-record-v1';
export const CRASH_REPORT_CONSENT_KEY = 'dappgo-crash-report-consent-v1';

export type CollectionConsentDeps = {
  storage: AnalyticsConsentStorage;
  /** The app's existing switch: same key and same stored choice as before. */
  analyticsSwitch: ReturnType<typeof createAnalyticsConsent>;
  /** Null where the SDK is missing (Expo Go, web). */
  loadAnalytics: () => AnalyticsCollector | null;
  loadCrashlytics: () => CrashCollector | null;
};
export type CollectionState = Readonly<{
  /** What the Settings switch shows: allowed by the switch and by the region's rule. */
  on: boolean;
  reason: CollectionReason;
  /** The native SDK confirmed it is on. Events may be logged. */
  collecting: boolean;
}>;
export type CollectionSnapshot = Readonly<{
  /** The privacy form is answered (either way), or this region needs none. False while not known, and
   * for good when this user never gets the form (no ads) or the consent check is blocked: nothing the user asked for may wait for it. */
  answered: boolean;
  hydrated: boolean; region: ConsentRecord['region']; analytics: CollectionState; crash: CollectionState; saveError: boolean;
}>;

export function createCollectionConsent(deps: CollectionConsentDeps) {
  let record = NO_CONSENT_RECORD;
  let crashOn = false;
  let hydrated = false;
  let crashSaveError = false;
  let earlyUmp: UmpResult[] = [];
  let ads: Pick<AdConsentSnapshot, 'adStorage' | 'adUserData' | 'adPersonalization'> | undefined;
  let starting: Promise<void> | null = null;
  let writes: Promise<unknown> = Promise.resolve();
  const listeners = new Set<() => void>();
  const analytics = createAnalyticsApplier(deps.loadAnalytics, () => refresh());
  const crash = createCrashApplier(deps.loadCrashlytics, () => refresh());
  let snapshot = compute();

  function compute(): CollectionSnapshot {
    const state = (kind: CollectionKind, switchOn: boolean, collecting: boolean): CollectionState => {
      const { decision, reason } = hydrated ? decideCollection(record, kind, switchOn) : { decision: 'wait', reason: 'waiting' as const };
      return { on: decision === 'on', reason, collecting: decision === 'on' && collecting };
    };
    return {
      answered: hydrated && (record.region === 'not-required' || (record.region === 'required' && record.answer !== 'none')),
      hydrated, region: record.region,
      analytics: state('analytics', deps.analyticsSwitch.getAnalyticsConsent(), analytics.collecting()),
      crash: state('crash', crashOn, crash.collecting()),
      saveError: crashSaveError || deps.analyticsSwitch.getAnalyticsConsentSaveError(),
    };
  }
  function refresh(): void {
    const next = compute();
    if (JSON.stringify(next) === JSON.stringify(snapshot)) return;
    snapshot = next;
    for (const listener of [...listeners]) { try { listener(); } catch { /* Withdrawal must reach the others. */ } }
  }
  function apply(): void {
    if (!hydrated) return;
    const usage = decideCollection(record, 'analytics', deps.analyticsSwitch.getAnalyticsConsent()).decision;
    refresh(); // closes the JS gate before the native calls
    analytics.want(usage === 'on', ads);
    crash.want(decideCollection(record, 'crash', crashOn).decision);
    refresh();
  }

  /** Never leave an older, wider answer behind when a write fails. */
  function write(key: string, value: string): Promise<boolean> {
    const pending = writes.then(async () => {
      try { await deps.storage.setItem(key, value); return true; } catch {
        try { await deps.storage.removeItem(key); } catch { /* Nothing more to do. */ }
        return false;
      }
    });
    writes = pending;
    return pending;
  }
  async function saveCrash(): Promise<void> {
    const wantedOn = crashOn;
    const value = JSON.stringify({ on: crashOn, analyticsSeen: deps.analyticsSwitch.getAnalyticsConsent() });
    const ok = await write(CRASH_REPORT_CONSENT_KEY, value);
    crashSaveError = !ok;
    // An "on" that cannot be stored does not count, like the analytics switch.
    if (!ok && wantedOn && crashOn) { crashOn = false; apply(); }
    refresh();
  }

  async function hydrate(): Promise<void> {
    await deps.analyticsSwitch.initializeAnalyticsConsent();
    const read = async (key: string): Promise<string | null | undefined> => {
      try { return await deps.storage.getItem(key); } catch { return undefined; }
    };
    const [storedRecord, storedCrash, storedAnalytics] = await Promise.all([
      read(CONSENT_RECORD_ENTRY), read(CRASH_REPORT_CONSENT_KEY), read(ANALYTICS_CONSENT_KEY),
    ]);
    record = parseConsentRecord(storedRecord ?? null) ?? NO_CONSENT_RECORD;
    const analyticsOn = deps.analyticsSwitch.getAnalyticsConsent();
    let save = false;
    if (storedCrash === null && storedAnalytics !== undefined) {
      // First run with two switches: one switch covered both before, so "off" covers crash reports too.
      crashOn = analyticsOn;
      save = true;
    } else if (storedCrash) {
      try {
        const value = JSON.parse(storedCrash) as { on?: unknown; analyticsSeen?: unknown };
        crashOn = value.on === true;
        // Analytics was switched off by an older version or with this flow off, where that switch covers both.
        if (crashOn && !analyticsOn && value.analyticsSeen === true) { crashOn = false; save = storedAnalytics !== undefined; }
      } catch { crashOn = false; }
    } // Unreadable storage: off for this run, nothing is written, the stored choice survives.
    hydrated = true;
    for (const ump of earlyUmp) record = nextConsentRecord(record, ump);
    if (earlyUmp.length) void write(CONSENT_RECORD_ENTRY, JSON.stringify(record));
    earlyUmp = [];
    if (save) void saveCrash();
  }

  /** Call once, before anything loads Firebase. Resolves once the last known answer is being applied. */
  function start(): Promise<void> {
    if (!starting) {
      starting = hydrate().then(() => {
        crash.native(); // Crashlytics installs its handler on load; ours goes in front of it.
        scrubUncaughtErrors();
        deps.analyticsSwitch.subscribeAnalyticsConsent(() => { void saveCrash(); apply(); });
        // A failed native call gets another chance whenever the app comes back.
        AppState.addEventListener('change', (state) => { if (state === 'active') apply(); });
        apply();
      });
    }
    return starting;
  }

  /** From the UMP module, in the order the results came in. Errors are not reported: the last answer stays. */
  function noteUmp(ump: UmpResult): void {
    if (!hydrated) { earlyUmp.push(ump); return; }
    const next = nextConsentRecord(record, ump);
    if (JSON.stringify(next) !== JSON.stringify(record)) {
      record = next;
      void write(CONSENT_RECORD_ENTRY, JSON.stringify(record));
    }
    apply();
  }

  /** Keep Firebase's ad purposes equal to the published ad consent. They never switch collection on. */
  function noteAdConsent(consent: AdConsentSnapshot): void {
    ads = { adStorage: consent.adStorage, adUserData: consent.adUserData, adPersonalization: consent.adPersonalization };
    apply();
  }

  /**
   * A Settings switch. 'needs-form': the choice is stored, but this region's answer does not allow it yet;
   * open the UMP privacy options.
   */
  async function setSwitch(kind: CollectionKind, on: boolean): Promise<'applied' | 'needs-form'> {
    await start();
    // Outside the region this is the explicit yes that ends an earlier refusal, for this switch only.
    if (on && record.region === 'not-required' && record.refused[kind]) {
      record = { ...record, refused: { ...record.refused, [kind]: false } };
      void write(CONSENT_RECORD_ENTRY, JSON.stringify(record));
    }
    if (kind === 'analytics') await deps.analyticsSwitch.setAnalyticsConsent(on);
    else { crashOn = on; apply(); await saveCrash(); }
    apply();
    return on && record.region === 'required' && record.answer !== 'allowed' ? 'needs-form' : 'applied';
  }

  /** A non-fatal, without its message's content. Dropped unless crash reports are on. */
  function recordError(error: Error, screen = 'unnamed'): void {
    if (!snapshot.crash.collecting) return;
    const sdk = crash.native();
    try {
      void Promise.resolve(sdk?.setAttribute?.('screen', scrubScreen(screen))).catch(() => undefined);
      sdk?.recordError(scrubError(error));
    } catch { /* Diagnostics never change the app's flow. */ }
  }

  return {
    start, noteUmp, noteAdConsent, recordError,
    setAnalytics: (on: boolean) => setSwitch('analytics', on),
    setCrashReports: (on: boolean) => setSwitch('crash', on),
    getSnapshot: (): CollectionSnapshot => snapshot,
    subscribe: (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
export type CollectionConsent = ReturnType<typeof createCollectionConsent>;
