/**
 * Connects `createPushOptIn` to the kit's PermissionSheet: pass
 * `ask: prompt.ask` to the opt-in and `prompt` to `PermissionSheetHost`. When
 * and how often to ask stays with the opt-in rules. Pure.
 */
import type { PushOptInDeps } from './push-opt-in';

export type PushPromptChoice = Parameters<PushOptInDeps['ask']>[0];

export interface PushPrompt {
  ask: PushOptInDeps['ask'];
  /** The open question; null when none is. */
  getSnapshot: () => PushPromptChoice | null;
  subscribe: (listener: () => void) => () => void;
  close: () => void;
}

export function createPushPrompt(): PushPrompt {
  let open: PushPromptChoice | null = null;
  const listeners = new Set<() => void>();
  const set = (next: PushPromptChoice | null) => {
    open = next;
    for (const l of [...listeners]) l();
  };
  return {
    ask: (choice) => set(choice),
    getSnapshot: () => open,
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    close: () => { if (open) set(null); },
  };
}
