/**
 * One prompt per app open. The UMP form, the iOS tracking question (ATT), a guided tour and the notification
 * card never follow each other in the same open; when several are due the order is ump > att > tour > card.
 *
 * - An "open" is a cold start, or a return after `reopenAfterMs` in the background (default 30 min).
 * - A lower kind waits until the higher ones are settled (asked, or known not to be due), at most `settleMs`
 *   per open, so a missing answer (offline, an ad-free user) cannot hold a tour back for ever.
 * - ATT is possible from the second open on. ATT and the card also stay off any calendar day on which
 *   another question was asked. UMP is exempt: ads and collection wait for it.
 * - The same kind may come again in one open (a second screen's tour, the UMP re-present after a background trip).
 *
 * This comes on top of the guards against stacked prompts (native-presentation, admob-consent's "form only on a
 * cold start or after a real background trip", App Review 2.1(a)); it replaces none of them.
 */
import { AppState, Platform } from 'react-native';

export type PromptKind = 'ump' | 'att' | 'tour' | 'card';
export type PromptVerdict = 'yes' | 'wait' | 'no';
type QuestionKind = Exclude<PromptKind, 'tour'>;
const ORDER: readonly PromptKind[] = ['ump', 'att', 'tour', 'card'];
export const PROMPT_COORDINATOR_KEY = '@dappgo/prompt-coordinator/v1';

export type PromptCoordinatorDeps = {
  storage: { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<unknown> };
  now?: () => number;
  reopenAfterMs?: number;
  settleMs?: number;
};

export interface PromptCoordinator {
  /** Call once at start-up: counts this open and watches for later ones. */
  start(): Promise<void>;
  canShow(kind: PromptKind): PromptVerdict;
  /** Waits until the verdict is final and, on true, takes this open's slot: show it right away. */
  request(kind: PromptKind): Promise<boolean>;
  /** Not due in this open: lower kinds need not wait for it. */
  settle(kind: PromptKind): void;
  /** The slot was taken but nothing appeared. */
  release(kind: PromptKind): void;
  /** The user opened this one (Settings → privacy form, an alert switch). Always allowed; it uses the slot. */
  noteUserPrompt(kind: PromptKind): void;
  openCount(): number;
  subscribe(listener: () => void): () => void;
  /** A new open in the same process. */
  onNewOpen(listener: () => void): () => void;
}

function localDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function createPromptCoordinator(deps: PromptCoordinatorDeps): PromptCoordinator {
  const now = deps.now ?? Date.now;
  const reopenAfterMs = deps.reopenAfterMs ?? 30 * 60_000;
  const settleMs = deps.settleMs ?? 20_000;
  let opens = 0;
  let days: Partial<Record<QuestionKind, string>> = {};
  let ready = false;
  let shown: PromptKind | null = null;
  let dayBefore: string | undefined;
  let settled = new Set<PromptKind>();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let starting: Promise<void> | null = null;
  let writes: Promise<unknown> = Promise.resolve();
  const listeners = new Set<() => void>();
  const openListeners = new Set<() => void>();

  const emit = (set: Set<() => void>) => {
    for (const listener of [...set]) { try { listener(); } catch { /* Keep the others current. */ } }
  };
  function save(): void {
    const value = JSON.stringify({ opens, days });
    writes = writes.then(() => deps.storage.setItem(PROMPT_COORDINATOR_KEY, value)).catch(() => undefined);
  }
  function askedToday(except: PromptKind): boolean {
    const today = localDay(now());
    return (Object.keys(days) as QuestionKind[]).some((kind) => kind !== except && days[kind] === today);
  }
  function possible(kind: PromptKind): boolean {
    if (shown !== null && shown !== kind) return false;
    if (kind === 'att' && (Platform.OS !== 'ios' || opens < 2)) return false;
    return !((kind === 'att' || kind === 'card') && askedToday(kind));
  }
  function canShow(kind: PromptKind): PromptVerdict {
    if (!ready) return 'wait';
    if (!possible(kind)) return 'no';
    if (shown === kind || timedOut) return 'yes';
    const higher = ORDER.slice(0, ORDER.indexOf(kind));
    return higher.some((other) => !settled.has(other) && possible(other)) ? 'wait' : 'yes';
  }
  function take(kind: PromptKind): void {
    const day = kind === 'tour' ? undefined : days[kind];
    if (shown === null) { shown = kind; dayBefore = day; }
    if (kind !== 'tour') { days[kind] = localDay(now()); save(); }
    emit(listeners);
  }
  function beginOpen(): void {
    opens += 1;
    shown = null;
    settled = new Set();
    timedOut = false;
    save();
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; timedOut = true; emit(listeners); }, settleMs);
  }

  function start(): Promise<void> {
    if (!starting) {
      let backgroundAt: number | null = null;
      AppState.addEventListener('change', (state) => {
        if (state === 'background') { backgroundAt = now(); return; }
        if (state !== 'active' || backgroundAt === null) return;
        const away = now() - backgroundAt;
        backgroundAt = null;
        if (!ready || away < reopenAfterMs) return;
        beginOpen();
        emit(openListeners);
        emit(listeners);
      });
      starting = (async () => {
        try {
          const stored = JSON.parse((await deps.storage.getItem(PROMPT_COORDINATOR_KEY)) ?? 'null') as { opens?: unknown; days?: unknown } | null;
          if (typeof stored?.opens === 'number' && stored.opens >= 0) opens = stored.opens;
          if (stored?.days && typeof stored.days === 'object') days = { ...(stored.days as typeof days) };
        } catch { /* Unreadable: treat this as the first open, so ATT waits. */ }
        beginOpen();
        ready = true;
        emit(listeners);
      })();
    }
    return starting;
  }

  function request(kind: PromptKind): Promise<boolean> {
    return new Promise((resolve) => {
      let stop = () => {};
      const check = () => {
        const verdict = canShow(kind);
        if (verdict === 'wait') return;
        stop();
        if (verdict === 'yes') take(kind);
        resolve(verdict === 'yes');
      };
      stop = subscribe(check);
      check();
    });
  }
  function settle(kind: PromptKind): void {
    if (settled.has(kind)) return;
    settled.add(kind);
    emit(listeners);
  }
  function release(kind: PromptKind): void {
    if (shown !== kind) return;
    shown = null;
    if (kind !== 'tour') {
      if (dayBefore === undefined) delete days[kind]; else days[kind] = dayBefore;
      save();
    }
    settled.add(kind);
    emit(listeners);
  }
  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
  return {
    start, canShow, request, settle, release, noteUserPrompt: take, openCount: () => opens, subscribe,
    onNewOpen: (listener) => { openListeners.add(listener); return () => { openListeners.delete(listener); }; },
  };
}
