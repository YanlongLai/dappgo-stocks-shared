import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { GetStorage } from '../storage/key-value-storage';

/** Local-only dismissal state for the cross-promo card (0 = never dismissed). */
export interface CrossPromoState {
  dismissedAt: number;
  dismiss: (now?: number) => void;
}

/** One store per app; the app passes its platform storage. Persist key `dappgo-crosspromo`. */
export function createCrossPromoStore(getStorage: GetStorage) {
  return create<CrossPromoState>()(
  persist(
    (set) => ({
      dismissedAt: 0,
      dismiss: (now = Date.now()) => set({ dismissedAt: now }),
    }),
    {
      name: 'dappgo-crosspromo',
      storage: createJSONStorage(getStorage),
      version: 1,
      partialize: (s) => ({ dismissedAt: s.dismissedAt }),
      migrate: (persisted: unknown) => {
        const v = (persisted as { dismissedAt?: unknown } | null)?.dismissedAt;
        return { dismissedAt: typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0 } as unknown as CrossPromoState;
      },
    },
  ),
);
}
