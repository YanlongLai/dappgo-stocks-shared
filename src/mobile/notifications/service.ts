/**
 * Notification service every DappGo app shares: permission, local and scheduled notifications,
 * and "the user tapped a notification" routing. It knows nothing about stocks, news or games.
 *
 * The native library (expo-notifications) is handed in by the app, loaded lazily, so this file works
 * with any library version, in an app without push (local reminders only), and in plain unit tests
 * (see ./testing/fake-notifications). A missing library makes every call a quiet no-op: a
 * notification must never crash an app.
 */

export type PermissionStatus = 'undetermined' | 'granted' | 'denied';
export type NotificationData = Record<string, unknown>;

export type NotificationContent = { title: string; body: string; data?: NotificationData };

/** When a scheduled notification fires. `null` trigger = now. */
export type NotificationTrigger =
  | null
  | { type: 'daily'; hour: number; minute: number }
  | { type: 'date'; date: number | Date }
  | { type: 'timeInterval'; seconds: number; repeats?: boolean };

type Subscription = { remove(): void };
type NotificationResponse = { notification: { request: { identifier: string; content: { data?: NotificationData | null } } } };

/** The subset of expo-notifications the service uses. */
export type NotificationsLike = {
  setNotificationHandler?(handler: { handleNotification: () => Promise<Record<string, boolean>> }): void;
  getPermissionsAsync(): Promise<{ status: string; canAskAgain?: boolean }>;
  requestPermissionsAsync(): Promise<{ status: string; canAskAgain?: boolean }>;
  scheduleNotificationAsync(request: { content: NotificationContent; trigger: unknown; identifier?: string }): Promise<string>;
  cancelScheduledNotificationAsync(identifier: string): Promise<void>;
  cancelAllScheduledNotificationsAsync?(): Promise<void>;
  setNotificationChannelAsync?(id: string, channel: { name: string; importance: unknown }): Promise<unknown>;
  AndroidImportance?: { DEFAULT: unknown };
  getDevicePushTokenAsync?(): Promise<{ data: unknown }>;
  getLastNotificationResponseAsync?(): Promise<NotificationResponse | null>;
  addNotificationReceivedListener?(listener: (notification: NotificationResponse['notification']) => void): Subscription;
  addNotificationResponseReceivedListener?(listener: (response: NotificationResponse) => void): Subscription;
};

export type NotificationServiceDeps = {
  /** Lazily load expo-notifications; null (or a throw) when the native module is missing. */
  loadNotifications: () => NotificationsLike | null;
  /** 'ios' | 'android' | 'web' | … */
  platform: () => string;
  /** Android 13+ needs a channel before the first notification. */
  androidChannel?: { id: string; name: string };
  /** How a notification shows while the app is open. Defaults: banner + list, no sound, no badge. */
  foreground?: { sound?: boolean; badge?: boolean };
};

function normalize(status: string | undefined): PermissionStatus {
  return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
}

export function createNotificationService(deps: NotificationServiceDeps) {
  let lib: NotificationsLike | null | undefined;
  let received: Subscription | null = null;
  let responded: Subscription | null = null;
  /** The last notification already routed, so a cold-start tap and the live listener never both navigate. */
  let lastHandledId: string | null = null;
  let channelReady = false;

  function notifications(): NotificationsLike | null {
    if (lib !== undefined) return lib;
    try { lib = deps.loadNotifications() ?? null; } catch { lib = null; }
    if (lib?.setNotificationHandler) {
      const sound = deps.foreground?.sound === true;
      const badge = deps.foreground?.badge === true;
      try {
        lib.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: sound, shouldSetBadge: badge,
          }),
        });
      } catch { /* display defaults apply */ }
    }
    return lib;
  }

  async function ensureAndroidChannel(): Promise<void> {
    const n = notifications();
    if (channelReady || deps.platform() !== 'android' || !n?.setNotificationChannelAsync || !deps.androidChannel) return;
    try {
      await n.setNotificationChannelAsync(deps.androidChannel.id, { name: deps.androidChannel.name, importance: n.AndroidImportance?.DEFAULT });
      channelReady = true;
    } catch { /* fail-open */ }
  }

  /** Raw permission, with canAskAgain; null when the library is missing. Never prompts. */
  async function permission(): Promise<{ status: string; canAskAgain?: boolean } | null> {
    const n = notifications();
    if (!n) return null;
    try { return await n.getPermissionsAsync(); } catch { return null; }
  }

  /** Never prompts. */
  async function permissionStatus(): Promise<PermissionStatus> {
    return normalize((await permission())?.status);
  }

  /** Shows the OS prompt when not granted yet. Only call after the user chose to turn notifications on. */
  async function requestPermission(): Promise<PermissionStatus> {
    const n = notifications();
    if (!n) return 'undetermined';
    try {
      await ensureAndroidChannel();
      const existing = normalize((await n.getPermissionsAsync()).status);
      if (existing === 'granted') return 'granted';
      return normalize((await n.requestPermissionsAsync()).status);
    } catch {
      return 'undetermined';
    }
  }

  function nativeTrigger(trigger: NotificationTrigger): unknown {
    if (trigger === null) return null;
    if (trigger.type === 'date') return { type: 'date', date: trigger.date };
    if (trigger.type === 'timeInterval') return { type: 'timeInterval', seconds: trigger.seconds, repeats: trigger.repeats === true };
    return { type: 'daily', hour: trigger.hour, minute: trigger.minute };
  }

  /**
   * Show (trigger null) or schedule a local notification. With `id`, an earlier notification with the
   * same id is replaced. Returns false when nothing was scheduled. Never prompts, never throws.
   */
  async function schedule(content: NotificationContent, trigger: NotificationTrigger = null, id?: string): Promise<boolean> {
    const n = notifications();
    if (!n) return false;
    try {
      await ensureAndroidChannel();
      if (id) { try { await n.cancelScheduledNotificationAsync(id); } catch { /* none scheduled */ } }
      await n.scheduleNotificationAsync({
        content: { title: content.title, body: content.body, data: content.data ?? {} },
        trigger: nativeTrigger(trigger),
        ...(id ? { identifier: id } : {}),
      });
      return true;
    } catch {
      return false;
    }
  }

  /** Show a local notification now. */
  function notify(content: NotificationContent): Promise<boolean> { return schedule(content, null); }

  async function cancel(id: string): Promise<void> {
    try { await notifications()?.cancelScheduledNotificationAsync(id); } catch { /* nothing to cancel */ }
  }

  async function cancelAll(): Promise<void> {
    try { await notifications()?.cancelAllScheduledNotificationsAsync?.(); } catch { /* nothing to cancel */ }
  }

  /** The APNs / FCM device token, or null. Never prompts. */
  async function devicePushToken(): Promise<string | null> {
    try {
      const token = (await notifications()?.getDevicePushTokenAsync?.())?.data;
      return typeof token === 'string' && token ? token : null;
    } catch {
      return null;
    }
  }

  function route(response: NotificationResponse, onOpen: (data: NotificationData) => void): void {
    const id = response.notification.request.identifier;
    if (lastHandledId === id) return;
    lastHandledId = id;
    try { onOpen(response.notification.request.content.data ?? {}); } catch { /* the app's router must not break delivery */ }
  }

  /**
   * Route the tap that launched the app (cold start), if any. `onOpened` already does this; call it
   * directly only to wait for it. The same notification is never routed twice.
   */
  async function openLaunchNotification(onOpen: (data: NotificationData) => void): Promise<void> {
    try {
      const initial = await notifications()?.getLastNotificationResponseAsync?.();
      if (initial) route(initial, onOpen);
    } catch { /* no pending tap */ }
  }

  /**
   * Route notification taps to the app: the tap that launched the app (cold start) and every later
   * tap, each exactly once. Call once after the navigator has mounted. Returns the cleanup.
   */
  function onOpened(onOpen: (data: NotificationData) => void, onReceived?: (id: string) => void): () => void {
    const n = notifications();
    if (!n) return () => undefined;
    if (!received && onReceived && n.addNotificationReceivedListener) {
      received = n.addNotificationReceivedListener((notification) => onReceived(notification.request.identifier));
    }
    if (!responded && n.addNotificationResponseReceivedListener) {
      responded = n.addNotificationResponseReceivedListener((response) => route(response, onOpen));
    }
    void openLaunchNotification(onOpen);
    return () => {
      received?.remove(); responded?.remove();
      received = null; responded = null;
    };
  }

  return {
    isAvailable: () => notifications() !== null,
    permission, permissionStatus, requestPermission,
    schedule, notify, cancel, cancelAll,
    devicePushToken, ensureAndroidChannel, onOpened, openLaunchNotification,
  };
}

export type NotificationService = ReturnType<typeof createNotificationService>;
