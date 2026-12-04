import { useEffect, useSyncExternalStore } from 'react';
import type { KeyValueStorage } from '../storage/key-value-storage';

/**
 * The free trial of the valuation page: one week of the full page with no
 * payment method. The data gateway issues a signed pass; the device keeps it
 * and sends it with each valuation request. The gateway, not this file,
 * decides whether a pass is still good.
 *
 * The pass is kept in the keychain and mirrored to app storage. The mirror is
 * there because a keychain can refuse a read or a write (a build without the
 * keychain entitlement, a store that is not ready yet at launch): before the
 * mirror, such a refusal read as "no trial started", the offer came back after
 * a restart and the gateway issued a second pass. The pass is an anonymous,
 * signed, time-limited token, not a credential, so app storage is acceptable.
 */
export const TRIAL_DAYS = 7;
export const TRIAL_HEADER = 'X-DappGo-Trial';
const STORAGE_KEY = 'valuation_trial_v1';
const MIRROR_KEY = 'dappgo_valuation_trial_v1'; // gitleaks:allow (AsyncStorage key name, not a secret)
const DAY_MS = 86_400_000;
/** Waits between read attempts when a store refuses a read at launch. */
const READ_RETRY_MS = [250, 1000];

export type TrialSnapshot =
  | { status: 'loading' }
  /** No trial was ever started on this device. */
  | { status: 'none' }
  | { status: 'active'; pass: string; expiresAt: number }
  | { status: 'expired'; expiresAt: number };
export type TrialStartResult = 'started' | 'unavailable' | 'busy' | 'network';
type StoredTrial = { pass: string; expiresAt: number };
/** What one store said: a pass, nothing stored, or a refusal (unknown). */
type ReadResult = StoredTrial | 'empty' | 'failed';

/** The gateway's answer to a trial request (a fetch Response is one). */
export interface TrialPassResponse {
  status: number;
  ok: boolean;
  json(): Promise<unknown>;
}

/** What the trial needs from the app. */
export interface ValuationTrialDeps {
  /** Keychain (expo-secure-store wrapper). A read may throw while the keychain is not ready. */
  secureKeys: { get(key: string): Promise<string | null | undefined>; set(key: string, value: string): Promise<void> };
  /** App storage that mirrors the pass; null where there is none (web). */
  mirror(): KeyValueStorage | null;
  /**
   * Ask the data gateway for a pass (GET /markets/<market>/valuation/v2/trial with the
   * build-channel header). Return null when this build has no data API.
   */
  requestPass(): Promise<TrialPassResponse> | null;
  /** analytics: trial_expired once per trial. */
  logTrialExpiredOnce(expiresAt: number): void | Promise<unknown>;
}

export interface ValuationTrial {
  /** Read the stored pass once per app run (again when every store refused the read). */
  loadTrial(): Promise<void>;
  getTrialSnapshot(): TrialSnapshot;
  subscribeTrial(listener: () => void): () => void;
  /** The pass to send with a valuation request, or null. */
  trialPassNow(now?: number): string | null;
  /** Ask the gateway for a pass, once per device; taps while a request runs share it. */
  startTrial(): Promise<TrialStartResult>;
  useValuationTrial(): TrialSnapshot;
  /** Test seam: forget everything read or started in this run. */
  resetTrialForTests(): void;
}

function parse(raw: string): StoredTrial | null {
  try {
    const value = JSON.parse(raw) as { pass?: unknown; expiresAt?: unknown };
    return typeof value.pass === 'string' && value.pass.length > 0 && value.pass.length <= 256
      && typeof value.expiresAt === 'number' && Number.isFinite(value.expiresAt)
      ? { pass: value.pass, expiresAt: value.expiresAt } : null;
  } catch {
    return null;
  }
}

/** The later-ending of two passes, so a stale copy never shortens a running trial. */
function later(a: StoredTrial | null, b: StoredTrial | null): StoredTrial | null {
  if (!a) return b;
  if (!b) return a;
  return b.expiresAt > a.expiresAt ? b : a;
}

/** Whole days left, counting a started day as a day: 6.2 days reads as 7. */
export function trialDaysLeft(expiresAt: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((expiresAt - now) / DAY_MS));
}

/** One trial per app; the app passes its keychain, mirror, gateway request and analytics. */
export function createValuationTrial(deps: ValuationTrialDeps): ValuationTrial {
  let stored: StoredTrial | null = null;
  let loaded = false;
  /** True when no store could be read: "no trial" is then a guess, not an answer. */
  let readFailed = false;
  let loading: Promise<void> | null = null;
  let starting: Promise<TrialStartResult> | null = null;
  let snapshot: TrialSnapshot = { status: 'loading' };
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>();

  function publish(now = Date.now()): void {
    const next: TrialSnapshot = !loaded
      ? { status: 'loading' }
      : !stored
        ? { status: 'none' }
        : stored.expiresAt > now
          ? { status: 'active', pass: stored.pass, expiresAt: stored.expiresAt }
          : { status: 'expired', expiresAt: stored.expiresAt };
    if (timer) clearTimeout(timer);
    timer = null;
    // Flip to "expired" when the pass runs out while the app is open (timers are capped near 24 days).
    if (next.status === 'active') timer = setTimeout(() => publish(), Math.min(next.expiresAt - now + 500, 2_000_000_000));
    if (JSON.stringify(next) === JSON.stringify(snapshot)) return;
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  async function readKeychain(): Promise<ReadResult> {
    try {
      const raw = await deps.secureKeys.get(STORAGE_KEY);
      return raw ? parse(raw) ?? 'empty' : 'empty';
    } catch {
      return 'failed';
    }
  }
  async function readMirror(): Promise<ReadResult> {
    const mirror = deps.mirror();
    if (!mirror) return 'empty';
    try {
      const raw = await mirror.getItem(MIRROR_KEY);
      return raw ? parse(raw) ?? 'empty' : 'empty';
    } catch {
      return 'failed';
    }
  }


  /** Both stores, retried while every store refuses; repairs a store that lost its copy. */
  async function readStores(): Promise<{ value: StoredTrial | null; failed: boolean }> {
    for (let attempt = 0; ; attempt += 1) {
      const [keychain, mirror] = await Promise.all([readKeychain(), readMirror()]);
      const value = later(typeof keychain === 'object' ? keychain : null, typeof mirror === 'object' ? mirror : null);
      const failed = keychain === 'failed' && mirror === 'failed';
      if (value || !failed || attempt >= READ_RETRY_MS.length) {
        if (value && (keychain === 'empty' || mirror === 'empty')) void writeStores(value);
        return { value, failed: !value && failed };
      }
      await new Promise((resolve) => setTimeout(resolve, READ_RETRY_MS[attempt]));
    }
  }

  /** Keep the pass in both stores; true when at least one kept it. */
  async function writeStores(value: StoredTrial): Promise<boolean> {
    const text = JSON.stringify(value);
    const mirror = deps.mirror();
    const results = await Promise.allSettled([
      deps.secureKeys.set(STORAGE_KEY, text),
      mirror ? Promise.resolve(mirror.setItem(MIRROR_KEY, text)) : Promise.reject(new Error('no mirror on web')),
    ]);
    return results.some((result) => result.status === 'fulfilled');
  }

  /**
   * Read the stored pass once per app run. When every store refused the read,
   * the next call reads again instead of trusting the guess.
   */
  function loadTrial(): Promise<void> {
    if (loading && loaded && readFailed) loading = null;
    loading ??= readStores().then(({ value, failed }) => {
      stored = later(stored, value);
      readFailed = failed && !stored;
      loaded = true;
      publish();
      // First open after the trial ended (once per trial; the helper remembers which).
      if (snapshot.status === 'expired') void Promise.resolve(deps.logTrialExpiredOnce(snapshot.expiresAt)).catch(() => undefined);
    });
    return loading;
  }

  function getTrialSnapshot(): TrialSnapshot {
    return snapshot;
  }
  function subscribeTrial(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
  /** The pass to send with a valuation request, or null. */
  function trialPassNow(now = Date.now()): string | null {
    return stored && stored.expiresAt > now ? stored.pass : null;
  }

  /**
   * Ask the gateway for a pass. A device asks once: with a pass already stored,
   * running or ended, nothing is requested. Taps while a request runs share it.
   */
  function startTrial(): Promise<TrialStartResult> {
    starting ??= requestTrial().finally(() => { starting = null; });
    return starting;
  }

  async function requestTrial(): Promise<TrialStartResult> {
    await loadTrial();
    if (stored) return stored.expiresAt > Date.now() ? 'started' : 'unavailable';
    let pending: Promise<TrialPassResponse> | null;
    try {
      pending = deps.requestPass();
    } catch {
      return 'network';
    }
    if (!pending) return 'unavailable';
    let response: TrialPassResponse;
    try {
      response = await pending;
    } catch {
      return 'network';
    }
    if (response.status === 429) return 'busy';
    if (response.status === 404) return 'unavailable';
    if (!response.ok) return 'network';
    let body: { pass?: unknown; expires_at?: unknown };
    try {
      body = (await response.json()) as { pass?: unknown; expires_at?: unknown };
    } catch {
      return 'network';
    }
    const value = parse(JSON.stringify({ pass: body.pass, expiresAt: typeof body.expires_at === 'number' ? body.expires_at * 1000 : null }));
    if (!value || value.expiresAt <= Date.now()) return 'network';
    stored = value;
    readFailed = false;
    publish();
    // The trial already runs; if neither store keeps the pass it ends with this app run.
    await writeStores(value);
    return 'started';
  }

  function useValuationTrial(): TrialSnapshot {
    useEffect(() => { void loadTrial(); }, []);
    return useSyncExternalStore(subscribeTrial, getTrialSnapshot, getTrialSnapshot);
  }

  /** Test seam: forget everything read or started in this run. */
  function resetTrialForTests(): void {
    stored = null;
    loaded = false;
    readFailed = false;
    loading = null;
    starting = null;
    if (timer) clearTimeout(timer);
    timer = null;
    snapshot = { status: 'loading' };
  }

  return { loadTrial, getTrialSnapshot, subscribeTrial, trialPassNow, startTrial, useValuationTrial, resetTrialForTests };
}
