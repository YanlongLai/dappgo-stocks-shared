/**
 * The inline notification card: shown on the page after the first watchlist stock, never as a pop-up. It shares
 * the stored state and limits of `createPushOptIn` (an earlier pre-prompt counts as an ask), and the prompt
 * coordinator keeps it out of an open that already showed a form, a system question or a tour. Closing it allows
 * one more time after `reaskDays`; a system refusal ends it.
 */
import type { PromptCoordinator } from '../consent/prompt-coordinator';
import type { DirectPushResult, PushOptIn } from './push-opt-in';

export type PushCardDeps = {
  optIn: Pick<PushOptIn, 'canOffer' | 'noteDismissed' | 'enable' | 'requestDirect'>;
  prompts: Pick<PromptCoordinator, 'request' | 'release' | 'noteUserPrompt' | 'onNewOpen'>;
  /** At least one stock the user added, onboarding done, the page with the card on screen. */
  eligible: () => boolean;
  /** Stores whose changes can change `eligible`; each returns its unsubscribe. */
  watch: Array<(listener: () => void) => () => void>;
};

export function createPushCard(deps: PushCardDeps) {
  let visible = false;
  let closed = false; // answered in this open
  let checking = false;
  const listeners = new Set<() => void>();
  function show(next: boolean): void {
    if (visible === next) return;
    visible = next;
    for (const listener of [...listeners]) listener();
  }
  async function check(): Promise<void> {
    if (visible) { if (!deps.eligible()) show(false); return; }
    if (closed || checking || !deps.eligible()) return;
    checking = true;
    try {
      if (!(await deps.optIn.canOffer()) || !(await deps.prompts.request('card'))) return;
      if (!closed && deps.eligible() && (await deps.optIn.canOffer())) show(true);
      else deps.prompts.release('card');
    } finally { checking = false; }
  }
  return {
    /** Call once from the root layout. Returns cleanup. */
    start(): () => void {
      const run = () => { void check(); };
      const stops = [...deps.watch.map((subscribe) => subscribe(run)), deps.prompts.onNewOpen(() => { closed = false; run(); })];
      run();
      return () => { stops.forEach((stop) => stop()); };
    },
    getSnapshot: (): boolean => visible,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async dismiss(): Promise<void> {
      if (!visible) return;
      closed = true;
      show(false);
      await deps.optIn.noteDismissed();
    },
    /** 「通知我」 on the card: the system asks. */
    async enable(): Promise<DirectPushResult> {
      closed = true;
      show(false);
      try { return await deps.optIn.enable(); } catch { return 'failed'; }
    },
    /** The user switched an alert on: call it also when the system already allows notifications. 'open-settings': show the way to the OS settings. */
    async enableForAlert(): Promise<DirectPushResult> {
      closed = true;
      show(false);
      return deps.optIn.requestDirect(() => deps.prompts.noteUserPrompt('card'));
    },
  };
}
export type PushCard = ReturnType<typeof createPushCard>;
