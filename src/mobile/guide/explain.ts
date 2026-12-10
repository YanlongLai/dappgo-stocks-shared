/**
 * Indicator explanations (ⓘ): one glossary shared by the apps, three lines
 * per term, and one-line first-visit hints the user can dismiss for good.
 * Pure logic and storage; the UI is `ui/kit` ExplainProvider / InfoButton /
 * SectionHint.
 */
import type { KeyValueStorage } from '../storage/key-value-storage';

/** One term, already translated: 是什麼 / 怎麼看 / 注意. */
export interface GlossaryEntry {
  what: string;
  how: string;
  note: string;
  /** The sheet's title, e.g. 「月線」 (default: the section title the ⓘ sits on). */
  term?: string;
}

/** term id -> entry. Apps build it per locale from their translations. */
export type Glossary = Readonly<Record<string, GlossaryEntry>>;

/** Analytics shape for explanations (same style as GuideEvent). */
export type ExplainEvent =
  | { type: 'explain_opened'; term: string; source?: string }
  | { type: 'hint_dismissed'; hint: string };

/** An entry is usable only with all three lines. */
export function isCompleteEntry(entry: GlossaryEntry | null | undefined): entry is GlossaryEntry {
  return entry != null && [entry.what, entry.how, entry.note].every((s) => typeof s === 'string' && s.trim() !== '');
}

/** Read stored dismissed hint ids; malformed data reads as none. */
export function parseDismissedHints(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export interface HintStore {
  /** Dismissed ids from storage (read once). */
  load(): Promise<ReadonlySet<string>>;
  /** Record 「不再顯示」. Writes go out in order. */
  dismiss(id: string): Promise<void>;
  /** "Replay guides": every hint shows again. */
  reset(): Promise<void>;
}

/** Dismissed hints, persisted in the app's storage (key default `dappgo.hints.dismissed`). */
export function createHintStore(storage: KeyValueStorage, key = 'dappgo.hints.dismissed'): HintStore {
  let dismissed: Set<string> | null = null;
  let loading: Promise<ReadonlySet<string>> | null = null;
  let writes: Promise<unknown> = Promise.resolve();
  const load = () => {
    if (!loading) {
      loading = (async () => {
        let ids: string[] = [];
        try { ids = parseDismissedHints(await storage.getItem(key)); } catch { ids = []; }
        // A dismiss made before the read finished is kept.
        dismissed = new Set([...ids, ...(dismissed ?? [])]);
        return dismissed;
      })();
    }
    return loading;
  };
  const write = () => {
    const json = JSON.stringify([...(dismissed ?? [])]);
    writes = writes.then(() => storage.setItem(key, json)).catch(() => undefined);
    return writes.then(() => undefined);
  };
  return {
    load,
    async dismiss(id) {
      await load();
      if (dismissed!.has(id)) return;
      dismissed!.add(id);
      await write();
    },
    async reset() {
      await load();
      dismissed = new Set();
      await write();
    },
  };
}
