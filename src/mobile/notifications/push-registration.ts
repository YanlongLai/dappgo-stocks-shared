/**
 * Remote push registration, shared by every app that sends server pushes: OS permission → device
 * token → register the device with the DappGo app-data gateway → fill missing preference defaults.
 *
 * App-specific parts are injected: the gateway client, auth, the device description
 * (bundle id, markets or topics) and the default preferences. Never throws; returns what happened.
 */
import type { NotificationService } from './service';

/** waiting: the OS allows notifications, but the privacy form is not answered yet; nothing was read or sent. */
export type PushRegisterResult = 'registered' | 'denied' | 'unavailable' | 'failed' | 'waiting';

export interface PushRegisterOptions {
  /** Ask the OS for permission when it is not granted yet (default true). */
  prompt?: boolean;
  /** Explicit opt-in: turn the in-app master switch on (default true). */
  enable?: boolean;
  /** Told the master switch value now stored for this device. */
  onEnabled?: (enabled: boolean) => void;
}

type SendResult = { status: 'sent' | 'queued' };

export type PushRegistrationDeps<Device extends object> = {
  service: NotificationService;
  platform: () => string;
  /** False while push registration is switched off for this build (privacy config). */
  allowed: () => boolean;
  /**
   * The privacy form is answered, or not needed here (`collection.getSnapshot().answered`). While false the OS may
   * still be asked, but no token is read, no account is made and nothing is sent. Left out: no such check (2.0.x).
   */
  mayRegister?: () => boolean;
  /** The gateway device body for this install, without the push token; null off iOS/Android. */
  describeDevice: () => Device | null;
  /** Signed-in (anonymous) user id, or null when auth is unavailable. */
  ensureAuth: () => Promise<string | null>;
  gateway: {
    sendDevice: (body: Device & { push_token: string }) => Promise<SendResult>;
    /** The stored preferences; throws when unreadable. */
    readPrefs: () => Promise<Record<string, unknown> | null | undefined>;
    sendPrefs: (set: Record<string, unknown>) => Promise<unknown>;
  };
  /** Preferences written the first time a device registers (only fields the server does not have yet). */
  defaultPrefs: Readonly<Record<string, unknown>>;
  log?: (message: string, detail?: unknown) => void;
};

/**
 * Prefs fields to write. Only fields the stored prefs do not have yet are filled with defaults, so a
 * token refresh never resets the user's choices or a master switch they turned off. `enable`
 * (an explicit opt-in) also sets the master switch on.
 */
export function prefsPatch(
  defaults: Readonly<Record<string, unknown>>, existing: Record<string, unknown> | null | undefined, enable: boolean,
): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(defaults)) {
    if (!existing || existing[key] === undefined) patch[key] = value;
  }
  if (enable) patch.enabled = true;
  return Object.keys(patch).length > 0 ? patch : null;
}

export function createPushRegistration<Device extends object>(deps: PushRegistrationDeps<Device>) {
  const log = deps.log ?? (() => undefined);

  /**
   * - `prompt: true` (default) shows the OS permission prompt when needed: only after the user chose
   *   to turn notifications on.
   * - `prompt: false` is the silent launch sync: it only runs when the OS already allows notifications.
   */
  async function registerIfPossible(options: PushRegisterOptions = {}): Promise<PushRegisterResult> {
    const prompt = options.prompt ?? true;
    const enable = options.enable ?? true;
    const platform = deps.platform();
    if (!deps.allowed() || !deps.service.isAvailable()) return 'unavailable';
    if (platform !== 'ios' && platform !== 'android') return 'unavailable';
    const device = deps.describeDevice();
    if (!device) return 'unavailable';

    try {
      // Android 13+ POST_NOTIFICATIONS goes through the same permission call.
      await deps.service.ensureAndroidChannel();
      // One permission read per attempt: requestPermission reads first and prompts only when needed.
      const status = prompt ? await deps.service.requestPermission() : await deps.service.permissionStatus();
      if (status !== 'granted') return 'denied';
      if (deps.mayRegister && !deps.mayRegister()) return 'waiting';

      const token = await deps.service.devicePushToken();
      if (!token) { log('no device token'); return 'failed'; }

      const uid = await deps.ensureAuth();
      if (!uid) { log('no uid; registration skipped'); return 'failed'; }

      const result = await deps.gateway.sendDevice({ ...device, push_token: token });
      // Prefs: fill only missing defaults so a token refresh keeps the user's choices.
      let existing: Record<string, unknown> | null = null;
      let prefsKnown = false;
      if (result.status === 'sent') {
        try {
          existing = (await deps.gateway.readPrefs()) ?? {};
          prefsKnown = true;
        } catch { /* unreadable: only the explicit opt-in below */ }
      }
      // Without the stored prefs, never overwrite them with defaults.
      const prefs = prefsKnown ? prefsPatch(deps.defaultPrefs, existing, enable) : (enable ? { enabled: true } : null);
      if (prefs) await deps.gateway.sendPrefs(prefs);
      log(`registered ${result.status}`);
      // Unknown stored prefs on a silent sync: leave the in-app switch as it is.
      if (enable || prefsKnown) options.onEnabled?.(enable || existing?.enabled !== false);
      return 'registered';
    } catch (error) {
      log('registration failed', error);
      return 'failed';
    }
  }

  return { registerIfPossible, describeDevice: deps.describeDevice };
}

export type PushRegistration = ReturnType<typeof createPushRegistration>;
