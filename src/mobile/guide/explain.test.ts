import { memoryStorage } from '../storage/memory-storage';
import { createHintStore, isCompleteEntry, parseDismissedHints } from './explain';

describe('glossary entries', () => {
  it('needs all three lines', () => {
    expect(isCompleteEntry({ what: 'a', how: 'b', note: 'c' })).toBe(true);
    expect(isCompleteEntry({ what: 'a', how: ' ', note: 'c' })).toBe(false);
    expect(isCompleteEntry(undefined)).toBe(false);
  });
});

describe('hint store', () => {
  it('persists dismissed ids and reads them back', async () => {
    const storage = memoryStorage();
    const a = createHintStore(storage);
    await a.dismiss('dashboard.market');
    await a.dismiss('dashboard.market');
    expect(JSON.parse(storage.data.get('dappgo.hints.dismissed')!)).toEqual(['dashboard.market']);
    const b = createHintStore(storage);
    expect([...(await b.load())]).toEqual(['dashboard.market']);
  });

  it('a dismiss before the first read keeps the stored ids too', async () => {
    const storage = memoryStorage({ k: '["a"]' });
    const s = createHintStore(storage, 'k');
    await s.dismiss('b');
    expect(JSON.parse(storage.data.get('k')!)).toEqual(['a', 'b']);
  });

  it('reset shows every hint again; malformed storage reads as none', async () => {
    const storage = memoryStorage({ k: '["a"]' });
    const s = createHintStore(storage, 'k');
    await s.reset();
    expect(storage.data.get('k')).toBe('[]');
    expect(parseDismissedHints('{')).toEqual([]);
    expect(parseDismissedHints('[1,"x"]')).toEqual(['x']);
  });
});
