import type { NotificationContent, NotificationData, NotificationsLike } from '../service';

/**
 * In-memory expo-notifications for tests: no OS, no network. Script the permission the OS would
 * give, then drive the app's notification code and read what was shown, scheduled or registered.
 * Every app's notification tests use this one fake.
 */
export type FakeNotificationsOptions = {
  /** Permission at start. */
  status?: 'undetermined' | 'granted' | 'denied';
  /** What the OS prompt answers when shown. */
  promptAnswer?: 'granted' | 'denied';
  canAskAgain?: boolean;
  token?: string | null;
};

type Response = { notification: { request: { identifier: string; content: { data?: NotificationData | null } } } };

export function createFakeNotifications(options: FakeNotificationsOptions = {}) {
  let status = options.status ?? 'undetermined';
  const calls: string[] = [];
  /** Notifications shown immediately (trigger null), oldest first. */
  const shown: Array<NotificationContent & { id: string }> = [];
  /** Notifications waiting for their trigger, by id. */
  const scheduled = new Map<string, { content: NotificationContent; trigger: unknown }>();
  const channels: string[] = [];
  let responseListener: ((response: Response) => void) | null = null;
  let receivedListener: ((notification: Response['notification']) => void) | null = null;
  let initialResponse: Response | null = null;
  let counter = 0;

  const script = {
    promptAnswer: options.promptAnswer ?? 'granted' as 'granted' | 'denied',
    canAskAgain: options.canAskAgain ?? true,
    token: options.token === undefined ? 'fake-device-token' : options.token,
    failSchedule: false,
    failToken: false,
  };

  const response = (id: string, data: NotificationData): Response => ({ notification: { request: { identifier: id, content: { data } } } });

  const lib: NotificationsLike = {
    setNotificationHandler: () => { calls.push('setHandler'); },
    async getPermissionsAsync() { return { status, canAskAgain: status === 'undetermined' || script.canAskAgain }; },
    async requestPermissionsAsync() {
      calls.push('prompt');
      if (status === 'undetermined' || (status === 'denied' && script.canAskAgain)) status = script.promptAnswer;
      return { status, canAskAgain: script.canAskAgain };
    },
    async scheduleNotificationAsync(request) {
      if (script.failSchedule) throw new Error('schedule failed');
      const id = request.identifier ?? `n${++counter}`;
      if (request.trigger === null) shown.push({ ...request.content, id });
      else scheduled.set(id, { content: request.content, trigger: request.trigger });
      calls.push(`schedule:${id}`);
      return id;
    },
    async cancelScheduledNotificationAsync(id) { scheduled.delete(id); calls.push(`cancel:${id}`); },
    async cancelAllScheduledNotificationsAsync() { scheduled.clear(); calls.push('cancelAll'); },
    async setNotificationChannelAsync(id) { channels.push(id); return null; },
    AndroidImportance: { DEFAULT: 3 },
    async getDevicePushTokenAsync() {
      calls.push('token');
      if (script.failToken || !script.token) throw new Error('no token');
      return { data: script.token };
    },
    async getLastNotificationResponseAsync() { return initialResponse; },
    addNotificationReceivedListener(listener) { receivedListener = listener; return { remove: () => { receivedListener = null; } }; },
    addNotificationResponseReceivedListener(listener) { responseListener = listener; return { remove: () => { responseListener = null; } }; },
  };

  return {
    lib,
    calls,
    shown,
    scheduled,
    channels,
    script,
    get status() { return status; },
    /** The user changed the permission in the OS settings. */
    setStatus(next: 'undetermined' | 'granted' | 'denied') { status = next; },
    /** The app was launched by tapping this notification (cold start). */
    launchedFrom(id: string, data: NotificationData) { initialResponse = response(id, data); },
    /** The user taps a notification while the app is running. */
    tap(id: string, data: NotificationData) { responseListener?.(response(id, data)); },
    /** A notification arrives while the app is open. */
    receive(id: string, data: NotificationData = {}) { receivedListener?.(response(id, data).notification); },
    prompts: () => calls.filter((c) => c === 'prompt').length,
  };
}

export type FakeNotifications = ReturnType<typeof createFakeNotifications>;

/** In-memory AsyncStorage for tests. */
export function createMemoryStorage(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    storage: {
      getItem: async (key: string) => (key in data ? data[key] : null),
      setItem: async (key: string, value: string) => { data[key] = value; },
      removeItem: async (key: string) => { delete data[key]; },
    },
  };
}
