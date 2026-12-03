import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  EMPTY_HISTORY,
  migrateHistory,
  recordView as recordViewPure,
  recordVisit as recordVisitPure,
  type FavoritesHistory,
  type VisitSnapshotEntry,
} from './history';
import type { GetStorage } from '../storage/key-value-storage';

/**
 * 我的最愛 history kept on this device only: the last-visit snapshot and the
 * recently viewed stocks. Never sent anywhere; 「刪除我的資料」 clears it.
 */
export interface FavoritesHistoryState extends FavoritesHistory {
  recordView: (symbol: string) => void;
  recordVisit: (snapshot: Record<string, VisitSnapshotEntry>) => void;
  clear: () => void;
}

export const FAVORITES_HISTORY_KEY = 'dappgo.favorites.v3'; // gitleaks:allow (AsyncStorage key name, not a secret)

/** One store per app; the app passes its platform storage. Persist key FAVORITES_HISTORY_KEY. */
export function createFavoritesHistoryStore(getStorage: GetStorage) {
  return create<FavoritesHistoryState>()(
  persist(
    (set, get) => ({
      ...EMPTY_HISTORY,
      recordView: (symbol) => {
        if (!symbol) return;
        const next = recordViewPure(get(), symbol.toUpperCase(), new Date());
        set({ recent: next.recent });
      },
      recordVisit: (snapshot) => {
        const next = recordVisitPure(get(), snapshot, new Date());
        set({ lastVisit: next.lastVisit });
      },
      clear: () => set({ ...EMPTY_HISTORY }),
    }),
    {
      name: FAVORITES_HISTORY_KEY,
      storage: createJSONStorage(getStorage),
      version: 3,
      partialize: (state) => ({ version: 3 as const, lastVisit: state.lastVisit, recent: state.recent }),
      migrate: (persisted) => migrateHistory(persisted) as unknown as FavoritesHistoryState,
    },
  ),
);
}
