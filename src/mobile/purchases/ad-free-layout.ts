import { create } from 'zustand';

/**
 * Where app content must stop so it never covers an ad: the focused screen's own
 * bottom bar and, when a bottom banner (plus its link strip) is showing, the
 * banner's top edge. Both are measured from the bottom of the screen.
 */
interface BottomLayoutStore {
  /** Height of the focused screen's bottom bar as reported by its bottom banner slot; null when unknown. */
  barHeight: number | null;
  /** Top edge of the bottom banner plus its link strip; 0 when no banner is showing. */
  adTop: number;
  /**
   * Window-relative top edge (y, from the window top) of the banner's link strip, measured on screen; null when no
   * banner is showing. Preferred over `adTop` because screen containers can sit above a tab bar the root cannot see.
   */
  adTopWindowY: number | null;
  setBarHeight: (value: number | null) => void;
  setAdTop: (value: number) => void;
  setAdTopWindowY: (value: number | null) => void;
}
export const useBottomLayoutStore = create<BottomLayoutStore>((set) => ({
  barHeight: null,
  adTop: 0,
  adTopWindowY: null,
  setBarHeight: (barHeight) => set({ barHeight }),
  setAdTop: (adTop) => set({ adTop }),
  setAdTopWindowY: (adTopWindowY) => set({ adTopWindowY }),
}));

/**
 * Distance from the bottom of an overlay that spans the window up to the banner's top edge. A measured on-screen
 * position wins; without one the container-relative estimate is used.
 */
export function adClearance(input: { rootBottomY: number | null; adTopWindowY: number | null; adTop: number }): number {
  const { rootBottomY, adTopWindowY, adTop } = input;
  return adTopWindowY !== null && rootBottomY !== null ? Math.max(0, rootBottomY - adTopWindowY) : adTop;
}
