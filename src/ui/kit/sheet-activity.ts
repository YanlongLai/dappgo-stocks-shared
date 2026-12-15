/** How many kit sheets are open, for what must wait until none is (a full-screen ad, an expanding banner, a tour). */
let open = 0;
const listeners = new Set<() => void>();
const tell = () => { for (const listener of [...listeners]) listener(); };

export const isSheetOpen = (): boolean => open > 0;

/** Told when a sheet opens or closes. */
export function subscribeSheetOpen(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Returns the way to end it; a second call does nothing. */
export function noteSheetOpen(): () => void {
  open += 1;
  tell();
  let ended = false;
  return () => { if (!ended) { ended = true; open -= 1; tell(); } };
}
