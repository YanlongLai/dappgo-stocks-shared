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
        await deps.run();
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
