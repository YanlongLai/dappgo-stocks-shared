/**
 * Push opt-in, shared by every app (Owner 2026-11-19: as close to on-by-default as the stores allow).
 *
 * - Launch: when the OS already allows notifications, the device token is synced silently
 *   (no prompt) and the in-app preferences are left as the user set them.
 * - First meaningful use (the app decides when: `ready`): one in-app pre-prompt in our words.
 *   Enable → system prompt → token + in-app switch on. Later → asked at most once more, after
 *   `reaskDays`. A system denial ends it: Settings then links to the OS settings instead.
 * - iOS provisional (quiet) authorization is deliberately not used.
 * - "Delete my data" sets `dataDeleted`: no launch sync and no pre-prompt until the user turns
 *   push back on.
 */
import type { PushRegisterOptions, PushRegisterResult } from './push-registration';

export type PushOptInRules = { reaskDays: number; maxAsks: number; settleMs: number };
export const DEFAULT_PUSH_OPT_IN_RULES: PushOptInRules = { reaskDays: 7, maxAsks: 2, settleMs: 4_000 };
export const PUSH_OPT_IN_STORAGE_KEY = '@dappgo/push-opt-in/v1';
const DAY_MS = 24 * 60 * 60 * 1000;

export type PushOptInState = { asks: number; lastAskedAt: number | null; systemDenied: boolean; dataDeleted?: boolean };
export type PushPermission = { status: string; canAskAgain?: boolean };

export function shouldOfferPushOptIn(
  state: PushOptInState, permission: PushPermission, now: number, rules: PushOptInRules = DEFAULT_PUSH_OPT_IN_RULES,
): boolean {
  if (permission.status === 'granted') return false;
  // A system denial ends the asks. Android 13+ reports a never-asked permission as denied with
  // canAskAgain, so the OS flag alone is not enough: a denial that followed our own Enable is recorded.
  if (state.systemDenied) return false;
  if (state.dataDeleted) return false;
  if (permission.status === 'denied' && permission.canAskAgain !== true) return false;
  if (state.asks >= rules.maxAsks) return false;
  if (state.lastAskedAt !== null && now - state.lastAskedAt < rules.reaskDays * DAY_MS) return false;
  return true;
}

type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };

export type PushOptInDeps = {
  storage: () => Storage;
  isNative: () => boolean;
  now?: () => number;
  /** Current OS permission; null when notifications are unavailable. Never prompts. */
  permission: () => Promise<PushPermission | null>;
  register: (options: PushRegisterOptions) => Promise<PushRegisterResult>;
  /** Show the app's pre-prompt (title, body, Later / Enable). */
  ask: (choice: { onEnable: () => Promise<void>; onLater: () => void }) => void;
  onPermission: (status: 'granted' | 'denied') => void;
  /** Mirror the stored master switch into the in-app switch. */
  onSwitch: (enabled: boolean) => void;
  /** First meaningful use: onboarding done, content on screen, no other sheet or system prompt up. */
  ready: () => boolean;
  /** Stores whose changes can make `ready` true; each returns its unsubscribe. */
  watch: Array<(listener: () => void) => () => void>;
  rules?: PushOptInRules;
  storageKey?: string;
  /**
   * 'prompt' (default): `start` offers the pre-prompt once per launch. 'card': `start` only syncs the token;
   * the question is the inline card (push-card.ts) or the user switching an alert on (`requestDirect`).
   */
  mode?: 'prompt' | 'card';
};
export type DirectPushResult = 'granted' | 'denied' | 'open-settings' | 'unavailable' | 'failed';

export function createPushOptIn(deps: PushOptInDeps) {
  const rules = deps.rules ?? DEFAULT_PUSH_OPT_IN_RULES;
  const key = deps.storageKey ?? PUSH_OPT_IN_STORAGE_KEY;
  const now = deps.now ?? Date.now;

  async function readState(): Promise<PushOptInState> {
    try {
      const raw = await deps.storage().getItem(key);
      const value = raw ? JSON.parse(raw) : null;
      if (value && typeof value.asks === 'number') {
        return {
          asks: value.asks,
          lastAskedAt: typeof value.lastAskedAt === 'number' ? value.lastAskedAt : null,
          systemDenied: value.systemDenied === true,
          ...(value.dataDeleted === true ? { dataDeleted: true } : {}),
        };
      }
    } catch { /* corrupt or unavailable storage: start fresh */ }
    return { asks: 0, lastAskedAt: null, systemDenied: false };
  }

  async function writeState(state: PushOptInState): Promise<void> {
    try { await deps.storage().setItem(key, JSON.stringify(state)); } catch { /* next launch asks again at worst */ }
  }

  /** Launch path: sync the token when the OS already allows it. Never prompts, never throws. */
  async function syncAtLaunch(): Promise<PushRegisterResult | 'skipped'> {
    try {
      if (!deps.isNative()) return 'skipped';
      const permission = await deps.permission();
      if (permission?.status !== 'granted') return 'skipped';
      deps.onPermission('granted');
      if ((await readState()).dataDeleted) return 'skipped';
      return await deps.register({ prompt: false, enable: false, onEnabled: deps.onSwitch });
    } catch {
      return 'skipped';
    }
  }

  /** The user said yes in our words: the system asks, then token and in-app switch. A refusal is recorded. */
  async function enable(): Promise<DirectPushResult> {
    const result = await deps.register({ prompt: true, enable: true, onEnabled: deps.onSwitch });
    if (result === 'denied') {
      await writeState({ ...(await readState()), systemDenied: true });
      deps.onPermission('denied');
      return 'denied';
    }
    if (result === 'failed') return 'failed';
    // 'unavailable' on a simulator still means the OS allowed notifications.
    const after = await deps.permission();
    if (after?.status !== 'granted') return 'unavailable';
    deps.onPermission('granted');
    deps.onSwitch(true);
    return 'granted';
  }

  /** May the question be shown now? The same limits and the same stored state for pre-prompt and card. */
  async function canOffer(): Promise<boolean> {
    try {
      if (!deps.isNative()) return false;
      const permission = await deps.permission();
      return permission != null && shouldOfferPushOptIn(await readState(), permission, now(), rules);
    } catch { return false; }
  }

  /** The card was closed: this counts as one ask. */
  async function noteDismissed(): Promise<void> {
    const state = await readState();
    await writeState({ ...state, asks: state.asks + 1, lastAskedAt: now() });
  }

  /**
   * The user switched an alert on: the system asks directly, without our question first. 'open-settings' when
   * it was refused before; only the OS settings can change that. Call it from the tap, never at launch.
   */
  async function requestDirect(): Promise<DirectPushResult> {
    try {
      if (!deps.isNative()) return 'unavailable';
      const permission = await deps.permission();
      if (!permission) return 'unavailable';
      if (permission.status !== 'granted') {
        if (permission.canAskAgain === false || (await readState()).systemDenied) return 'open-settings';
      }
      await clearDataDeleted();
      return await enable();
    } catch { return 'failed'; }
  }

  /** Show the pre-prompt when the rules allow it. Never throws. */
  async function offer(): Promise<'asked' | 'skipped'> {
    try {
      if (!deps.isNative()) return 'skipped';
      const permission = await deps.permission();
      if (!permission) return 'skipped';
      const at = now();
      const state = await readState();
      if (!shouldOfferPushOptIn(state, permission, at, rules)) return 'skipped';
      state.asks += 1;
      state.lastAskedAt = at;
      await writeState(state);
      deps.ask({
        onLater: () => undefined,
        onEnable: async () => { await enable(); },
      });
      return 'asked';
    } catch {
      return 'skipped';
    }
  }

  /**
   * Call once from the root layout. Syncs the token now and offers the pre-prompt once per launch,
   * a few seconds after the first meaningful use. Returns cleanup.
   */
  function start(): () => void {
    void syncAtLaunch();
    if (deps.mode === 'card') return () => undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let offered = false;
    const check = () => {
      if (offered || timer || !deps.ready()) return;
      timer = setTimeout(() => {
        timer = null;
        if (offered || !deps.ready()) return;
        offered = true;
        void offer();
      }, rules.settleMs);
    };
    const unsubscribers = deps.watch.map((subscribe) => subscribe(check));
    check();
    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      if (timer) clearTimeout(timer);
    };
  }

  /** After "Delete my data": stop this device from re-registering until the user turns push back on. */
  async function markDataDeleted(): Promise<void> {
    const state = await readState();
    await deps.storage().setItem(key, JSON.stringify({ ...state, dataDeleted: true }));
    deps.onSwitch(false);
  }

  /** The user chose push again: launch sync and registration resume. */
  async function clearDataDeleted(): Promise<void> {
    const state = await readState();
    if (!state.dataDeleted) return;
    const { dataDeleted: _dropped, ...rest } = state;
    await writeState(rest);
  }

  return { syncAtLaunch, offer, start, canOffer, noteDismissed, enable, requestDirect, markDataDeleted, clearDataDeleted, readState };
}

export type PushOptIn = ReturnType<typeof createPushOptIn>;
