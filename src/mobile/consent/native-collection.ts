/**
 * Bring the native Firebase switches to the decided state. Native calls never overlap; a newer decision replaces
 * an older one that is still running, and switching off does not wait for its turn.
 */
import type { CollectionDecision } from './collection-rules';

export type AnalyticsPurposes = Readonly<{
  analytics_storage: boolean; ad_storage: boolean; ad_user_data: boolean; ad_personalization: boolean;
}>;
/** The part of @react-native-firebase/analytics this uses. */
export type AnalyticsCollector = {
  setConsent(purposes: AnalyticsPurposes): Promise<unknown>;
  setAnalyticsCollectionEnabled(enabled: boolean): Promise<unknown>;
};
/** The part of @react-native-firebase/crashlytics this uses. */
export type CrashCollector = {
  recordError(error: Error): void;
  setCrashlyticsCollectionEnabled(enabled: boolean): Promise<unknown> | void;
  sendUnsentReports(): Promise<unknown> | void;
  deleteUnsentReports(): Promise<unknown> | void;
  setAttribute?: (name: string, value: string) => Promise<unknown> | void;
};
export type AdPurposes = Readonly<{ adStorage: boolean; adUserData: boolean; adPersonalization: boolean }>;
const NO_AD_PURPOSES: AdPurposes = { adStorage: false, adUserData: false, adPersonalization: false };

/** Run `step` until what is applied equals what is wanted. A failed step waits for the next `kick`. */
function reconciler<T>(step: (target: T, isCurrent: () => boolean) => Promise<boolean>, same: (a: T, b: T) => boolean, onChange: () => void) {
  let wanted: T | null = null;
  let applied: T | null = null;
  let running = false;
  async function run(): Promise<void> {
    running = true;
    while (wanted !== null && !(applied !== null && same(applied, wanted))) {
      const target: T = wanted;
      let ok = false;
      applied = null;
      try { ok = await step(target, () => wanted === target); } catch { ok = false; }
      if (ok) applied = target;
      else if (wanted === target) break;
    }
    running = false;
    onChange();
  }
  return {
    want(next: T): void {
      if (wanted === null || !same(wanted, next)) wanted = next;
      if (!running && !(applied !== null && same(applied, wanted))) void run();
    },
    applied: (): T | null => (applied !== null && wanted !== null && same(applied, wanted) ? applied : null),
    busy: () => running,
  };
}

function lazy<T>(load: () => T | null): () => T | null {
  let value: T | null | undefined;
  return () => {
    if (value === undefined) { try { value = load(); } catch { value = null; } }
    return value;
  };
}

export function createAnalyticsApplier(load: () => AnalyticsCollector | null, onChange: () => void) {
  const native = lazy(load);
  type Target = { on: boolean; ads: AdPurposes };
  let last: boolean | null = null; // what the native switch was last told, null when that is uncertain
  let wantedOn = false;
  let withdrawals = 0;
  const purposes = ({ on, ads }: Target): AnalyticsPurposes => ({
    analytics_storage: on, ad_storage: on && ads.adStorage, ad_user_data: on && ads.adUserData,
    ad_personalization: on && ads.adPersonalization,
  });
  const loop = reconciler<Target>(async (target, isCurrent) => {
    const sdk = native();
    if (!sdk) return false;
    try {
      if (!target.on) {
        // Collection first: no signal about the changed purposes may leave the device.
        if (last !== false) { last = null; await sdk.setAnalyticsCollectionEnabled(false); last = false; }
        await sdk.setConsent(purposes(target));
        return true;
      }
      // Purposes first: the SDK starts with the right values.
      await sdk.setConsent(purposes(target));
      if (!isCurrent()) return false;
      if (last !== true) {
        const before = withdrawals;
        last = null;
        await sdk.setAnalyticsCollectionEnabled(true);
        if (before !== withdrawals) return false; // switched off while this call ran: start again
        last = true;
      }
      return true;
    } catch (error) {
      last = null;
      if (target.on) { try { await sdk.setAnalyticsCollectionEnabled(false); last = false; } catch { /* Retried on the next change. */ } }
      throw error;
    }
  }, (a, b) => JSON.stringify(purposes(a)) === JSON.stringify(purposes(b)), onChange);
  return {
    want(on: boolean, ads: AdPurposes = NO_AD_PURPOSES): void {
      // Do not queue a withdrawal behind a running call. The loop repeats it in order.
      if (!on && wantedOn && loop.busy()) {
        withdrawals += 1;
        last = null;
        void native()?.setAnalyticsCollectionEnabled(false).catch(() => undefined);
      }
      wantedOn = on;
      loop.want({ on, ads });
    },
    collecting: () => last === true,
  };
}

export function createCrashApplier(load: () => CrashCollector | null, onChange: () => void) {
  const native = lazy(load);
  const loop = reconciler<CollectionDecision>(async (target, isCurrent) => {
    const sdk = native();
    if (!sdk) return false;
    await sdk.setCrashlyticsCollectionEnabled(target === 'on');
    if (!isCurrent()) return false;
    // Reports of earlier runs. RNFirebase ignores `send` while its own flag is off, so it comes after enabling.
    if (target === 'on') await sdk.sendUnsentReports();
    if (target === 'off') await sdk.deleteUnsentReports();
    return true;
  }, (a, b) => a === b, onChange);
  return { want: loop.want, native, collecting: () => loop.applied() === 'on' };
}
