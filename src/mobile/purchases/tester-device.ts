/**
 * The hidden "this phone belongs to the team" switch (Developer tools). When on, the phone's
 * test-or-real label is `internal` in RevenueCat and in analytics, so the team's own phones never
 * count as real users in Grafana or RevenueCat charts. Stored on the device only.
 *
 * `apply` is `setTesterDevice` from @dappgo/revenuecat-env (it re-tags RevenueCat when already configured).
 * Call `hydrate()` at launch before RevenueCat is configured and before the first analytics event.
 */

export const TESTER_DEVICE_KEY = 'dappgo.testerDevice';

type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export function createTesterDevice(deps: { storage: () => Storage; apply: (on: boolean) => unknown }) {
  let on = false;
  let hydration: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of listeners) { try { listener(); } catch { /* observers only */ } } };

  async function applySafely(value: boolean): Promise<void> {
    try { await deps.apply(value); } catch { /* the label still applies to analytics */ }
  }

  /** Read the saved switch once per launch; later calls wait for the same read. */
  function hydrate(): Promise<void> {
    hydration ??= (async () => {
      let saved = false;
      try { saved = (await deps.storage().getItem(TESTER_DEVICE_KEY)) === '1'; } catch { /* unreadable: not a tester */ }
      if (saved && !on) { on = true; await applySafely(true); notify(); }
    })();
    return hydration;
  }

  async function setTester(next: boolean): Promise<void> {
    await hydrate();
    if (next === on) return;
    on = next;
    // Apply first (the label changes synchronously; a RevenueCat re-tag continues in the background),
    // so listeners that read the label see the new value.
    const applying = applySafely(next);
    notify();
    try {
      if (next) await deps.storage().setItem(TESTER_DEVICE_KEY, '1');
      else await deps.storage().removeItem(TESTER_DEVICE_KEY);
    } catch { /* this launch still uses the new value */ }
    await applying;
  }

  return {
    hydrate,
    setTester,
    isTester: () => on,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
