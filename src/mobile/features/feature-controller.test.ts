import { memoryStorage } from '../storage/memory-storage';
import { createRemoteFeatures, FEATURES_INTERVAL_MS, FEATURES_READY_CAP_MS, FEATURES_STORAGE_KEY, FEATURES_TIMEOUT_MS,
  type RemoteFeaturesOptions } from './feature-controller';

type Key = 'home' | 'legacy' | 'kill';
const URL_ = 'https://example.test/features.json';
const doc = (features: Record<string, unknown>) => ({ schema: 1, updated_at: '2026-12-14T00:00:00Z', features });
const stored = (document: unknown) => ({ [FEATURES_STORAGE_KEY]: JSON.stringify({ data: document, fetchedAt: 1 }) });
const response = (body: unknown, ok = true) => ({ ok, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) }) as Response;
const flush = () => jest.advanceTimersByTimeAsync(0);
const on = { enabled: true }, off = { enabled: false };

function harness({ seed = {}, ...options }: Partial<RemoteFeaturesOptions<Key>> & { seed?: Record<string, string> } = {}) {
  const storage = memoryStorage(seed);
  const fetcher = jest.fn<Promise<Response>, [unknown, RequestInit?]>().mockRejectedValue(new Error('offline'));
  const features = createRemoteFeatures<Key>({
    url: URL_, version: '2.1.0', getStorage: () => storage, fetcher: fetcher as unknown as typeof fetch,
    features: { home: { default: false }, legacy: { default: true }, kill: { default: false, killSwitch: true } }, ...options,
  });
  return { storage, fetcher, features };
}

function appState(currentState: string | null = 'active') {
  const listeners = new Set<(state: string) => void>();
  return {
    currentState, listeners,
    addEventListener: (_: 'change', listener: (state: string) => void) => { listeners.add(listener); return { remove: () => { listeners.delete(listener); } }; },
    emit: (state: string) => { for (const listener of listeners) listener(state); },
  };
}

function slowStorage(document: unknown) {
  let release!: () => void;
  const value = new Promise<string>((resolve) => { release = () => resolve(stored(document)[FEATURES_STORAGE_KEY]); });
  return { release, getStorage: () => ({ getItem: () => value, setItem: jest.fn(), removeItem: jest.fn() }) };
}

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

describe('hydration', () => {
  it('returns defaults without freezing until the stored document is loaded', async () => {
    const slow = slowStorage(doc({ home: on, legacy: off }));
    const { features } = harness({ getStorage: slow.getStorage });
    const listener = jest.fn(); features.subscribe(listener);
    const ready = features.ready();
    expect([features.isEnabled('home'), features.isEnabled('legacy')]).toEqual([false, true]);
    slow.release(); await ready;
    expect(listener).toHaveBeenCalledTimes(1);
    expect([features.isEnabled('home'), features.isEnabled('legacy')]).toEqual([true, false]);
  });

  it('ready() stops waiting at the cap; a later stored value cannot change what is on screen', async () => {
    const slow = slowStorage(doc({ home: on, legacy: off, kill: on }));
    const { features } = harness({ getStorage: slow.getStorage });
    features.subscribe(() => { features.isEnabled('home'); });
    const done = jest.fn(); void features.ready().then(done);
    expect(features.isEnabled('home')).toBe(false);
    await jest.advanceTimersByTimeAsync(FEATURES_READY_CAP_MS - 1); expect(done).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1); expect(done).toHaveBeenCalled();
    slow.release(); await flush();
    expect(features.isEnabled('home')).toBe(false);
    expect(features.isEnabled('legacy')).toBe(false); // not read before: takes the stored value
  });

  it('a late stored document never replaces a newer network one', async () => {
    const slow = slowStorage(doc({ home: off }));
    const { features, fetcher } = harness({ getStorage: slow.getStorage });
    fetcher.mockResolvedValue(response(doc({ home: on })));
    const stop = features.start();
    await jest.advanceTimersByTimeAsync(FEATURES_READY_CAP_MS);
    slow.release(); await flush();
    expect(features.isEnabled('home')).toBe(true); stop();
  });

  it.each([
    ['no document', {}], ['bad JSON', { [FEATURES_STORAGE_KEY]: '{' }], ['wrong envelope', { [FEATURES_STORAGE_KEY]: 'null' }],
    ['wrong schema', stored({ schema: 9, features: { home: on } })],
  ])('uses defaults with %s in storage', async (_name, seed) => {
    const { features } = harness({ seed }); await features.ready();
    expect([features.isEnabled('home'), features.isEnabled('legacy')]).toEqual([false, true]);
  });

  it('survives storage that throws', async () => {
    const { features } = harness({ getStorage: () => { throw new Error('no storage'); } });
    await expect(features.ready()).resolves.toBeUndefined();
    expect(features.isEnabled('legacy')).toBe(true);
  });
});

describe('refresh', () => {
  it('offline keeps the last good document', async () => {
    const { features, fetcher } = harness({ seed: stored(doc({ home: on })) });
    const stop = features.start(); await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(features.isEnabled('home')).toBe(true); stop();
  });

  it.each([
    ['HTTP error', response(doc({ home: off }), false)], ['not JSON', response('<html>')], ['wrong schema', response({ schema: 2, features: { home: off } })],
    ['too large', response(JSON.stringify({ ...doc({ home: off }), pad: 'x'.repeat(33_000) }))],
  ])('%s changes neither the values nor the stored document', async (_name, answer) => {
    const seed = stored(doc({ home: on }));
    const { features, fetcher, storage } = harness({ seed }); fetcher.mockResolvedValue(answer);
    await features.refresh();
    expect(features.isEnabled('home')).toBe(true);
    expect(storage.data.get(FEATURES_STORAGE_KEY)).toBe(seed[FEATURES_STORAGE_KEY]);
  });

  it('a malformed entry keeps its last good value, also across the next cold start', async () => {
    const { features, fetcher, storage } = harness({ seed: stored(doc({ home: on, legacy: off })) });
    fetcher.mockResolvedValue(response(doc({ home: { enabled: 'no' }, legacy: on })));
    await features.refresh();
    expect([features.isEnabled('home'), features.isEnabled('legacy')]).toEqual([true, true]);
    const next = harness({ getStorage: () => storage }); await next.features.ready();
    expect(next.features.isEnabled('home')).toBe(true);
  });

  it('a request or body that never settles ends at the timeout and is aborted', async () => {
    const { features, fetcher } = harness();
    fetcher.mockResolvedValue({ ok: true, text: () => new Promise(() => {}) } as unknown as Response);
    const done = jest.fn(); void features.refresh().then(done);
    await jest.advanceTimersByTimeAsync(FEATURES_TIMEOUT_MS - 1); expect(done).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1); expect(done).toHaveBeenCalled();
    expect((fetcher.mock.calls[0][1]!.signal as AbortSignal).aborted).toBe(true);
  });

  it('runs at start, on resume and on a timer, never twice within the interval, and not in the background', async () => {
    const { features, fetcher } = harness(); const state = appState();
    const stop = features.start(state); await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    state.emit('background'); state.emit('active'); await features.refresh();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(FEATURES_INTERVAL_MS); expect(fetcher).toHaveBeenCalledTimes(2);
    state.emit('background');
    await jest.advanceTimersByTimeAsync(3 * FEATURES_INTERVAL_MS); expect(fetcher).toHaveBeenCalledTimes(2);
    state.emit('active'); await flush(); expect(fetcher).toHaveBeenCalledTimes(3);
    stop(); expect(state.listeners.size).toBe(0); expect(jest.getTimerCount()).toBe(0);
  });

  it('keeps the timer when the app leaves and returns during the first request', async () => {
    const { features, fetcher } = harness(); const state = appState();
    fetcher.mockReturnValueOnce(new Promise(() => {}));
    const stop = features.start(state); await flush();
    state.emit('background'); state.emit('active');
    await jest.advanceTimersByTimeAsync(FEATURES_INTERVAL_MS); expect(fetcher).toHaveBeenCalledTimes(2); stop();
  });

  it('a launch in the background waits for the foreground', async () => {
    const { features, fetcher } = harness(); const state = appState('background');
    const stop = features.start(state); await flush(); expect(fetcher).not.toHaveBeenCalled();
    state.emit('active'); await flush(); expect(fetcher).toHaveBeenCalledTimes(1); stop();
  });

  it('start is idempotent, and stop then start keeps the first answer', async () => {
    const { features, fetcher } = harness(); const state = appState();
    fetcher.mockResolvedValue(response(doc({ home: on })));
    const first = features.start(state); expect(features.start(state)).toBe(first); expect(state.listeners.size).toBe(1);
    first(); const second = features.start(state); first(); expect(state.listeners.size).toBe(1);
    await flush(); expect(fetcher).toHaveBeenCalledTimes(1);
    expect(features.isEnabled('home')).toBe(true); second();
  });

  it('a clock set back does not block refreshing', async () => {
    let now = 10 * FEATURES_INTERVAL_MS;
    const { features, fetcher } = harness({ now: () => now });
    await features.refresh(); now = 0; await features.refresh();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe('freeze', () => {
  it('a value read once stays for the session and changes at the next cold start', async () => {
    const { features, fetcher, storage } = harness({ seed: stored(doc({ home: off, legacy: on })) });
    await features.ready();
    expect([features.isEnabled('home'), features.isEnabled('legacy')]).toEqual([false, true]);
    const listener = jest.fn(); features.subscribe(listener);
    fetcher.mockResolvedValue(response(doc({ home: on, legacy: off })));
    await features.refresh();
    expect([features.isEnabled('home'), features.isEnabled('legacy')]).toEqual([false, true]);
    expect(listener).not.toHaveBeenCalled();
    const next = harness({ getStorage: () => storage }); await next.features.ready();
    expect([next.features.isEnabled('home'), next.features.isEnabled('legacy')]).toEqual([true, false]);
  });

  it('a value not read yet takes the refreshed document', async () => {
    const { features, fetcher } = harness(); fetcher.mockResolvedValue(response(doc({ home: on })));
    await features.refresh(); expect(features.isEnabled('home')).toBe(true);
  });

  it('a key added by an app update finds its value in the document stored by the older version', async () => {
    const { fetcher, features, storage } = harness(); fetcher.mockResolvedValue(response(doc({ later: on }))); await features.refresh();
    const updated = createRemoteFeatures({ url: URL_, version: '2.2.0', getStorage: () => storage, fetcher: fetcher as unknown as typeof fetch,
      features: { later: { default: false } } });
    await updated.ready(); expect(updated.isEnabled('later')).toBe(true);
  });

  it('an undeclared key is off whatever the document says', async () => {
    const { features } = harness({ seed: stored(doc({ other: on })) }); await features.ready();
    expect(features.isEnabled('other' as Key)).toBe(false);
  });
});

describe('kill switch', () => {
  it.each([['disabled', off], ['out of range', { enabled: true, min_version: '2.1.1' }]])(
    'turns off during the session when %s, tells subscribers, and never turns back on', async (_name, rule) => {
      const { features, fetcher } = harness({ seed: stored(doc({ kill: on })), intervalMs: 0 });
      await features.ready(); expect(features.isEnabled('kill')).toBe(true);
      const listener = jest.fn();
      features.subscribe(() => { throw new Error('broken observer'); }); features.subscribe(listener);
      fetcher.mockResolvedValueOnce(response(doc({ kill: rule }))); await features.refresh();
      expect(features.isEnabled('kill')).toBe(false); expect(listener).toHaveBeenCalledTimes(1);
      fetcher.mockResolvedValueOnce(response(doc({ kill: on }))); await features.refresh();
      expect(features.isEnabled('kill')).toBe(false); expect(listener).toHaveBeenCalledTimes(1);
    });

  it('a malformed entry or a failed refresh does not trigger it', async () => {
    const { features, fetcher } = harness({ seed: stored(doc({ kill: on })), intervalMs: 0 });
    await features.ready(); features.isEnabled('kill');
    fetcher.mockResolvedValueOnce(response(doc({ kill: {} }))); await features.refresh(); await features.refresh();
    expect(features.isEnabled('kill')).toBe(true);
  });
});

describe('overrides', () => {
  it('force both states at once, above freeze, and clear back to the real value', async () => {
    const { features, storage } = harness({ allowOverrides: true, overrides: { home: true } });
    expect(features.isEnabled('home')).toBe(true);
    await features.ready(); const listener = jest.fn(); features.subscribe(listener);
    expect(features.setOverride('home', false)).toBe(true); expect(features.isEnabled('home')).toBe(false);
    expect(features.setOverride('legacy', false)).toBe(true); expect(features.isEnabled('legacy')).toBe(false);
    features.setOverride('legacy', null); expect(features.isEnabled('legacy')).toBe(true);
    expect(listener).toHaveBeenCalledTimes(3);
    expect(storage.data.size).toBe(0);
  });
  it('are ignored unless the build allows them', async () => {
    const { features } = harness({ overrides: { home: true } });
    expect(features.setOverride('home', true)).toBe(false);
    await features.ready(); expect(features.isEnabled('home')).toBe(false);
  });
});
