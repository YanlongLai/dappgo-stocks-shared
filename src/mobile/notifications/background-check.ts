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

/**
 * Run `work` with zero-delay timers turned into microtasks.
 *
 * Why: on Android, while the app is in the background but still alive, React Native pauses JS
 * timers. The built-in fetch hands back its response inside `setTimeout(…, 0)`, so a background
 * check fetched its data and then waited forever (found on device, 2026-12-06). Zero-delay timers
 * only mean "right after this", so running them as microtasks keeps their meaning. Real delays
 * (timeouts, back-off) are left alone. The original timer is restored when the last run ends.
 */
export async function withZeroDelayTimers<T>(work: () => Promise<T>, scope: TimerScope = globalThis as unknown as TimerScope): Promise<T> {
  if (patchDepth++ === 0) {
    const original = scope.setTimeout;
    originalSetTimeout = original;
    scope.setTimeout = (handler: unknown, delay?: number, ...args: unknown[]) => {
      if (typeof handler === 'function' && !(Number(delay) > 0)) {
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
        // Android pauses JS timers in the background; see withZeroDelayTimers.
        await (deps.platform() === 'android' ? withZeroDelayTimers(deps.run) : deps.run());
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
