import { createValuationTrial, trialDaysLeft, type TrialPassResponse } from './trial';

const mockStore = new Map<string, string>();
const mockMirror = new Map<string, string>();
const mockFail = { keychainWrite: false, keychainReads: 0, mirrorWrite: false, mirrorReads: 0 };
const mockFetch = jest.fn();
const mockExpired = jest.fn();

const { getTrialSnapshot, loadTrial, resetTrialForTests, startTrial, subscribeTrial, trialPassNow } = createValuationTrial({
  secureKeys: {
    get: async (key: string) => {
      if (mockFail.keychainReads > 0) {
        mockFail.keychainReads -= 1;
        throw new Error('keychain not ready');
      }
      return mockStore.get(key) ?? '';
    },
    set: async (key: string, value: string) => {
      if (mockFail.keychainWrite) throw new Error('keychain locked');
      mockStore.set(key, value);
    },
  },
  mirror: () => ({
    getItem: async (key: string) => {
      if (mockFail.mirrorReads > 0) {
        mockFail.mirrorReads -= 1;
        throw new Error('storage not ready');
      }
      return mockMirror.get(key) ?? null;
    },
    setItem: async (key: string, value: string) => {
      if (mockFail.mirrorWrite) throw new Error('disk full');
      mockMirror.set(key, value);
    },
    removeItem: async () => undefined,
  }),
  // The app builds the URL and headers; here the request just goes to the fake.
  requestPass: () => mockFetch('https://data.example/v1/markets/us/valuation/v2/trial', { headers: { Accept: 'application/json', 'X-DappGo-Channel': 'dev' } }) as Promise<TrialPassResponse>,
  logTrialExpiredOnce: (expiresAt: number) => mockExpired(expiresAt),
});

const NOW = Date.parse('2026-11-20T12:00:00Z');
const DAY = 86_400_000;
const KEY = 'valuation_trial_v1';
const MIRROR = 'dappgo_valuation_trial_v1';
const answer = (status: number, body?: unknown) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const granted = () => answer(200, { pass: 'v1.us.1.2.n.sig', starts_at: NOW / 1000, expires_at: NOW / 1000 + 7 * 86400, days: 7 });
/** What a cold start does: forget the run, then read the stores again. */
async function coldStart(): Promise<void> {
  resetTrialForTests();
  const done = loadTrial();
  // Let any launch retries run; far shorter than a pass, so no expiry timer fires.
  await jest.advanceTimersByTimeAsync(5000);
  await done;
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  mockStore.clear();
  mockMirror.clear();
  Object.assign(mockFail, { keychainWrite: false, keychainReads: 0, mirrorWrite: false, mirrorReads: 0 });
  mockFetch.mockReset();
  resetTrialForTests();
});
afterEach(() => jest.useRealTimers());

test('a device that never started a trial has none, and sends no pass', async () => {
  expect(getTrialSnapshot()).toEqual({ status: 'loading' });
  await loadTrial();
  expect(getTrialSnapshot()).toEqual({ status: 'none' });
  expect(trialPassNow()).toBeNull();
});

test('starting asks the gateway once, keeps the pass in the keychain and runs until it expires', async () => {
  mockFetch.mockResolvedValue(granted());
  const seen: string[] = [];
  subscribeTrial(() => seen.push(getTrialSnapshot().status));

  expect(await startTrial()).toBe('started');
  expect(mockFetch).toHaveBeenCalledWith('https://data.example/v1/markets/us/valuation/v2/trial', expect.anything());
  // 2.0.1: the trial request names the build channel (dev in jest) and nothing else.
  expect(mockFetch.mock.calls[0][1].headers).toEqual({ Accept: 'application/json', 'X-DappGo-Channel': 'dev' });
  expect(getTrialSnapshot()).toEqual({ status: 'active', pass: 'v1.us.1.2.n.sig', expiresAt: NOW + 7 * DAY });
  expect(trialPassNow()).toBe('v1.us.1.2.n.sig');
  expect(JSON.parse(mockStore.get(KEY)!)).toEqual({ pass: 'v1.us.1.2.n.sig', expiresAt: NOW + 7 * DAY });
  expect(JSON.parse(mockMirror.get(MIRROR)!)).toEqual({ pass: 'v1.us.1.2.n.sig', expiresAt: NOW + 7 * DAY });

  // A second tap does not ask for a second pass.
  expect(await startTrial()).toBe('started');
  expect(mockFetch).toHaveBeenCalledTimes(1);

  // The page flips to "ended" by itself while the app stays open.
  jest.advanceTimersByTime(7 * DAY + 1000);
  expect(getTrialSnapshot()).toEqual({ status: 'expired', expiresAt: NOW + 7 * DAY });
  expect(trialPassNow()).toBeNull();
  expect(seen).toEqual(['none', 'active', 'expired']);
  // An ended trial is not started again.
  expect(await startTrial()).toBe('unavailable');
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test('regression: a granted pass survives three cold restarts and the gateway is asked only once', async () => {
  mockFetch.mockResolvedValue(granted());
  expect(await startTrial()).toBe('started');
  for (let run = 1; run <= 3; run += 1) {
    await coldStart();
    expect(getTrialSnapshot()).toEqual({ status: 'active', pass: 'v1.us.1.2.n.sig', expiresAt: NOW + 7 * DAY });
    expect(await startTrial()).toBe('started');
  }
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test('regression: a keychain that refuses the write still keeps the pass across a restart', async () => {
  mockFail.keychainWrite = true;
  mockFetch.mockResolvedValue(granted());
  expect(await startTrial()).toBe('started');
  expect(mockStore.has(KEY)).toBe(false);

  await coldStart();
  expect(getTrialSnapshot()).toMatchObject({ status: 'active', pass: 'v1.us.1.2.n.sig' });
  expect(await startTrial()).toBe('started');
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test('regression: a keychain read refused at launch is retried instead of read as "no trial"', async () => {
  mockStore.set(KEY, JSON.stringify({ pass: 'kept', expiresAt: NOW + 2 * DAY }));
  mockFail.keychainReads = 1;
  mockFail.mirrorReads = 1;
  await coldStart();
  expect(getTrialSnapshot()).toMatchObject({ status: 'active', pass: 'kept' });
  expect(await startTrial()).toBe('started');
  expect(mockFetch).not.toHaveBeenCalled();
});

test('when every read fails at launch, the next start reads again before asking the gateway', async () => {
  mockStore.set(KEY, JSON.stringify({ pass: 'kept', expiresAt: NOW + 2 * DAY }));
  mockFail.keychainReads = 3;
  mockFail.mirrorReads = 3;
  await coldStart();
  expect(getTrialSnapshot()).toEqual({ status: 'none' });

  const result = startTrial();
  await jest.advanceTimersByTimeAsync(5000);
  expect(await result).toBe('started');
  expect(getTrialSnapshot()).toMatchObject({ status: 'active', pass: 'kept' });
  expect(mockFetch).not.toHaveBeenCalled();
});

test('a copy kept in only one store is read and put back in the other', async () => {
  mockMirror.set(MIRROR, JSON.stringify({ pass: 'mirror', expiresAt: NOW + DAY }));
  await coldStart();
  expect(getTrialSnapshot()).toMatchObject({ status: 'active', pass: 'mirror' });
  expect(JSON.parse(mockStore.get(KEY)!)).toEqual({ pass: 'mirror', expiresAt: NOW + DAY });
});

test('taps while a request runs share it: one pass, not two', async () => {
  let release: (value: unknown) => void = () => undefined;
  mockFetch.mockReturnValue(new Promise((resolve) => { release = resolve; }));
  const first = startTrial();
  const second = startTrial();
  await Promise.resolve();
  release(granted());
  expect(await first).toBe('started');
  expect(await second).toBe('started');
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test('a stored pass is picked up on the next app run; an ended one stays ended', async () => {
  mockStore.set(KEY, JSON.stringify({ pass: 'kept', expiresAt: NOW + 2 * DAY }));
  await loadTrial();
  expect(getTrialSnapshot()).toMatchObject({ status: 'active', pass: 'kept' });

  mockStore.set(KEY, JSON.stringify({ pass: 'old', expiresAt: NOW - DAY }));
  mockMirror.clear();
  await coldStart();
  expect(getTrialSnapshot()).toEqual({ status: 'expired', expiresAt: NOW - DAY });

  mockStore.set(KEY, '{not json');
  mockMirror.clear();
  await coldStart();
  expect(getTrialSnapshot()).toEqual({ status: 'none' });
});

test('every way the gateway can say no leaves the device without a trial', async () => {
  mockFetch.mockResolvedValueOnce(answer(404));
  expect(await startTrial()).toBe('unavailable');
  mockFetch.mockResolvedValueOnce(answer(429));
  expect(await startTrial()).toBe('busy');
  mockFetch.mockResolvedValueOnce(answer(503));
  expect(await startTrial()).toBe('network');
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  expect(await startTrial()).toBe('network');
  mockFetch.mockResolvedValueOnce(answer(200, { pass: '', expires_at: NOW / 1000 + 100 }));
  expect(await startTrial()).toBe('network');
  mockFetch.mockResolvedValueOnce(answer(200, { pass: 'late', expires_at: NOW / 1000 - 5 }));
  expect(await startTrial()).toBe('network');
  expect(getTrialSnapshot()).toEqual({ status: 'none' });
  expect(mockStore.size).toBe(0);
  expect(mockMirror.size).toBe(0);
});

test('when no store keeps the write, the trial still runs for this app run', async () => {
  mockFail.keychainWrite = true;
  mockFail.mirrorWrite = true;
  mockFetch.mockResolvedValue(answer(200, { pass: 'p', expires_at: NOW / 1000 + 86400 }));
  expect(await startTrial()).toBe('started');
  expect(getTrialSnapshot().status).toBe('active');
});

test('days left count a started day as a day', () => {
  expect(trialDaysLeft(NOW + 7 * DAY, NOW)).toBe(7);
  expect(trialDaysLeft(NOW + 6.2 * DAY, NOW)).toBe(7);
  expect(trialDaysLeft(NOW + 0.1 * DAY, NOW)).toBe(1);
  expect(trialDaysLeft(NOW - DAY, NOW)).toBe(0);
});

describe('app seams', () => {
  test('a build without a data API never asks and reports unavailable', async () => {
    const t = createValuationTrial({
      secureKeys: { get: async () => '', set: async () => undefined },
      mirror: () => null,
      requestPass: () => null,
      logTrialExpiredOnce: () => undefined,
    });
    await expect(t.startTrial()).resolves.toBe('unavailable');
  });

  test('web has no mirror: the pass lives in the keychain only', async () => {
    const keychain = new Map<string, string>();
    const t = createValuationTrial({
      secureKeys: { get: async (k) => keychain.get(k) ?? '', set: async (k, v) => { keychain.set(k, v); } },
      mirror: () => null,
      requestPass: async () => ({ status: 200, ok: true, json: async () => ({ pass: 'p', expires_at: NOW / 1000 + 86400 }) }),
      logTrialExpiredOnce: () => undefined,
    });
    await expect(t.startTrial()).resolves.toBe('started');
    expect([...keychain.keys()]).toEqual(['valuation_trial_v1']);
  });

  test('the expired event is logged on the first load after the trial ended', async () => {
    mockStore.set(KEY, JSON.stringify({ pass: 'p', expiresAt: NOW - DAY }));
    await loadTrial();
    expect(getTrialSnapshot()).toEqual({ status: 'expired', expiresAt: NOW - DAY });
    expect(mockExpired).toHaveBeenCalledWith(NOW - DAY);
  });

  test('a request that throws before sending counts as a network failure', async () => {
    const t = createValuationTrial({
      secureKeys: { get: async () => '', set: async () => undefined },
      mirror: () => null,
      requestPass: () => { throw new Error('no headers'); },
      logTrialExpiredOnce: () => undefined,
    });
    await expect(t.startTrial()).resolves.toBe('network');
  });
});
