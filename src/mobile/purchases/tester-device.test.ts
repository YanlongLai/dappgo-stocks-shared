import { createTesterDevice, TESTER_DEVICE_KEY } from './tester-device';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    storage: {
      getItem: async (k: string) => data[k] ?? null,
      setItem: async (k: string, v: string) => { data[k] = v; },
      removeItem: async (k: string) => { delete data[k]; },
    },
  };
}

test('a saved tester phone is internal from launch, before anything is configured', async () => {
  const { storage } = memoryStorage({ [TESTER_DEVICE_KEY]: '1' });
  const apply = jest.fn();
  const tester = createTesterDevice({ storage: () => storage, apply });
  await Promise.all([tester.hydrate(), tester.hydrate()]);
  expect(tester.isTester()).toBe(true);
  expect(apply).toHaveBeenCalledTimes(1);
  expect(apply).toHaveBeenCalledWith(true);
});

test('a normal phone applies nothing at launch', async () => {
  const { storage } = memoryStorage();
  const apply = jest.fn();
  const tester = createTesterDevice({ storage: () => storage, apply });
  await tester.hydrate();
  expect(tester.isTester()).toBe(false);
  expect(apply).not.toHaveBeenCalled();
});

test('switching on and off persists, applies and notifies; repeating a value does nothing', async () => {
  const { storage, data } = memoryStorage();
  const apply = jest.fn();
  const tester = createTesterDevice({ storage: () => storage, apply });
  const seen: boolean[] = [];
  tester.subscribe(() => seen.push(tester.isTester()));
  await tester.setTester(true);
  expect(data[TESTER_DEVICE_KEY]).toBe('1');
  await tester.setTester(true);
  await tester.setTester(false);
  expect(data[TESTER_DEVICE_KEY]).toBeUndefined();
  expect(apply.mock.calls).toEqual([[true], [false]]);
  expect(seen).toEqual([true, false]);
});

test('storage or apply failures never throw into the app', async () => {
  const broken = { getItem: async () => { throw new Error('x'); }, setItem: async () => { throw new Error('x'); }, removeItem: async () => { throw new Error('x'); } };
  const tester = createTesterDevice({ storage: () => broken, apply: () => { throw new Error('y'); } });
  await expect(tester.hydrate()).resolves.toBeUndefined();
  await expect(tester.setTester(true)).resolves.toBeUndefined();
  expect(tester.isTester()).toBe(true);
});

test('listeners see the label already applied', async () => {
  const { storage } = memoryStorage();
  let label = 'production';
  const tester = createTesterDevice({ storage: () => storage, apply: (on) => { label = on ? 'internal' : 'production'; } });
  const seen: string[] = [];
  tester.subscribe(() => seen.push(label));
  await tester.setTester(true);
  await tester.setTester(false);
  expect(seen).toEqual(['internal', 'production']);
});
