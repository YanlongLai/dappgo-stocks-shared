/**
 * "Something new was published" notification, shared by every app: a new daily report (stock apps),
 * a new digest or edition (News), a new season (games). The app says how to read the item's sortable
 * key (a YYYY-MM-DD date, a version, an id that only grows) from its latest data.
 *
 * - The first key ever seen is a silent baseline: no alert right after install.
 * - Foreground refreshes pass `silent`, so something already on screen is not announced.
 * - The key is claimed before notifying, so overlapping runs or a crash cannot announce it twice.
 */
type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };

export type NewItemNotifierDeps<Snapshot> = {
  storage: () => Storage;
  /** One key per app and item kind, e.g. dappgo-us-report-last-seen. */
  storageKey: string;
  /** The item's sortable key in this data, or null when the data has none. */
  itemKey: (snapshot: Snapshot) => string | null;
  /** False when the user switched this notification off or the OS permission is not granted. */
  canNotify: () => boolean | Promise<boolean>;
  notify: (key: string) => Promise<unknown> | unknown;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** YYYY-MM-DD report date of a dashboard payload (`last_updated` or `report_date`), or null. */
export function dashboardReportDate(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const raw = (data as Record<string, unknown>).last_updated ?? (data as Record<string, unknown>).report_date;
  const date = typeof raw === 'string' ? raw.slice(0, 10) : '';
  return DATE.test(date) ? date : null;
}

export function createNewItemNotifier<Snapshot>(deps: NewItemNotifierDeps<Snapshot>) {
  let queue: Promise<unknown> = Promise.resolve();

  async function check(snapshot: Snapshot, silent: boolean): Promise<boolean> {
    const key = deps.itemKey(snapshot);
    if (!key) return false;
    const seen = await deps.storage().getItem(deps.storageKey);
    if (seen && seen >= key) return false;
    // Claim the key before notifying so a crash cannot announce it twice.
    await deps.storage().setItem(deps.storageKey, key);
    if (!seen || silent) return false;
    if (!(await deps.canNotify())) return false;
    await deps.notify(key);
    return true;
  }

  /** Returns true when a notification was sent. Serialized so overlapping runs cannot double-notify. */
  function notifyIfNew(snapshot: Snapshot, options: { silent?: boolean } = {}): Promise<boolean> {
    const run = queue.then(() => check(snapshot, options.silent === true));
    queue = run.catch(() => undefined);
    return run;
  }

  return { notifyIfNew };
}
