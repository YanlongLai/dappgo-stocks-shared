import { createOfflineCache, type OfflineCache } from '../data/offline-cache';
import { publicJsonRequest } from '../data/public-request';
import type { GetStorage } from '../storage/key-value-storage';
import { evaluateFeature, parseFeatureDocument, type FeatureDefinition, type FeatureDocument } from './feature-document';

export const FEATURES_INTERVAL_MS = 30 * 60 * 1000;
export const FEATURES_TIMEOUT_MS = 10_000;
export const FEATURES_READY_CAP_MS = 500;
export const FEATURES_STORAGE_KEY = 'dappgo.remote-features.v1';
const MAX_DOCUMENT_LENGTH = 32_768;

/** React Native's AppState, structurally. */
export type AppStateSource = {
  currentState: string | null;
  addEventListener(type: 'change', listener: (state: string) => void): { remove(): void };
};

export type RemoteFeaturesOptions<K extends string> = Readonly<{
  /** This app's features.json. */
  url: string;
  /** Installed native version (x.y.z). */
  version: string | null | undefined;
  /** Every key this build knows, with its compiled default. */
  features: Readonly<Record<K, FeatureDefinition>>;
  getStorage: GetStorage;
  fetcher: typeof fetch;
  /** Test builds only: accept `overrides` and `setOverride`. Default false, so a store build ignores both. */
  allowOverrides?: boolean;
  /** Initial overrides, e.g. from a CI build variable. */
  overrides?: Readonly<Partial<Record<K, boolean>>>;
  storageKey?: string;
  timeoutMs?: number;
  intervalMs?: number;
  readyCapMs?: number;
  now?: () => number;
}>;

/**
 * Remote feature switches for one app; create it once at module level. A session is one JS process.
 * A value is frozen when first read after hydration, so a later refresh shows at the next cold start;
 * only a `killSwitch` feature may still go from on to off. Every failure keeps the last known values.
 */
export class RemoteFeatures<K extends string> {
  private document: FeatureDocument | null = null;
  private readonly definitions: ReadonlyMap<string, FeatureDefinition>;
  private readonly frozen = new Map<K, boolean>();
  private readonly overrides = new Map<K, boolean>();
  private readonly listeners = new Set<() => void>();
  private readonly cache: OfflineCache;
  private readonly storageKey: string;
  private readonly intervalMs: number;
  private settled = false;
  private refreshed = false;
  private hydration?: Promise<void>;
  private inFlight?: Promise<void>;
  private lastAttempt?: number;
  private timer?: ReturnType<typeof setTimeout>;
  private foreground = false;
  private stopCurrent?: () => void;

  constructor(private readonly options: RemoteFeaturesOptions<K>) {
    this.definitions = new Map(Object.entries<FeatureDefinition>(options.features));
    this.cache = createOfflineCache(options.getStorage);
    this.storageKey = options.storageKey ?? FEATURES_STORAGE_KEY;
    this.intervalMs = options.intervalMs ?? FEATURES_INTERVAL_MS;
    for (const key of Object.keys(options.overrides ?? {}) as K[]) this.setOverride(key, options.overrides![key] ?? null);
  }

  /** Synchronous read. Before hydration settles it returns the compiled default and freezes nothing. */
  isEnabled = (key: K): boolean => {
    const override = this.overrides.get(key);
    if (override !== undefined) return override;
    const known = this.frozen.get(key);
    if (known !== undefined) return known;
    const fallback = this.definitions.get(key)?.default ?? false;
    if (!this.settled || !this.definitions.has(key)) return fallback;
    const value = evaluateFeature(this.document, key, this.options.version, fallback);
    this.frozen.set(key, value);
    return value;
  };

  /** For useSyncExternalStore(features.subscribe, () => features.isEnabled(key)). */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  /** Resolves once the stored document is loaded, or after the cap. Never rejects, never waits for the network. */
  ready = (): Promise<void> => this.hydration ??= this.hydrate();

  /** Hydrates, then refreshes now, on return to the foreground and every interval while there. Returns stop. */
  start = (appState?: AppStateSource): (() => void) => {
    if (this.stopCurrent) return this.stopCurrent;
    void this.ready();
    const onState = (state: string | null) => {
      this.foreground = state !== 'background';
      if (this.foreground) void this.refresh();
      else this.clearTimer();
    };
    const subscription = appState?.addEventListener('change', onState);
    const stop = () => {
      if (this.stopCurrent !== stop) return;
      this.stopCurrent = undefined;
      this.foreground = false;
      this.clearTimer();
      subscription?.remove();
    };
    this.stopCurrent = stop;
    onState(appState?.currentState ?? null);
    return stop;
  };

  /** Fetches the document, at most once per interval (failed attempts count). Never rejects. */
  refresh = (): Promise<void> => {
    if (this.untilNextAttempt() > 0) { this.schedule(); return this.inFlight ?? Promise.resolve(); }
    if (this.inFlight) return this.inFlight;
    this.lastAttempt = this.now();
    this.inFlight = this.load().catch(() => { /* Offline, timeout, HTTP error, bad JSON: keep the last values. */ })
      .finally(() => { this.inFlight = undefined; });
    this.schedule();
    return this.inFlight;
  };

  /** Test builds only: force a value now, or clear it with null. In memory only. False when not allowed. */
  setOverride = (key: K, value: boolean | null): boolean => {
    if (!this.options.allowOverrides || !this.definitions.has(key)) return false;
    if (value === null) this.overrides.delete(key);
    else this.overrides.set(key, value);
    this.notify();
    return true;
  };

  private hydrate(): Promise<void> {
    return new Promise((resolve) => {
      const settle = () => {
        clearTimeout(cap);
        if (!this.settled) {
          this.settled = true;
          // Mounted screens read again here, which freezes what they show from now on. After a cap that is
          // the default: a slow store must not change a screen already in use.
          this.notify();
        }
        resolve();
      };
      const cap = setTimeout(settle, this.options.readyCapMs ?? FEATURES_READY_CAP_MS);
      void this.cache.loadCache<unknown>(this.storageKey).then((entry) => {
        // A network answer that arrived first (after a cap) is newer than the stored one.
        if (!this.refreshed) this.accept(parseFeatureDocument(entry?.data));
        settle();
      });
    });
  }

  private async load(): Promise<void> {
    await this.ready();
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const request = async (): Promise<unknown> => {
        const response = await this.options.fetcher(this.options.url, { ...publicJsonRequest(), credentials: 'omit', signal: abort.signal });
        if (!response.ok) throw new Error('Features HTTP error');
        const text = await response.text();
        if (text.length > MAX_DOCUMENT_LENGTH) throw new Error('Features document too large');
        return JSON.parse(text);
      };
      // The race also bounds reading the body and a native fetch that ignores abort.
      const raw = await Promise.race([
        request(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Features request timed out')), this.options.timeoutMs ?? FEATURES_TIMEOUT_MS);
        }),
      ]);
      const next = parseFeatureDocument(raw, this.document);
      if (!next) return;
      this.refreshed = true;
      this.accept(next);
      await this.cache.saveCache(this.storageKey, next);
    } finally {
      clearTimeout(timer);
      abort.abort();
    }
  }

  private accept(next: FeatureDocument | null): void {
    if (!next) return;
    this.document = next;
    let changed = false;
    for (const [key, value] of this.frozen) {
      const definition = this.definitions.get(key);
      if (!value || !definition?.killSwitch) continue;
      if (!evaluateFeature(next, key, this.options.version, definition.default)) {
        this.frozen.set(key, false);
        changed = true;
      }
    }
    if (changed) this.notify();
  }

  private notify(): void {
    for (const listener of [...this.listeners]) {
      try { listener(); } catch { /* One observer cannot stop a shutdown reaching the others. */ }
    }
  }

  private now(): number { return (this.options.now ?? Date.now)(); }

  private untilNextAttempt(): number {
    if (this.lastAttempt === undefined) return 0;
    const elapsed = this.now() - this.lastAttempt;
    return elapsed < 0 ? 0 : this.intervalMs - elapsed; // the device clock may be set back
  }

  private schedule(): void {
    this.clearTimer();
    if (this.foreground) this.timer = setTimeout(() => { void this.refresh(); }, Math.max(0, this.untilNextAttempt()));
  }

  private clearTimer(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}

export function createRemoteFeatures<K extends string>(options: RemoteFeaturesOptions<K>): RemoteFeatures<K> {
  return new RemoteFeatures(options);
}
