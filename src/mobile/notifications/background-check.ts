/**
 * Periodic background check, shared by every app: the OS wakes the app (about every 15 minutes at
 * best, when it decides to) and the app runs its checks: new item published, threshold alerts.
 *
 * expo-task-manager and expo-background-task are handed in by the app, so this file has no native
 * imports. `define()` must run at module scope in the app: a headless launch mounts no React views.
 */
type TaskManagerLike = {
  isTaskDefined(name: string): boolean;
  defineTask(name: string, task: (body: { error?: unknown }) => Promise<unknown>): void;
  isAvailableAsync(): Promise<boolean>;
  isTaskRegisteredAsync(name: string): Promise<boolean>;
};
type BackgroundTaskLike = {
  BackgroundTaskResult: { Success: unknown; Failed: unknown };
  BackgroundTaskStatus: { Available: unknown };
  getStatusAsync(): Promise<unknown>;
  registerTaskAsync(name: string, options: { minimumInterval: number }): Promise<void>;
};

export const BACKGROUND_CHECK_MINIMUM_INTERVAL_MINUTES = 15;

type TimerScope = { setTimeout: (...args: any[]) => unknown };
let patchDepth = 0;
let originalSetTimeout: TimerScope['setTimeout'] | null = null;

/** A retry back-off is short; a request timeout is long. Waits up to this long are skipped in the background. */
export const BACKGROUND_SKIPPED_WAIT_MS = 5000;

/**
 * Run `work` with short timers turned into microtasks.
 *
 * Why: on Android, while the app is in the background but still alive, React Native pauses JS
 * timers (found on device, 2026-12-06). Two things then waited forever:
 *   - the built-in fetch, which hands back its response inside `setTimeout(…, 0)`;
 *   - a retry back-off (`await sleep(1000)`) after a failed attempt.
 * So timers of up to `skipWaitsUpToMs` run right away: a zero delay keeps its meaning, and a retry
 * simply happens without the pause. Longer timers (request timeouts) are left alone: they must not
 * fire early, and they run again when the app is opened. The original timer is restored when the
 * last run ends.
 */
export async function withBackgroundTimers<T>(
  work: () => Promise<T>, scope: TimerScope = globalThis as unknown as TimerScope, skipWaitsUpToMs: number = BACKGROUND_SKIPPED_WAIT_MS,
): Promise<T> {
  if (patchDepth++ === 0) {
    const original = scope.setTimeout;
    originalSetTimeout = original;
    scope.setTimeout = (handler: unknown, delay?: number, ...args: unknown[]) => {
      if (typeof handler === 'function' && !(Number(delay) > skipWaitsUpToMs)) {
        void Promise.resolve().then(() => (handler as (...a: unknown[]) => void)(...args));
        return 0;
      }
      return original.call(scope, handler, delay, ...args);
    };
  }
  try {
    return await work();
  } finally {
    if (--patchDepth === 0 && originalSetTimeout) { scope.setTimeout = originalSetTimeout; originalSetTimeout = null; }
  }
}

export type BackgroundCheckDeps<Result> = {
  taskName: string;
  platform: () => string;
  taskManager: TaskManagerLike;
  backgroundTask: BackgroundTaskLike;
  /** The app's checks. Never prompts for permission. */
  run: () => Promise<Result>;
  minimumIntervalMinutes?: number;
};

export function createBackgroundCheck<Result>(deps: BackgroundCheckDeps<Result>) {
  let registration: Promise<void> | undefined;
  let registered = false;
  const native = () => deps.platform() !== 'web';

  /** Define the OS task. Call once at module scope. */
  function define(): void {
    if (!native() || deps.taskManager.isTaskDefined(deps.taskName)) return;
    deps.taskManager.defineTask(deps.taskName, async ({ error }) => {
      if (error) return deps.backgroundTask.BackgroundTaskResult.Failed;
      try {
        // Android pauses JS timers in the background; see withBackgroundTimers.
        await (deps.platform() === 'android' ? withBackgroundTimers(deps.run) : deps.run());
        return deps.backgroundTask.BackgroundTaskResult.Success;
      } catch {
        return deps.backgroundTask.BackgroundTaskResult.Failed;
      }
    });
  }

  /** Register with the OS. Guards persisted registrations and simultaneous or repeated startup effects. */
  function register(): Promise<void> {
    if (!native() || registered) return Promise.resolve();
    if (registration) return registration;
    registration = (async () => {
      try {
        if (!(await deps.taskManager.isAvailableAsync())) return;
        if (await deps.backgroundTask.getStatusAsync() !== deps.backgroundTask.BackgroundTaskStatus.Available) return;
        if (!(await deps.taskManager.isTaskRegisteredAsync(deps.taskName))) {
          await deps.backgroundTask.registerTaskAsync(deps.taskName, {
            minimumInterval: deps.minimumIntervalMinutes ?? BACKGROUND_CHECK_MINIMUM_INTERVAL_MINUTES,
          });
        }
        registered = true;
      } finally {
        // Native registration survives restarts; unavailable or failed attempts can retry.
        registration = undefined;
      }
    })();
    return registration;
  }

  return { define, register, run: deps.run };
}
