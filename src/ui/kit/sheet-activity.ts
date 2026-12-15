/** How many kit sheets are open, for what must wait until none is (a full-screen ad, a tour). */
let open = 0;

export const isSheetOpen = (): boolean => open > 0;

/** Returns the way to end it; a second call does nothing. */
export function noteSheetOpen(): () => void {
  open += 1;
  let ended = false;
  return () => { if (!ended) { ended = true; open -= 1; } };
}
