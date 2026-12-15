import { createPushOptIn, PUSH_OPT_IN_STORAGE_KEY } from './push-opt-in';
import { createPushRegistration } from './push-registration';
import { createNotificationService } from './service';
import { createFakeNotifications, createMemoryStorage } from './testing/fake-notifications';

/**
 * 2.1.0: the system's permission alone is not the user's choice. The real opt-in on the real registration.
 * Nothing here knows about the privacy form: the user's own request does not wait for it.
 */
const flush = async () => { for (let i = 0; i < 80; i++) await Promise.resolve(); };

type World = { uid: string | null; os: 'granted' | 'undetermined'; stored: Record<string, unknown> };

function device(world: Partial<World> = {}) {
  const w: World = { uid: null, os: 'granted', stored: {}, ...world };
  const fake = createFakeNotifications({ status: w.os, promptAnswer: 'granted' });
  const service = createNotificationService({
    loadNotifications: () => fake.lib, platform: () => 'android', androidChannel: { id: 'default', name: 'DappGo' },
  });
  const readToken = jest.spyOn(service, 'devicePushToken');
  const ensureAuth = jest.fn(async () => { w.uid ??= 'new-uid'; return w.uid; });
  const registered = jest.fn(async () => w.uid !== null);
  const sendDevice = jest.fn(async () => ({ status: 'sent' as const }));
  const sendPrefs = jest.fn(async (set: Record<string, unknown>) => { Object.assign(w.stored, set); });
  const onSwitch = jest.fn();
  const registration = createPushRegistration({
    service, platform: () => 'android', allowed: () => true,
    describeDevice: () => ({ platform: 'android' }), ensureAuth,
    gateway: { sendDevice, readPrefs: async () => ({ ...w.stored }), sendPrefs }, defaultPrefs: { enabled: true },
  });
  const memory = createMemoryStorage();
  const optIn = createPushOptIn({
    mode: 'card', storage: () => memory.storage, isNative: () => true, permission: async () => ({ status: await service.permissionStatus(), canAskAgain: true }),
    register: (options) => registration.registerIfPossible(options), ask: jest.fn(), onPermission: jest.fn(), onSwitch, ready: () => true, watch: [],
    registered,
  });
  return {
    w, optIn, ensureAuth, registered, sendDevice, sendPrefs, onSwitch, memory,
    launch: async () => { const stop = optIn.start(); await flush(); return stop; },
    expectNothing: () => { for (const f of [ensureAuth, sendDevice, sendPrefs, readToken]) expect(f).not.toHaveBeenCalled(); },
  };
}

test('fresh install, allowed by default (Android 12): no token, no account, nothing sent', async () => {
  const d = device();
  await d.launch(); await d.launch();
  d.expectNothing();
});

test.each([
  ['the card', (d: ReturnType<typeof device>) => d.optIn.enable()],
  ['an alert switch', (d: ReturnType<typeof device>) => d.optIn.requestDirect()],
  ['the settings switch', (d: ReturnType<typeof device>) => d.optIn.turnOn()],
])('%s registers the device, and later launches refresh the token', async (_l, act) => {
  const d = device();
  await act(d);
  expect(d.sendDevice).toHaveBeenCalledTimes(1);
  expect(d.w.stored.enabled).toBe(true);
  await d.launch();
  expect(d.sendDevice).toHaveBeenCalledTimes(2);
});

test('upgrade: a device registered by 2.0.8 keeps refreshing, with its switch as the user left it', async () => {
  const d = device({ uid: 'old', stored: { enabled: false } });
  await d.launch();
  expect(d.sendDevice).toHaveBeenCalledTimes(1);
  expect(d.sendPrefs).not.toHaveBeenCalled();
  expect(d.onSwitch).toHaveBeenLastCalledWith(false);
  // An alert of their own is local: it does not turn server push back on.
  await expect(d.optIn.requestDirect()).resolves.toBe('granted');
  expect(d.w.stored.enabled).toBe(false);
});

test('deleted data stays deleted, also when an alert is switched on', async () => {
  const d = device({ uid: 'old' });
  await d.optIn.markDataDeleted();
  d.w.uid = null;
  await d.launch();
  await expect(d.optIn.requestDirect()).resolves.toBe('granted');
  await d.launch();
  d.expectNothing();
  await d.optIn.turnOn();
  expect(d.sendDevice).toHaveBeenCalledTimes(1);
});

test.each([
  ['the card', (d: ReturnType<typeof device>) => d.optIn.enable()],
  ['an alert switch', (d: ReturnType<typeof device>) => d.optIn.requestDirect()],
])('%s when the system still has to ask: it asks, then registers at once', async (_l, act) => {
  const d = device({ os: 'undetermined' });
  await d.launch();
  d.expectNothing();
  await expect(act(d)).resolves.toBe('granted');
  expect(d.sendDevice).toHaveBeenCalledTimes(1);
  expect(d.w.stored.enabled).toBe(true);
});

test('turned off in the app: no launch registers it again, no alert, no card', async () => {
  const d = device();
  await d.optIn.turnOn(); await d.optIn.noteTurnedOff();
  d.sendDevice.mockClear();
  await d.launch();
  await d.optIn.requestDirect();
  expect(d.sendDevice).not.toHaveBeenCalled();
  expect(await d.optIn.canOffer()).toBe(false);
});

test('an anonymous account made later for another feature (feedback) is not a choice', async () => {
  const d = device();
  await d.launch();
  d.w.uid = 'feedback';
  await d.launch();
  d.expectNothing();
});

test('the choice survives next to the earlier ask history', async () => {
  const d = device();
  d.memory.storage.setItem(PUSH_OPT_IN_STORAGE_KEY, JSON.stringify({ asks: 1, lastAskedAt: 5, systemDenied: false }));
  await d.optIn.noteChosen();
  expect(await d.optIn.readState()).toEqual({ asks: 1, lastAskedAt: 5, systemDenied: false, optedIn: true });
});
