import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { GetStorage } from '../storage/key-value-storage';
import { localDayKey, type ReviewCounters } from './review-eligibility';

/** Local-only counters for the rating prompt. Never sent to any server. */
/** 0 / '' mean "never" so persisted fields stay plain numbers/strings. */
export interface ReviewPromptState extends Omit<ReviewCounters, 'lastRequestAt'> {
  lastRequestAt: number;
  lastActiveDay: string;
  recordAppOpen: (now: number) => void;
  recordContentView: () => void;
  recordRequest: (now: number) => void;
  reset: () => void;
}

const INITIAL = {
  daysActive: 0,
  contentViews: 0,
  requestCount: 0,
  lastRequestAt: 0,
  lastActiveDay: '',
};

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** One store per app; the app passes its platform storage. Persist key `dappgo-review-prompt`. */
export function createReviewPromptStore(getStorage: GetStorage) {
  return create<ReviewPromptState>()(
  persist(
    (set) => ({
      ...INITIAL,
      recordAppOpen: (now) =>
        set((s) => {
          const day = localDayKey(now);
          return day === s.lastActiveDay ? s : { lastActiveDay: day, daysActive: s.daysActive + 1 };
        }),
      recordContentView: () => set((s) => ({ contentViews: s.contentViews + 1 })),
      recordRequest: (now) => set((s) => ({ requestCount: s.requestCount + 1, lastRequestAt: now })),
      reset: () => set({ ...INITIAL }),
    }),
    {
      name: 'dappgo-review-prompt',
      storage: createJSONStorage(getStorage),
      version: 1,
      partialize: (s) => ({
        daysActive: s.daysActive,
        contentViews: s.contentViews,
        requestCount: s.requestCount,
        lastRequestAt: s.lastRequestAt,
        lastActiveDay: s.lastActiveDay,
      }),
      migrate: (persisted: unknown) => {
        const s = (persisted && typeof persisted === 'object' ? persisted : {}) as Record<string, unknown>;
        return {
          daysActive: count(s.daysActive),
          contentViews: count(s.contentViews),
          requestCount: count(s.requestCount),
          lastRequestAt: count(s.lastRequestAt),
          lastActiveDay: typeof s.lastActiveDay === 'string' ? s.lastActiveDay : '',
        } as unknown as ReviewPromptState;
      },
    },
  ),
);
}
