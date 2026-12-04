import { refreshForYou, type MarksStorage } from './for-you-refresh';
import { emptyPersonalization, type StockMark } from './model';

function memoryStorage(initial: Record<string, string> = {}): MarksStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: async (k) => data[k] ?? null,
    setItem: async (k, v) => { data[k] = v; },
  };
}

const KEY = 'marks';

describe('refreshForYou', () => {
  const state = emptyPersonalization();
  const favorites = new Set(['AAPL']);

  it('returns nothing on the first report day and stores it as the baseline', async () => {
    const storage = memoryStorage();
    const items = await refreshForYou({ storage, key: KEY, date: '2026-12-03', state, favorites, markOf: () => ({ zone: 'within', signal: 'HOLD' }) });
    expect(items).toEqual([]);
    expect(JSON.parse(storage.data[KEY]).cur.date).toBe('2026-12-03');
  });

  it('lists a favorite whose signal changed since the previous report day', async () => {
    const storage = memoryStorage();
    await refreshForYou({ storage, key: KEY, date: '2026-12-03', state, favorites, markOf: () => ({ zone: 'within', signal: 'HOLD' }) });
    const items = await refreshForYou({ storage, key: KEY, date: '2026-12-04', state, favorites, markOf: () => ({ zone: 'within', signal: 'BUY' }) });
    expect(items).toEqual([expect.objectContaining({ symbol: 'AAPL', reason: 'favorite', change: 'signal', from: 'HOLD', to: 'BUY' })]);
  });

  it('skips symbols the report does not cover', async () => {
    const storage = memoryStorage();
    const markOf = jest.fn((): StockMark | null => null);
    await refreshForYou({ storage, key: KEY, date: '2026-12-04', state, favorites, markOf });
    expect(markOf).toHaveBeenCalledWith('AAPL');
    expect(JSON.parse(storage.data[KEY]).cur.marks).toEqual({});
  });

  it('starts a new history when the stored value is broken or storage fails', async () => {
    const broken = memoryStorage({ [KEY]: '{not json' });
    await expect(refreshForYou({ storage: broken, key: KEY, date: '2026-12-04', state, favorites, markOf: () => null })).resolves.toEqual([]);
    const failing: MarksStorage = { getItem: () => Promise.reject(new Error('x')), setItem: () => Promise.reject(new Error('y')) };
    await expect(refreshForYou({ storage: failing, key: KEY, date: '2026-12-04', state, favorites, markOf: () => null })).resolves.toEqual([]);
  });
});
