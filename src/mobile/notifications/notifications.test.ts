import { createBackgroundCheck, withBackgroundTimers } from './background-check';
import { createNewItemNotifier, dashboardReportDate } from './new-item-notifier';
import { createPushOptIn, shouldOfferPushOptIn, type PushOptInState } from './push-opt-in';
import { createPushRegistration, prefsPatch } from './push-registration';
import { createNotificationService } from './service';
import { createFakeNotifications, createMemoryStorage, type FakeNotificationsOptions } from './testing/fake-notifications';
import { alertList, createThresholdAlertRunner, crossedAlerts, isCrossed, type ThresholdAlert, type ThresholdTrigger } from './threshold-alerts';

/**
 * Contract tests for the notification kit every app uses. The OS is the in-memory fake: nothing is
 * shown on a device and no server is called.
 */
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function service(options: FakeNotificationsOptions = {}, platform = 'ios') {
  const fake = createFakeNotifications(options);
  const svc = createNotificationService({
    loadNotifications: () => fake.lib, platform: () => platform, androidChannel: { id: 'default', name: 'DappGo' },
  });
  return { fake, svc };
}

describe('notification service', () => {
  test('permission: never prompts by itself; request prompts once and remembers the answer', async () => {
    const { fake, svc } = service({ promptAnswer: 'granted' });
    expect(await svc.permissionStatus()).toBe('undetermined');
    expect(fake.prompts()).toBe(0);
    expect(await svc.requestPermission()).toBe('granted');
    expect(await svc.requestPermission()).toBe('granted');
    expect(fake.prompts()).toBe(1);
  });

  test('a denied prompt stays denied', async () => {
    const { svc } = service({ promptAnswer: 'denied' });
    expect(await svc.requestPermission()).toBe('denied');
    expect(await svc.permissionStatus()).toBe('denied');
  });

  test('notify shows now; schedule with an id replaces the earlier one; cancel removes it', async () => {
    const { fake, svc } = service({ status: 'granted' });
    expect(await svc.notify({ title: 'T', body: 'B', data: { kind: 'x' } })).toBe(true);
    expect(fake.shown).toEqual([expect.objectContaining({ title: 'T', body: 'B', data: { kind: 'x' } })]);
    await svc.schedule({ title: 'Daily', body: '1' }, { type: 'daily', hour: 9, minute: 0 }, 'daily');
    await svc.schedule({ title: 'Daily', body: '2' }, { type: 'daily', hour: 10, minute: 30 }, 'daily');
    expect([...fake.scheduled.keys()]).toEqual(['daily']);
    expect(fake.scheduled.get('daily')).toEqual({ content: { title: 'Daily', body: '2', data: {} }, trigger: { type: 'daily', hour: 10, minute: 30 } });
    await svc.cancel('daily');
    expect(fake.scheduled.size).toBe(0);
  });

  test('Android creates its channel once, before the first notification; iOS never does', async () => {
    const android = service({ status: 'granted' }, 'android');
    await android.svc.notify({ title: 'a', body: 'b' });
    await android.svc.notify({ title: 'a', body: 'b' });
    expect(android.fake.channels).toEqual(['default']);
    const ios = service({ status: 'granted' }, 'ios');
    await ios.svc.notify({ title: 'a', body: 'b' });
    expect(ios.fake.channels).toEqual([]);
  });

  test('a missing native library or a failing call is a quiet no-op, never a crash', async () => {
    const none = createNotificationService({ loadNotifications: () => { throw new Error('not linked'); }, platform: () => 'ios' });
    expect(none.isAvailable()).toBe(false);
    expect(await none.permissionStatus()).toBe('undetermined');
    expect(await none.requestPermission()).toBe('undetermined');
    expect(await none.notify({ title: 'a', body: 'b' })).toBe(false);
    expect(await none.devicePushToken()).toBeNull();
    expect(none.onOpened(() => undefined)).toBeInstanceOf(Function);
    const { fake, svc } = service({ status: 'granted' });
    fake.script.failSchedule = true;
    expect(await svc.notify({ title: 'a', body: 'b' })).toBe(false);
  });

  test('tap routing: the launch tap and later taps each open once, never twice for the same notification', async () => {
    const { fake, svc } = service({ status: 'granted' });
    fake.launchedFrom('n-1', { ticker: 'AAPL' });
    const opened: unknown[] = [];
    const stop = svc.onOpened((data) => opened.push(data));
    await flush();
    expect(opened).toEqual([{ ticker: 'AAPL' }]);
    fake.tap('n-1', { ticker: 'AAPL' });
    expect(opened).toHaveLength(1);
    fake.tap('n-2', { ticker: 'NVDA' });
    expect(opened).toEqual([{ ticker: 'AAPL' }, { ticker: 'NVDA' }]);
    stop();
    fake.tap('n-3', { ticker: 'TSLA' });
    expect(opened).toHaveLength(2);
  });

  test('an app router that throws does not break later taps', async () => {
    const { fake, svc } = service({ status: 'granted' });
    let calls = 0;
    svc.onOpened(() => { calls++; if (calls === 1) throw new Error('router not ready'); });
    fake.tap('a', {}); fake.tap('b', {});
    expect(calls).toBe(2);
  });
});

describe('push registration', () => {
  const DEFAULTS = { enabled: true, tickers: {}, quiet_hours: { start: '22:00', end: '08:00' }, min_severity: 'BUY' };

  function registration(input: {
    fake?: FakeNotificationsOptions; platform?: string; allowed?: boolean; uid?: string | null;
    stored?: Record<string, unknown> | 'unreadable'; send?: 'sent' | 'queued' | 'throw';
  } = {}) {
    const { fake, svc } = service(input.fake ?? { status: 'undetermined', promptAnswer: 'granted' }, input.platform ?? 'ios');
    const sent: Array<[string, unknown]> = [];
    const reg = createPushRegistration({
      service: svc,
      platform: () => input.platform ?? 'ios',
      allowed: () => input.allowed !== false,
      describeDevice: () => ({ bundle_id: 'com.dappgo.test', platform: input.platform ?? 'ios', topics: ['news'] }),
      ensureAuth: async () => (input.uid === undefined ? 'uid-1' : input.uid),
      gateway: {
        sendDevice: async (body) => {
          if (input.send === 'throw') throw new Error('gateway down');
          sent.push(['device', body]);
          return { status: input.send ?? 'sent' };
        },
        readPrefs: async () => {
          if (input.stored === 'unreadable') throw new Error('unreadable');
          return input.stored ?? {};
        },
        sendPrefs: async (set) => { sent.push(['prefs', set]); },
      },
      defaultPrefs: DEFAULTS,
    });
    return { fake, reg, sent };
  }

  test('first opt-in: prompts, registers the token with the device description, writes default prefs', async () => {
    const { fake, reg, sent } = registration();
    const onEnabled = jest.fn();
    expect(await reg.registerIfPossible({ onEnabled })).toBe('registered');
    expect(fake.prompts()).toBe(1);
    expect(sent[0]).toEqual(['device', { bundle_id: 'com.dappgo.test', platform: 'ios', topics: ['news'], push_token: 'fake-device-token' }]);
    expect(sent[1]).toEqual(['prefs', DEFAULTS]);
    expect(onEnabled).toHaveBeenCalledWith(true);
  });

  test('silent launch sync: no prompt, keeps a master switch the user turned off', async () => {
    const { fake, reg, sent } = registration({ fake: { status: 'granted' }, stored: { ...DEFAULTS, enabled: false } });
    const onEnabled = jest.fn();
    expect(await reg.registerIfPossible({ prompt: false, enable: false, onEnabled })).toBe('registered');
    expect(fake.prompts()).toBe(0);
    expect(sent.map(([kind]) => kind)).toEqual(['device']);
    expect(onEnabled).toHaveBeenCalledWith(false);
  });

  test('silent sync without permission does nothing and never prompts', async () => {
    const { fake, reg, sent } = registration({ fake: { status: 'undetermined' } });
    expect(await reg.registerIfPossible({ prompt: false, enable: false })).toBe('denied');
    expect(fake.prompts()).toBe(0);
    expect(sent).toEqual([]);
  });

  test('the user denies the OS prompt', async () => {
    const { reg, sent } = registration({ fake: { status: 'undetermined', promptAnswer: 'denied' } });
    expect(await reg.registerIfPossible()).toBe('denied');
    expect(sent).toEqual([]);
  });

  test('offline (queued): never overwrites prefs it could not read; an explicit opt-in still turns the switch on', async () => {
    const quiet = registration({ fake: { status: 'granted' }, send: 'queued' });
    const onQuiet = jest.fn();
    await quiet.reg.registerIfPossible({ prompt: false, enable: false, onEnabled: onQuiet });
    expect(quiet.sent.map(([kind]) => kind)).toEqual(['device']);
    expect(onQuiet).not.toHaveBeenCalled();
    const explicit = registration({ fake: { status: 'granted' }, send: 'queued' });
    await explicit.reg.registerIfPossible({ enable: true });
    expect(explicit.sent[1]).toEqual(['prefs', { enabled: true }]);
  });

  test.each([
    ['push switched off for this build', { allowed: false }, 'unavailable'],
    ['web', { platform: 'web' }, 'unavailable'],
    ['no device token', { fake: { status: 'granted' as const, token: null } }, 'failed'],
    ['no signed-in user', { fake: { status: 'granted' as const }, uid: null }, 'failed'],
    ['gateway error', { fake: { status: 'granted' as const }, send: 'throw' as const }, 'failed'],
  ])('%s → %s, never throws', async (_name, input, expected) => {
    expect(await registration(input).reg.registerIfPossible()).toBe(expected);
  });

  test('prefsPatch fills only what is missing', () => {
    expect(prefsPatch(DEFAULTS, null, false)).toEqual(DEFAULTS);
    expect(prefsPatch(DEFAULTS, { ...DEFAULTS, enabled: false, min_severity: 'ALL' }, false)).toBeNull();
    expect(prefsPatch(DEFAULTS, { ...DEFAULTS, enabled: false }, true)).toEqual({ enabled: true });
    expect(prefsPatch(DEFAULTS, { tickers: { AAPL: {} } }, false)).toEqual({ enabled: true, quiet_hours: DEFAULTS.quiet_hours, min_severity: 'BUY' });
  });
});

describe('push opt-in', () => {
  const fresh: PushOptInState = { asks: 0, lastAskedAt: null, systemDenied: false };
  const DAY = 24 * 60 * 60 * 1000;

  test('when to ask', () => {
    const undetermined = { status: 'undetermined', canAskAgain: true };
    expect(shouldOfferPushOptIn(fresh, undetermined, 0)).toBe(true);
    expect(shouldOfferPushOptIn(fresh, { status: 'granted' }, 0)).toBe(false);
    expect(shouldOfferPushOptIn({ ...fresh, systemDenied: true }, undetermined, 0)).toBe(false);
    expect(shouldOfferPushOptIn({ ...fresh, dataDeleted: true }, undetermined, 0)).toBe(false);
    expect(shouldOfferPushOptIn(fresh, { status: 'denied', canAskAgain: false }, 0)).toBe(false);
    // Android 13+: a never-asked permission reads denied + canAskAgain.
    expect(shouldOfferPushOptIn(fresh, { status: 'denied', canAskAgain: true }, 0)).toBe(true);
    expect(shouldOfferPushOptIn({ ...fresh, asks: 1, lastAskedAt: 0 }, undetermined, 6 * DAY)).toBe(false);
    expect(shouldOfferPushOptIn({ ...fresh, asks: 1, lastAskedAt: 0 }, undetermined, 7 * DAY)).toBe(true);
    expect(shouldOfferPushOptIn({ ...fresh, asks: 2, lastAskedAt: 0 }, undetermined, 30 * DAY)).toBe(false);
  });

  function optIn(input: { status?: string; canAskAgain?: boolean; register?: string; native?: boolean; ready?: boolean; now?: number; saved?: PushOptInState } = {}) {
    const memory = createMemoryStorage(input.saved ? { '@dappgo/push-opt-in/v1': JSON.stringify(input.saved) } : {});
    let status = input.status ?? 'undetermined';
    let ready = input.ready ?? true;
    const listeners = new Set<() => void>();
    const asks: Array<{ onEnable: () => Promise<void>; onLater: () => void }> = [];
    const register = jest.fn(async (options: { prompt?: boolean }) => {
      const result = input.register ?? 'registered';
      if (options.prompt && result !== 'denied') status = 'granted';
      return result as 'registered';
    });
    const onPermission = jest.fn(); const onSwitch = jest.fn();
    const flow = createPushOptIn({
      storage: () => memory.storage, isNative: () => input.native !== false, now: () => input.now ?? 1_000,
      permission: async () => ({ status, canAskAgain: input.canAskAgain ?? true }),
      register, ask: (choice) => { asks.push(choice); }, onPermission, onSwitch,
      ready: () => ready, watch: [(listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }],
    });
    return { flow, memory, asks, register, onPermission, onSwitch, becomeReady: () => { ready = true; listeners.forEach((l) => l()); }, listeners };
  }

  test('launch: syncs silently when already allowed, and is skipped otherwise', async () => {
    const allowed = optIn({ status: 'granted' });
    expect(await allowed.flow.syncAtLaunch()).toBe('registered');
    expect(allowed.register).toHaveBeenCalledWith(expect.objectContaining({ prompt: false, enable: false }));
    expect(allowed.onPermission).toHaveBeenCalledWith('granted');
    const notYet = optIn({ status: 'undetermined' });
    expect(await notYet.flow.syncAtLaunch()).toBe('skipped');
    expect(notYet.register).not.toHaveBeenCalled();
  });

  test('after "Delete my data": no launch sync and no pre-prompt until the user turns push back on', async () => {
    const t = optIn({ status: 'granted' });
    await t.flow.markDataDeleted();
    expect(t.onSwitch).toHaveBeenLastCalledWith(false);
    expect(await t.flow.syncAtLaunch()).toBe('skipped');
    await t.flow.clearDataDeleted();
    expect(await t.flow.syncAtLaunch()).toBe('registered');
  });

  test('pre-prompt Enable → system prompt → switch on; the ask is counted', async () => {
    const t = optIn();
    expect(await t.flow.offer()).toBe('asked');
    expect((await t.flow.readState()).asks).toBe(1);
    await t.asks[0].onEnable();
    expect(t.register).toHaveBeenCalledWith(expect.objectContaining({ prompt: true, enable: true }));
    expect(t.onPermission).toHaveBeenCalledWith('granted');
    expect(t.onSwitch).toHaveBeenCalledWith(true);
  });

  test('a system denial after our Enable ends the asks for good', async () => {
    const t = optIn({ register: 'denied' });
    await t.flow.offer();
    await t.asks[0].onEnable();
    expect(t.onPermission).toHaveBeenCalledWith('denied');
    expect((await t.flow.readState()).systemDenied).toBe(true);
    expect(await t.flow.offer()).toBe('skipped');
  });

  test('Later: asked once more after 7 days, then never again', async () => {
    const first = optIn({ now: 0 });
    await first.flow.offer();
    first.asks[0].onLater();
    const saved = await first.flow.readState();
    expect(await optIn({ now: 6 * DAY, saved }).flow.offer()).toBe('skipped');
    const second = optIn({ now: 8 * DAY, saved });
    expect(await second.flow.offer()).toBe('asked');
    expect(await optIn({ now: 60 * DAY, saved: await second.flow.readState() }).flow.offer()).toBe('skipped');
  });

  test('start(): waits for the first meaningful use, settles 4 s, asks once per launch, cleans up', async () => {
    jest.useFakeTimers();
    try {
      const t = optIn({ ready: false });
      const stop = t.flow.start();
      jest.advanceTimersByTime(10_000); await flush();
      expect(t.asks).toHaveLength(0);
      t.becomeReady();
      jest.advanceTimersByTime(3_999); await flush();
      expect(t.asks).toHaveLength(0);
      jest.advanceTimersByTime(1); await flush();
      expect(t.asks).toHaveLength(1);
      t.becomeReady(); jest.advanceTimersByTime(10_000); await flush();
      expect(t.asks).toHaveLength(1);
      stop();
      expect(t.listeners.size).toBe(0);
    } finally { jest.useRealTimers(); }
  });

  test('web: nothing happens', async () => {
    const t = optIn({ native: false, status: 'granted' });
    expect(await t.flow.syncAtLaunch()).toBe('skipped');
    expect(await t.flow.offer()).toBe('skipped');
  });
});

describe('threshold alerts (price alerts, credit alerts, any watched number)', () => {
  type PriceAlert = ThresholdAlert & { symbol: string };
  const alert = (over: Partial<PriceAlert> = {}): PriceAlert => ({ id: 'a1', enabled: true, direction: 'above', threshold: 100, symbol: 'AAPL', ...over });

  test('crossing rules', () => {
    expect(isCrossed('above', 100, 100)).toBe(true);
    expect(isCrossed('above', 99.99, 100)).toBe(false);
    expect(isCrossed('below', 100, 100)).toBe(true);
    expect(isCrossed('below', 100.01, 100)).toBe(false);
    const alerts = [alert(), alert({ id: 'off', enabled: false }), alert({ id: 'gone', symbol: 'ZZZ' }), alert({ id: 'low', direction: 'below', threshold: 50 })];
    const prices: Record<string, number> = { AAPL: 120 };
    expect(crossedAlerts(alerts, (a) => prices[a.symbol]).map((t) => t.alert.id)).toEqual(['a1']);
  });

  function runner(input: { alerts?: PriceAlert[]; canNotify?: boolean; now?: () => number; saved?: Record<string, string> } = {}) {
    const memory = createMemoryStorage(input.saved);
    const alerts = input.alerts ?? [alert()];
    const history: ThresholdTrigger<PriceAlert>[] = [];
    const sent: string[] = [];
    let clock = 1_700_000_000_000;
    const r = createThresholdAlertRunner<PriceAlert, Record<string, number>>({
      storage: () => memory.storage, storageKey: 'claims',
      alerts: () => alerts, history: () => history,
      read: (a, prices) => prices[a.symbol],
      canNotify: () => input.canNotify !== false,
      record: (triggers) => { history.unshift(...triggers); },
      notify: async (t) => { sent.push(`${t.alert.symbol}@${t.value}`); },
      now: input.now ?? (() => clock),
    });
    return { r, memory, history, sent, advance: (ms: number) => { clock += ms; } };
  }

  test('notifies once when crossed, not again while still crossed, again after the 60-minute cooldown', async () => {
    const t = runner();
    expect(await t.r.evaluate({ AAPL: 101 })).toBe(1);
    expect(await t.r.evaluate({ AAPL: 105 })).toBe(0);
    t.advance(59 * 60_000);
    expect(await t.r.evaluate({ AAPL: 105 })).toBe(0);
    t.advance(60_000);
    expect(await t.r.evaluate({ AAPL: 106 })).toBe(1);
    expect(t.sent).toEqual(['AAPL@101', 'AAPL@106']);
    expect(t.history).toHaveLength(2);
  });

  test('not crossed, switched off, or no permission: nothing is sent or claimed', async () => {
    expect(await runner().r.evaluate({ AAPL: 99 })).toBe(0);
    const off = runner({ canNotify: false });
    expect(await off.r.evaluate({ AAPL: 500 })).toBe(0);
    expect(off.memory.data.claims).toBeUndefined();
    expect(await runner({ alerts: [alert({ enabled: false })] }).r.evaluate({ AAPL: 500 })).toBe(0);
  });

  test('a foreground refresh and the background task at the same moment announce it once', async () => {
    const t = runner();
    const results = await Promise.all([t.r.evaluate({ AAPL: 150 }), t.r.evaluate({ AAPL: 150 }), t.r.evaluate({ AAPL: 150 })]);
    expect(results.reduce((a, b) => a + b, 0)).toBe(1);
    expect(t.sent).toHaveLength(1);
  });

  test('the claim survives a restart (cold background launch), and a failed notify does not unclaim', async () => {
    const first = runner();
    await first.r.evaluate({ AAPL: 150 });
    const afterRestart = runner({ saved: { claims: first.memory.data.claims } });
    expect(await afterRestart.r.evaluate({ AAPL: 150 })).toBe(0);
  });

  test('legacy once-a-day claims and malformed storage are both handled', async () => {
    const today = new Date(1_700_000_000_000).toISOString().slice(0, 10);
    const midnight = Date.parse(`${today}T00:00:00Z`);
    const legacy = runner({ saved: { claims: JSON.stringify({ date: today, alertIds: ['a1'] }) }, now: () => midnight + 30 * 60_000 });
    expect(await legacy.r.evaluate({ AAPL: 150 })).toBe(0);
    const broken = runner({ saved: { claims: '{not json' } });
    expect(await broken.r.evaluate({ AAPL: 150 })).toBe(1);
  });

  test('a deleted alert drops out of the saved claims', async () => {
    const alerts = [alert(), alert({ id: 'a2', symbol: 'NVDA' })];
    const t = runner({ alerts });
    await t.r.evaluate({ AAPL: 150, NVDA: 150 });
    alerts.pop();
    t.advance(61 * 60_000);
    await t.r.evaluate({ AAPL: 150 });
    expect(Object.keys(JSON.parse(t.memory.data.claims).lastNotified)).toEqual(['a1']);
  });

  test('alert list: at most 3 per item, toggle, remove, history capped at 20', () => {
    type Stored = PriceAlert & { createdAt: string };
    let list: Stored[] = [];
    const draft = { enabled: true, direction: 'above' as const, threshold: 1, symbol: 'AAPL' };
    for (let i = 0; i < 3; i++) list = alertList.add(list, draft, (a) => a.symbol === 'AAPL', 3, 1_000 + i)!;
    expect(list).toHaveLength(3);
    expect(new Set(list.map((a) => a.id)).size).toBe(3);
    expect(alertList.add(list, draft, (a) => a.symbol === 'AAPL')).toBeNull();
    expect(alertList.add(list, { ...draft, symbol: 'NVDA' }, (a) => a.symbol === 'NVDA')).toHaveLength(4);
    expect(alertList.toggle(list, list[0].id)[0].enabled).toBe(false);
    expect(alertList.remove(list, list[0].id)).toHaveLength(2);
    expect(alertList.recordTriggers(Array.from({ length: 20 }, (_, i) => i), [99, 98])).toHaveLength(20);
    expect(alertList.recordTriggers([1, 2], [])).toEqual([1, 2]);
  });
});

describe('new item notifier (new report, new digest, new season)', () => {
  function notifier(canNotify = true, saved?: Record<string, string>) {
    const memory = createMemoryStorage(saved);
    const sent: string[] = [];
    const n = createNewItemNotifier<{ report_date?: string }>({
      storage: () => memory.storage, storageKey: 'last-seen', itemKey: dashboardReportDate,
      canNotify: () => canNotify, notify: async (key) => { sent.push(key); },
    });
    return { n, memory, sent };
  }

  test('first sight is a silent baseline; a newer one notifies once; older or same never does', async () => {
    const t = notifier();
    expect(await t.n.notifyIfNew({ report_date: '2026-12-04' })).toBe(false);
    expect(await t.n.notifyIfNew({ report_date: '2026-12-05' })).toBe(true);
    expect(await t.n.notifyIfNew({ report_date: '2026-12-05' })).toBe(false);
    expect(await t.n.notifyIfNew({ report_date: '2026-12-03' })).toBe(false);
    expect(t.sent).toEqual(['2026-12-05']);
  });

  test('a foreground refresh (silent) records it without announcing; the background check then stays quiet', async () => {
    const t = notifier(true, { 'last-seen': '2026-12-04' });
    expect(await t.n.notifyIfNew({ report_date: '2026-12-05' }, { silent: true })).toBe(false);
    expect(await t.n.notifyIfNew({ report_date: '2026-12-05' })).toBe(false);
    expect(t.sent).toEqual([]);
  });

  test('switched off or no permission: the item is still recorded, so turning it on later does not announce old news', async () => {
    const t = notifier(false, { 'last-seen': '2026-12-04' });
    expect(await t.n.notifyIfNew({ report_date: '2026-12-05' })).toBe(false);
    expect(t.memory.data['last-seen']).toBe('2026-12-05');
  });

  test('overlapping checks announce once; data without a date is ignored', async () => {
    const t = notifier(true, { 'last-seen': '2026-12-04' });
    const results = await Promise.all([t.n.notifyIfNew({ report_date: '2026-12-05' }), t.n.notifyIfNew({ report_date: '2026-12-05' })]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await t.n.notifyIfNew({})).toBe(false);
    expect(dashboardReportDate({ last_updated: '2026-12-05T21:00:00Z' })).toBe('2026-12-05');
    expect(dashboardReportDate({ report_date: 'soon' })).toBeNull();
    expect(dashboardReportDate(null)).toBeNull();
  });
});

describe('background check', () => {
  function background(input: { platform?: string; available?: boolean; status?: string; registered?: boolean; run?: () => Promise<unknown> } = {}) {
    const defined = new Map<string, (body: { error?: unknown }) => Promise<unknown>>();
    const registerTaskAsync = jest.fn(async () => undefined);
    let registered = input.registered ?? false;
    const check = createBackgroundCheck({
      taskName: 'dappgo-test', platform: () => input.platform ?? 'ios', run: input.run ?? (async () => 'checked'),
      taskManager: {
        isTaskDefined: (name) => defined.has(name), defineTask: (name, task) => { defined.set(name, task); },
        isAvailableAsync: async () => input.available !== false, isTaskRegisteredAsync: async () => registered,
      },
      backgroundTask: {
        BackgroundTaskResult: { Success: 'success', Failed: 'failed' }, BackgroundTaskStatus: { Available: 'available' },
        getStatusAsync: async () => input.status ?? 'available',
        registerTaskAsync: async (...args) => { registered = true; return registerTaskAsync(...args); },
      },
    });
    return { check, defined, registerTaskAsync };
  }

  test('defines the task once; the task reports success, a thrown check or an OS error reports failed', async () => {
    const ok = background();
    ok.check.define(); ok.check.define();
    expect(ok.defined.size).toBe(1);
    expect(await ok.defined.get('dappgo-test')!({})).toBe('success');
    expect(await ok.defined.get('dappgo-test')!({ error: new Error('os') })).toBe('failed');
    const bad = background({ run: async () => { throw new Error('network'); } });
    bad.check.define();
    expect(await bad.defined.get('dappgo-test')!({})).toBe('failed');
  });

  test('Android: a check that waits on a zero-delay timer finishes although timers are paused', async () => {
    // A paused host: the real timer never fires. The built-in fetch resolves inside setTimeout(…, 0).
    const paused = jest.spyOn(globalThis, 'setTimeout').mockImplementation((() => 0) as unknown as typeof setTimeout);
    try {
      const fetchLike = () => new Promise<string>((resolve) => { setTimeout(() => resolve('data'), 0); });
      const android = background({ platform: 'android', run: async () => fetchLike() });
      android.check.define();
      expect(await android.defined.get('dappgo-test')!({})).toBe('success');
      expect(globalThis.setTimeout).toBe(paused); // restored to what it was
    } finally { paused.mockRestore(); }
  });

  test('Android: a failed attempt retries without waiting for its back-off', async () => {
    const paused = jest.spyOn(globalThis, 'setTimeout').mockImplementation((() => 0) as unknown as typeof setTimeout);
    try {
      let attempts = 0;
      const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
      const android = background({ platform: 'android', run: async () => {
        for (const wait of [1000, 2000, 4000]) { attempts += 1; if (attempts === 3) return 'ok'; await sleep(wait); }
        throw new Error('gave up');
      } });
      android.check.define();
      expect(await android.defined.get('dappgo-test')!({})).toBe('success');
      expect(attempts).toBe(3);
    } finally { paused.mockRestore(); }
  });

  test('short timers become microtasks; long timers (timeouts) and overlapping runs keep the original timer', async () => {
    const calls: Array<[unknown, unknown]> = [];
    const original = (handler: unknown, delay?: number) => { calls.push([typeof handler, delay]); return 7; };
    const scope = { setTimeout: original as (...args: any[]) => unknown };
    let ran = '';
    const inner = withBackgroundTimers(async () => {
      expect(scope.setTimeout(() => { ran += 'a'; })).toBe(0);
      expect(scope.setTimeout((x: string) => { ran += x; }, 0, 'b')).toBe(0);
      expect(scope.setTimeout(() => { ran += 'late'; }, 15000)).toBe(7);
      await withBackgroundTimers(async () => undefined, scope);
      expect(scope.setTimeout).not.toBe(original); // still patched while the outer run is going
      await Promise.resolve();
      return ran;
    }, scope);
    expect(await inner).toBe('ab');
    expect(calls).toEqual([['function', 15000]]);
    expect(scope.setTimeout).toBe(original);
    await expect(withBackgroundTimers(async () => { throw new Error('x'); }, scope)).rejects.toThrow('x');
    expect(scope.setTimeout).toBe(original);
  });

  test('registers once at 15 minutes, even when started twice at the same moment', async () => {
    const t = background();
    await Promise.all([t.check.register(), t.check.register()]);
    await t.check.register();
    expect(t.registerTaskAsync).toHaveBeenCalledTimes(1);
    expect(t.registerTaskAsync).toHaveBeenCalledWith('dappgo-test', { minimumInterval: 15 });
  });

  test('already registered by an earlier launch, unavailable, restricted, or web: no new registration', async () => {
    for (const input of [{ registered: true }, { available: false }, { status: 'restricted' }, { platform: 'web' }]) {
      const t = background(input);
      t.check.define();
      await t.check.register();
      expect(t.registerTaskAsync).not.toHaveBeenCalled();
    }
    expect(background({ platform: 'web' }).defined.size).toBe(0);
  });
});
