import { memoryStorage } from '../storage/memory-storage';
import { createFavoritesHistoryStore, FAVORITES_HISTORY_KEY } from './history-store';

it('records views in upper case, persists under the v3 key, and clears', () => {
  const storage = memoryStorage();
  const store = createFavoritesHistoryStore(() => storage);
  store.getState().recordView('aapl');
  store.getState().recordView('');
  expect(store.getState().recent.map((r) => r.symbol)).toEqual(['AAPL']);
  const saved = JSON.parse(storage.data.get(FAVORITES_HISTORY_KEY)!);
  expect(FAVORITES_HISTORY_KEY).toBe('dappgo.favorites.v3');
  expect(saved.version).toBe(3);
  expect(saved.state.recent.map((r: { symbol: string }) => r.symbol)).toEqual(['AAPL']);
  store.getState().clear();
  expect(store.getState().recent).toEqual([]);
});
