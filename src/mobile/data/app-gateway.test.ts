import {
  APP_GATEWAY_DEFAULT_BASE_URL,
  APP_GATEWAY_OUTBOX_KEY,
  APP_GATEWAY_TIMEOUT_MS,
  AppGatewayError,
  applyPrefsSet,
  createAppGateway,
  mergePrefsSet,
  type AppGatewayOptions,
  type AppGatewayStorage,
} from './app-gateway';

type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | Error;

function response(status: number, body?: unknown, headers: Record<string, string> = {}): Response {
  const text = body === undefined ? '' : JSON.stringify(body);
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name: string) => headers[name] ?? headers[name.toLowerCase()] ?? null },
    text: async () => text,
  } as unknown as Response;
}

function fakeFetch(replies: Reply[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = replies.shift() ?? { status: 204 };
    if (next instanceof Error) throw next;
    return response(next.status, next.body, next.headers);
  });
  return { fn, calls };
}

function memoryStorage(initial: Record<string, string> = {}): AppGatewayStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: jest.fn(async (key: string) => (key in data ? data[key] : null)),
    setItem: jest.fn(async (key: string, value: string) => { data[key] = value; }),
    removeItem: jest.fn(async (key: string) => { delete data[key]; }),
  };
}

function user(tokens: string[] = ['tok-1', 'tok-2']) {
  return { getIdToken: jest.fn(async (force?: boolean) => (force ? tokens[1] : tokens[0])) };
}

function gateway(replies: Reply[], overrides: Partial<AppGatewayOptions> = {}) {
  const f = fakeFetch(replies);
  const sleep = jest.fn(async () => undefined);
  const currentUser = user();
  const gw = createAppGateway({
    app: 'us',
    getCurrentUser: () => currentUser,
    fetch: f.fn as unknown as typeof fetch,
    sleep,
    random: () => 0.5,
    ...overrides,
  });
  return { gw, ...f, sleep, currentUser };
}

const device = { bundle_id: 'com.dappgo.usstocks', platform: 'ios' as const, push_token: 'abc', markets_subscribed: ['us'] };

describe('request', () => {
  it('sends the contract headers to the default base URL', async () => {
    const { gw, calls } = gateway([{ status: 200, body: { notification_prefs: { enabled: true } } }]);
    await expect(gw.request('GET', '/v1/app/prefs')).resolves.toEqual({ notification_prefs: { enabled: true } });
    expect(gw.baseUrl).toBe(APP_GATEWAY_DEFAULT_BASE_URL);
    expect(calls[0].url).toBe('https://data.dappgo.com/v1/app/prefs');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer tok-1');
    expect(headers['X-DappGo-App']).toBe('us');
    expect(headers['Content-Type']).toBeUndefined();
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].init.body).toBeUndefined();
  });

  it('serializes JSON bodies and resolves null for 204', async () => {
    const { gw, calls } = gateway([{ status: 204 }], { app: 'options', baseUrl: 'http://localhost:8787/' });
    await expect(gw.request('PUT', '/v1/app/device', device)).resolves.toBeNull();
    expect(calls[0].url).toBe('http://localhost:8787/v1/app/device');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers['Content-Type']).toBe('application/json');
    expect(headers['X-DappGo-App']).toBe('options');
    expect(JSON.parse(String(calls[0].init.body))).toEqual(device);
  });

  it('uses the default base URL when the injected one is empty', () => {
    expect(gateway([], { baseUrl: '  ' }).gw.baseUrl).toBe(APP_GATEWAY_DEFAULT_BASE_URL);
  });

  it('rejects paths outside /v1/app/', async () => {
    const { gw, fn } = gateway([]);
    await expect(gw.request('GET', '/v1/other')).rejects.toMatchObject({ code: 'invalid_path' });
    expect(fn).not.toHaveBeenCalled();
  });

  it('retries network errors and 5xx with backoff, then succeeds', async () => {
    const { gw, fn, sleep } = gateway([new TypeError('Network request failed'), { status: 503 }, { status: 200, body: { ok: 1 } }]);
    await expect(gw.request('GET', '/v1/app/prefs')).resolves.toEqual({ ok: 1 });
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((c) => (c as unknown[])[0])).toEqual([375, 750]);
  });

  it('honours Retry-After on 429 (capped)', async () => {
    const { gw, sleep } = gateway([{ status: 429, headers: { 'Retry-After': '2' } }, { status: 204 }]);
    await gw.request('DELETE', '/v1/app/account');
    expect((sleep.mock.calls[0] as unknown[])[0]).toBe(2000);
  });

  it('gives up after the retry budget with a retryable error', async () => {
    const { gw, fn } = gateway([{ status: 500 }, { status: 502 }, { status: 503 }, { status: 204 }]);
    await expect(gw.request('GET', '/v1/app/prefs')).rejects.toMatchObject({ code: 'http', status: 503, retryable: true });
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not retry other 4xx and exposes the error body', async () => {
    const { gw, fn } = gateway([{ status: 400, body: { error: 'bad_request' } }]);
    const error = await gw.request('POST', '/v1/app/feedback', { body: 'x' }).catch((e) => e);
    expect(error).toBeInstanceOf(AppGatewayError);
    expect(error).toMatchObject({ status: 400, retryable: false, body: { error: 'bad_request' } });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('refreshes the ID token once on 401', async () => {
    const { gw, calls, currentUser } = gateway([{ status: 401 }, { status: 200, body: {} }]);
    await gw.request('GET', '/v1/app/prefs');
    expect(currentUser.getIdToken.mock.calls).toEqual([[false], [true]]);
    expect((calls[1].init.headers as Record<string, string>).Authorization).toBe('Bearer tok-2');
  });

  it('fails without retry when 401 persists after the refresh', async () => {
    const { gw, fn } = gateway([{ status: 401 }, { status: 401 }]);
    await expect(gw.request('GET', '/v1/app/prefs')).rejects.toMatchObject({ status: 401, retryable: false });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('fails as unauthenticated without calling fetch when no user is signed in', async () => {
    const { gw, fn } = gateway([], { getCurrentUser: async () => null });
    await expect(gw.request('GET', '/v1/app/prefs')).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(fn).not.toHaveBeenCalled();
  });

  it('aborts an attempt after 10 seconds and reports a timeout', async () => {
    jest.useFakeTimers();
    try {
      const stalled = jest.fn((_url: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      }));
      const gw = createAppGateway({ app: 'tw', getCurrentUser: () => user(), fetch: stalled as unknown as typeof fetch, retries: 0 });
      const pending = gw.request('GET', '/v1/app/prefs');
      const assertion = expect(pending).rejects.toMatchObject({ code: 'timeout', retryable: true });
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
      jest.advanceTimersByTime(APP_GATEWAY_TIMEOUT_MS);
      await assertion;
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('prefs set helpers', () => {
  it('applies dotted paths as a deep set', () => {
    expect(applyPrefsSet({ enabled: true, tickers: { AAPL: true } }, { 'tickers.TSLA': false, min_severity: 'SELL' }))
      .toEqual({ enabled: true, tickers: { AAPL: true, TSLA: false }, min_severity: 'SELL' });
    expect(applyPrefsSet(null, { 'quiet_hours.start': '21:00' })).toEqual({ quiet_hours: { start: '21:00' } });
  });

  it('merges later sets so the result equals applying both in order', () => {
    const base = { tickers: { AAPL: true }, enabled: true };
    const cases: [Record<string, unknown>, Record<string, unknown>][] = [
      [{ 'tickers.AAPL': false }, { tickers: { MSFT: true } }],
      [{ tickers: { MSFT: true } }, { 'tickers.AAPL': false }],
      [{ enabled: false, 'tickers.NVDA': true }, { enabled: true, 'tickers.NVDA': false }],
    ];
    for (const [a, b] of cases) {
      expect(applyPrefsSet(base, mergePrefsSet(a, b))).toEqual(applyPrefsSet(applyPrefsSet(base, a), b));
    }
  });
});

describe('outbox', () => {
  it('sends directly when online and leaves nothing queued', async () => {
    const storage = memoryStorage();
    const { gw, calls } = gateway([{ status: 200, body: { notification_prefs: { enabled: false } } }], { storage });
    await expect(gw.send({ kind: 'prefs', set: { enabled: false } }))
      .resolves.toEqual({ status: 'sent', data: { notification_prefs: { enabled: false } } });
    expect(calls[0].init.method).toBe('PATCH');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ set: { enabled: false } });
    expect(storage.data[APP_GATEWAY_OUTBOX_KEY]).toBeUndefined();
  });

  it('persists writes while offline, coalesces them, and flushes device before prefs', async () => {
    const storage = memoryStorage();
    const offline = gateway([new TypeError('offline'), new TypeError('offline'), new TypeError('offline')], { storage, retries: 0 });
    await expect(offline.gw.send({ kind: 'device', body: { ...device, push_token: 'old' } })).resolves.toEqual({ status: 'queued' });
    await expect(offline.gw.send({ kind: 'prefs', set: { 'tickers.AAPL': true } })).resolves.toEqual({ status: 'queued' });
    await expect(offline.gw.send({ kind: 'device', body: device })).resolves.toEqual({ status: 'queued' });
    await offline.gw.enqueue({ kind: 'prefs', set: { enabled: false } });
    expect(JSON.parse(storage.data[APP_GATEWAY_OUTBOX_KEY])).toEqual({ device, prefs: { 'tickers.AAPL': true, enabled: false } });

    // A new launch reads the persisted outbox.
    const online = gateway([{ status: 204 }, { status: 200, body: {} }], { storage });
    await expect(online.gw.flushOutbox()).resolves.toBe(true);
    expect(online.calls.map((c) => [c.init.method, c.url.replace(APP_GATEWAY_DEFAULT_BASE_URL, '')])).toEqual([
      ['PUT', '/v1/app/device'],
      ['PATCH', '/v1/app/prefs'],
    ]);
    expect(JSON.parse(String(online.calls[0].init.body))).toEqual(device);
    expect(JSON.parse(String(online.calls[1].init.body))).toEqual({ set: { 'tickers.AAPL': true, enabled: false } });
    expect(storage.data[APP_GATEWAY_OUTBOX_KEY]).toBeUndefined();
  });

  it('a prefs write waits behind a queued device write', async () => {
    const storage = memoryStorage({ [APP_GATEWAY_OUTBOX_KEY]: JSON.stringify({ device }) });
    const { gw, calls } = gateway([{ status: 204 }, { status: 200, body: {} }], { storage });
    await expect(gw.send({ kind: 'prefs', set: { enabled: true } })).resolves.toMatchObject({ status: 'sent' });
    expect(calls.map((c) => c.init.method)).toEqual(['PUT', 'PATCH']);
  });

  it('keeps the outbox when a flush hits a retryable failure', async () => {
    const storage = memoryStorage({ [APP_GATEWAY_OUTBOX_KEY]: JSON.stringify({ device, prefs: { enabled: true } }) });
    const { gw, fn } = gateway([{ status: 503 }], { storage, retries: 0 });
    await expect(gw.flushOutbox()).resolves.toBe(false);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(await gw.peekOutbox()).toEqual({ device, prefs: { enabled: true } });
  });

  it('drops a write the gateway permanently rejects and rejects send', async () => {
    const storage = memoryStorage();
    const { gw } = gateway([{ status: 400, body: { error: 'invalid' } }], { storage });
    await expect(gw.send({ kind: 'device', body: device })).rejects.toMatchObject({ status: 400 });
    expect(await gw.peekOutbox()).toEqual({});
  });

  it('queues when no user is signed in yet', async () => {
    const { gw } = gateway([], { getCurrentUser: () => null });
    await expect(gw.send({ kind: 'device', body: device })).resolves.toEqual({ status: 'queued' });
    expect(await gw.peekOutbox()).toEqual({ device });
  });

  it('rejects prefs paths deeper than 3 levels before queueing', async () => {
    const { gw, fn } = gateway([]);
    await expect(gw.send({ kind: 'prefs', set: { 'a.b.c.d': 1 } })).rejects.toMatchObject({ code: 'invalid_path' });
    expect(fn).not.toHaveBeenCalled();
    expect(await gw.peekOutbox()).toEqual({});
  });

  it('clearOutbox removes persisted writes', async () => {
    const storage = memoryStorage({ [APP_GATEWAY_OUTBOX_KEY]: JSON.stringify({ device }) });
    const { gw, fn } = gateway([], { storage });
    await gw.clearOutbox();
    expect(storage.data[APP_GATEWAY_OUTBOX_KEY]).toBeUndefined();
    await expect(gw.flushOutbox()).resolves.toBe(true);
    expect(fn).not.toHaveBeenCalled();
  });

  it('survives unreadable storage', async () => {
    const storage = memoryStorage({ [APP_GATEWAY_OUTBOX_KEY]: '{not json' });
    const { gw } = gateway([{ status: 204 }], { storage });
    await expect(gw.send({ kind: 'device', body: device })).resolves.toEqual({ status: 'sent', data: null });
  });
});

describe('409 device_not_registered', () => {
  const notRegistered = { status: 409, body: { error: 'device_not_registered' } };
  const tokenless = { bundle_id: 'com.dappgo.usstocks', platform: 'android' as const, markets_subscribed: ['us'] };

  it('PUTs the device (no token) and retries the PATCH once', async () => {
    const getDeviceRegistration = jest.fn(async () => tokenless);
    const { gw, calls } = gateway([notRegistered, { status: 204 }, { status: 200, body: { notification_prefs: { enabled: false } } }], { getDeviceRegistration });
    await expect(gw.send({ kind: 'prefs', set: { enabled: false } }))
      .resolves.toEqual({ status: 'sent', data: { notification_prefs: { enabled: false } } });
    expect(calls.map((c) => c.init.method)).toEqual(['PATCH', 'PUT', 'PATCH']);
    expect(JSON.parse(String(calls[1].init.body))).toEqual(tokenless);
    expect(await gw.peekOutbox()).toEqual({});
  });

  it('retries only once: a second 409 is a permanent failure', async () => {
    const { gw, calls } = gateway([notRegistered, { status: 204 }, notRegistered], { getDeviceRegistration: () => tokenless });
    await expect(gw.send({ kind: 'prefs', set: { enabled: true } })).rejects.toMatchObject({ status: 409 });
    expect(calls).toHaveLength(3);
  });

  it('without a device body the 409 is returned to the caller', async () => {
    const { gw, calls } = gateway([notRegistered]);
    await expect(gw.send({ kind: 'prefs', set: { enabled: true } })).rejects.toMatchObject({ status: 409 });
    expect(calls).toHaveLength(1);
  });

  it('keeps the prefs queued when the device PUT is unreachable', async () => {
    const { gw } = gateway([notRegistered, new TypeError('offline')], { getDeviceRegistration: () => tokenless, retries: 0 });
    await expect(gw.send({ kind: 'prefs', set: { enabled: true } })).resolves.toEqual({ status: 'queued' });
    expect(await gw.peekOutbox()).toEqual({ prefs: { enabled: true } });
  });

  it('other 409 bodies are not treated as an unregistered device', async () => {
    const getDeviceRegistration = jest.fn(() => tokenless);
    const { gw } = gateway([{ status: 409, body: { error: 'conflict' } }], { getDeviceRegistration });
    await expect(gw.send({ kind: 'prefs', set: { enabled: true } })).rejects.toMatchObject({ status: 409 });
    expect(getDeviceRegistration).not.toHaveBeenCalled();
  });
});
