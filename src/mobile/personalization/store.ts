import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  clearPersonalization, deleteSavedFilter, emptyPersonalization, markFavoriteHinted, migratePersonalization,
  recordFilterUse, recordSearch, recordView, saveFilter, setListState, setPersonalizationEnabled,
  type PersonalizationState,
} from './model';
import type { ListFilter } from '../list-filter/model';
import type { GetStorage } from '../storage/key-value-storage';

/**
 * Habits kept on this phone only (1.12.0 plan §3.5): searches, filters,
 * 我的篩選, viewed stocks, list state. Never uploaded, never used for ads;
 * this app's key only (the three apps do not share it). The Settings switch
 * and 「清除使用紀錄」/「刪除我的資料」 clear it.
 */
type State = PersonalizationState<ListFilter>;
export interface PersonalizationActions {
  search: (term: string) => void;
  useFilter: (key: string) => void;
  save: (name: string, filter: ListFilter) => void;
  removeSaved: (id: string) => void;
  view: (symbol: string) => void;
  rememberList: (listId: string, filter: ListFilter, offset: number) => void;
  markHinted: (symbol: string) => void;
  setEnabled: (enabled: boolean) => void;
  clear: () => void;
}

export const PERSONALIZATION_KEY = 'dappgo.personalization.v1';
/** 為你帶出 baseline (zone/signal per report day); cleared with everything else. */
export const PERSONALIZATION_MARKS_KEY = 'dappgo.personalization.marks.v1';

export type PersonalizationStoreState = State & PersonalizationActions;

/** One store per app; the app passes its platform storage. Persist key PERSONALIZATION_KEY. */
export function createPersonalizationStore(getStorage: GetStorage) {
  return create<PersonalizationStoreState>()(
  persist(
    (set, get) => {
      const apply = (fn: (s: State) => State) => set(fn(get()));
      return {
        ...emptyPersonalization<ListFilter>(),
        search: (term) => apply((s) => recordSearch(s, term)),
        useFilter: (key) => apply((s) => recordFilterUse(s, key)),
        save: (name, filter) => apply((s) => saveFilter(s, name, filter)),
        removeSaved: (id) => apply((s) => deleteSavedFilter(s, id)),
        view: (symbol) => apply((s) => recordView(s, symbol.toUpperCase())),
        rememberList: (listId, filter, offset) => apply((s) => setListState(s, listId, filter, offset)),
        markHinted: (symbol) => apply((s) => markFavoriteHinted(s, symbol.toUpperCase())),
        setEnabled: (enabled) => { apply((s) => setPersonalizationEnabled(s, enabled)); if (!enabled) void Promise.resolve(getStorage().removeItem(PERSONALIZATION_MARKS_KEY)).catch(() => undefined); },
        clear: () => { apply((s) => clearPersonalization(s)); void Promise.resolve(getStorage().removeItem(PERSONALIZATION_MARKS_KEY)).catch(() => undefined); },
      };
    },
    {
      name: PERSONALIZATION_KEY,
      version: 1,
      storage: createJSONStorage(getStorage),
      partialize: (s) => ({ version: s.version, enabled: s.enabled, searches: s.searches, filters: s.filters, saved: s.saved, views: s.views, lists: s.lists, hinted: s.hinted }),
      merge: (persisted, current) => ({ ...current, ...migratePersonalization<ListFilter>(persisted) }),
    },
  ),
);
}
