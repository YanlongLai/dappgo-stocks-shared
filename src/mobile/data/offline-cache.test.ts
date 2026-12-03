import { createOfflineCache } from './offline-cache';

const mockSet = jest.fn();
const mockGet = jest.fn();
const { saveCache, loadCache } = createOfflineCache(() => ({ setItem: mockSet, getItem: mockGet, removeItem: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('saveCache / loadCache roundtrip', () => {
  it('saves and restores data with fetchedAt timestamp', async () => {
    const payload = { foo: 'bar', count: 42 };
    mockSet.mockResolvedValueOnce(undefined);
    mockGet.mockResolvedValueOnce(
      JSON.stringify({ data: payload, fetchedAt: 1_700_000_000_000 }),
    );

    await saveCache('test-key', payload);
    const result = await loadCache<typeof payload>('test-key');

    expect(result).not.toBeNull();
    expect(result!.data).toEqual(payload);
    expect(result!.fetchedAt).toBe(1_700_000_000_000);
  });
});

describe('loadCache — missing key', () => {
  it('returns null when AsyncStorage has no entry', async () => {
    mockGet.mockResolvedValueOnce(null);
    const result = await loadCache('no-such-key');
    expect(result).toBeNull();
  });
});

describe('loadCache — parse error', () => {
  it('returns null when stored value is not valid JSON', async () => {
    mockGet.mockResolvedValueOnce('NOT_JSON{{{}');
    const result = await loadCache('bad-json-key');
    expect(result).toBeNull();
  });

  it('returns null when entry is missing required fields', async () => {
    mockGet.mockResolvedValueOnce(JSON.stringify({ data: 'x' })); // no fetchedAt
    const result = await loadCache('bad-schema-key');
    expect(result).toBeNull();
  });
});

describe('saveCache — storage error', () => {
  it('swallows AsyncStorage errors without throwing', async () => {
    mockSet.mockRejectedValueOnce(new Error('quota exceeded'));
    await expect(saveCache('err-key', { x: 1 })).resolves.toBeUndefined();
  });
});

describe('loadCache — large payload', () => {
  it('round-trips a 1000-entry array without truncation', async () => {
    const large = Array.from({ length: 1000 }, (_, i) => ({ id: i, value: `item-${i}` }));
    const serialised = JSON.stringify({ data: large, fetchedAt: 1_700_000_000_000 });
    mockGet.mockResolvedValueOnce(serialised);

    const result = await loadCache<typeof large>('large-key');
    expect(result).not.toBeNull();
    expect(result!.data).toHaveLength(1000);
    expect(result!.data[999]).toEqual({ id: 999, value: 'item-999' });
  });
});
