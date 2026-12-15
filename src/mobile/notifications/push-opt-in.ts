/**
 * Push opt-in, shared by every app (Owner 2026-11-19: as close to on-by-default as the stores allow).
 *
 * - Launch: when the OS already allows notifications, the device token is synced silently
 *   (no prompt) and the in-app preferences are left as the user set them.
 * - First meaningful use (the app decides when: `ready`): one in-app pre-prompt in our words.
 *   Enable → system prompt → token + in-app switch on. Later → asked at most once more, after
 *   `reaskDays`. A system denial ends it: Settings then links to the OS settings instead.
 * - iOS provisional (quiet) authorization is deliberately not used.
 * - 2.1.0, `mode: 'card'`: the system's permission alone is not the user's choice (Android 12 and earlier
 *   allow notifications from the install on). A device registers only after the user turned notifications on
 *   in the app, or when an earlier version already registered it, and not before the privacy answer.
 * - "Delete my data" sets `dataDeleted`: no launch sync and no pre-prompt until the user turns
 *   push back on.
 */
import type { PushRegisterOptions, PushRegisterResult } from './push-registration';

export type PushOptInRules = { reaskDays: number; maxAsks: number; settleMs: number };
export const DEFAULT_PUSH_OPT_IN_RULES: PushOptInRules = { reaskDays: 7, maxAsks: 2, settleMs: 4_000 };
export const PUSH_OPT_IN_STORAGE_KEY = '@dappgo/push-opt-in/v1';
const DAY_MS = 24 * 60 * 60 * 1000;

export type PushOptInState = { asks: number; lastAskedAt: number | null; systemDenied: boolean; dataDeleted?: boolean;
  /** 'card' mode: the user turned notifications on (true) or off (false) in the app. Absent: not decided. */
  optedIn?: boolean;
  /** 'card' mode: looked once for an earlier version's registration. An account made later for another feature is no choice. */
  upgradeChecked?: boolean;
  /** Switched on before the privacy answer: the master switch is still to be set on the server. */
  turnOn?: boolean;
};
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

/** What 'card' mode needs to know before it may register this device. */
export type PushChoiceDeps = {
  /** An earlier registration exists on this device (a stored anonymous user). Must not create one. */
  registered: () => Promise<boolean>;
  /** The privacy form is answered, or not needed here: `collection.getSnapshot().answered`. */
  answered: () => boolean;
  /** Told when `answered` may have changed: `collection.subscribe`. */
  onAnswer: (listener: () => void) => () => void;
};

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
} & (
  /** Default: `start` offers the pre-prompt once per launch. */
  | { mode?: 'prompt'; choice?: undefined }
  /**
   * `start` only syncs the token of a user who chose notifications; the question is the inline card
   * (push-card.ts) or the user switching an alert on (`requestDirect`).
   */
  | { mode: 'card'; choice: PushChoiceDeps }
);
export type DirectPushResult = 'granted' | 'denied' | 'open-settings' | 'unavailable' | 'failed';

export function createPushOptIn(deps: PushOptInDeps) {
  const rules = deps.rules ?? DEFAULT_PUSH_OPT_IN_RULES;
  const key = deps.storageKey ?? PUSH_OPT_IN_STORAGE_KEY;
  const now = deps.now ?? Date.now;
  const choice = deps.mode === 'card' ? deps.choice : null;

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
          ...(typeof value.optedIn === 'boolean' ? { optedIn: value.optedIn } : {}),
          ...(value.upgradeChecked === true ? { upgradeChecked: true } : {}),
          ...(value.turnOn === true ? { turnOn: true } : {}),
        };
      }
    } catch { /* corrupt or unavailable storage: start fresh */ }
    return { asks: 0, lastAskedAt: null, systemDenied: false };
  }

  async function writeState(state: PushOptInState): Promise<void> {
    try { await deps.storage().setItem(key, JSON.stringify(state)); } catch { /* next launch asks again at worst */ }
  }

  /** The user's own choice: made in the app, or an earlier version's registration. Ask only once `answered`. */
  async function chosen(state: PushOptInState): Promise<boolean> {
    if (state.dataDeleted) return false;
    if (state.optedIn !== undefined || state.upgradeChecked) return state.optedIn === true;
    const had = await choice!.registered();
    const current = await readState();
    // A choice made while we looked wins.
    await writeState({ ...current, upgradeChecked: true, ...(had && current.optedIn === undefined ? { optedIn: true } : {}) });
    return had;
  }

  /** The user turned notifications on in the app: launch sync may register, also after "Delete my data". */
  async function noteChosen(extra: Partial<PushOptInState> = {}): Promise<void> {
    const { dataDeleted: _dropped, ...state } = await readState();
    await writeState({ ...state, optedIn: true, ...extra });
  }

  /** Launch path: sync the token when the OS already allows it and the user chose notifications. Never prompts, never throws. */
  async function syncAtLaunch(): Promise<PushRegisterResult | 'skipped'> {
    try {
      if (!deps.isNative()) return 'skipped';
      const permission = await deps.permission();
      const state = await readState();
      const mayRegister = !choice || (choice.answered() && (await chosen(state)));
      if (permission?.status !== 'granted') return 'skipped';
      deps.onPermission('granted');
      if (state.dataDeleted || !mayRegister) return 'skipped';
      const turnOn = state.turnOn === true;
      const result = await deps.register({ prompt: false, enable: turnOn, onEnabled: deps.onSwitch });
      if (turnOn && result === 'registered') await dropTurnOn();
      return result;
    } catch {
      return 'skipped';
    }
  }

  async function dropTurnOn(): Promise<void> {
    const { turnOn: _done, ...state } = await readState();
    await writeState(state);
  }

  /**
   * The user said yes in our words: the system asks, then token and in-app switch. A refusal is recorded.
   * `turnOn: false` keeps a master switch the user turned off earlier.
   */
  async function enable(turnOn = true): Promise<DirectPushResult> {
    if (choice) await noteChosen();
    const result = await deps.register({ prompt: true, enable: turnOn, onEnabled: deps.onSwitch });
    if (result === 'denied') {
      await writeState({ ...(await readState()), systemDenied: true });
      deps.onPermission('denied');
      return 'denied';
    }
    if (result === 'failed') return 'failed';
    if (result === 'waiting' && turnOn) await noteChosen({ turnOn: true });
    // 'unavailable' on a simulator still means the OS allowed notifications; 'waiting' registers after the answer.
    const after = await deps.permission();
    if (after?.status !== 'granted') return 'unavailable';
    deps.onPermission('granted');
    if (turnOn) deps.onSwitch(true);
    return 'granted';
  }

  /** The push switch in Settings, on ('card' mode). The OS permission must already be there. */
  async function turnOn(): Promise<PushRegisterResult> {
    await noteChosen();
    const result = await deps.register({ prompt: false, enable: true });
    if (result === 'waiting') await noteChosen({ turnOn: true });
    return result;
  }

  /**
   * The push switch in Settings, off: nothing registers until the user turns it on again. The app tells the server
   * when a registration exists.
   */
  async function noteTurnedOff(): Promise<void> {
    const { turnOn: _pending, ...state } = await readState();
    await writeState({ ...state, optedIn: false });
  }

  /** May the question be shown now? The same limits and the same stored state for pre-prompt and card. */
  async function canOffer(): Promise<boolean> {
    try {
      if (!deps.isNative()) return false;
      const permission = await deps.permission();
      if (permission == null) return false;
      const state = await readState();
      // Allowed by the system, but not by the user: the card asks, and no system prompt follows.
      if (choice && permission.status === 'granted') {
        if (state.optedIn === false || !choice.answered() || (await chosen(state))) return false;
        return shouldOfferPushOptIn(state, { status: 'undetermined' }, now(), rules);
      }
      return shouldOfferPushOptIn(state, permission, now(), rules);
    } catch { return false; }
  }

  /** The card was closed: this counts as one ask. */
  async function noteDismissed(): Promise<void> {
    const state = await readState();
    await writeState({ ...state, asks: state.asks + 1, lastAskedAt: now() });
  }

  /**
   * The user switched an alert on: the system asks directly, without our question first. 'open-settings' when
   * it was refused before; only the OS settings can change that. Call it from the tap, never at launch, and in
   * 'card' mode also when the OS already allows notifications: the tap is the user's choice.
   * `onAsk` is called when a system question, or the way to its settings, follows.
   * Push the user turned off or deleted stays off when the OS already allows notifications.
   */
  async function requestDirect(onAsk?: () => void): Promise<DirectPushResult> {
    try {
      if (!deps.isNative()) return 'unavailable';
      const permission = await deps.permission();
      if (!permission) return 'unavailable';
      if (permission.status !== 'granted') {
        onAsk?.();
        const state = await readState();
        if (permission.canAskAgain === false || state.systemDenied) {
          // Allowed later in the OS settings: the next launch registers.
          if (choice && !state.dataDeleted && state.optedIn !== false) await noteChosen();
          return 'open-settings';
        }
      }
      if (choice) {
        const state = await readState();
        if (permission.status === 'granted') {
          deps.onPermission('granted');
          if (state.dataDeleted || state.optedIn === false) return 'granted';
          if (!choice.answered()) { await noteChosen(); return 'granted'; }
          if (await chosen(state)) return 'granted';
          return await enable();
        }
        return await enable(choice.answered() && state.optedIn !== false && !(await chosen(state)));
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
    if (choice) {
      let answered = choice.answered();
      return choice.onAnswer(() => {
        const before = answered;
        answered = choice.answered();
        if (answered && !before) void syncAtLaunch();
      });
    }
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
    const { optedIn: _choice, turnOn: _pending, ...state } = await readState();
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

  return {
    syncAtLaunch, offer, start, canOffer, noteDismissed, enable: () => enable(), requestDirect, turnOn, noteTurnedOff,
    noteChosen: () => noteChosen(), markDataDeleted, clearDataDeleted, readState,
  };
}

export type PushOptIn = ReturnType<typeof createPushOptIn>;
