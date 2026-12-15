const rn = { Platform: { OS: 'ios' }, AppState: { currentState: 'active', addEventListener: (_: string, l: (s: string) => void) => { state = l; return { remove() {} }; } } };
let state: (s: string) => void = () => {};
jest.mock('react-native', () => rn);
import { createPromptCoordinator, PROMPT_COORDINATOR_KEY } from './prompt-coordinator';

const MIN = 60_000; const DAY = 24 * 60 * MIN;
const START = new Date(2026, 11, 14, 9).getTime();
let data: Map<string, string>;
const storage = { getItem: async (k: string) => data.get(k) ?? null, setItem: async (k: string, v: string) => { data.set(k, v); } };
async function open() { const p = createPromptCoordinator({ storage }); await p.start(); return p; }
const flush = async () => { for (let n = 0; n < 10; n++) await Promise.resolve(); };
beforeEach(() => { data = new Map(); rn.Platform.OS = 'ios'; jest.useFakeTimers(); jest.setSystemTime(START); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

it('nothing shows before start; a request waits for it', async () => {
  const p = createPromptCoordinator({ storage });
  expect(p.canShow('ump')).toBe('wait');
  const asked = p.request('ump');
  await p.start();
  await expect(asked).resolves.toBe(true);
});

it('ump > att > tour > card: a lower one waits until the higher ones are settled', async () => {
  await open(); jest.setSystemTime(START + DAY);
  const p = await open();
  expect(['ump', 'att', 'tour', 'card'].map((k) => p.canShow(k as 'ump'))).toEqual(['yes', 'wait', 'wait', 'wait']);
  const order: string[] = [];
  void p.request('card').then((ok) => order.push(`card ${ok}`));
  void p.request('tour').then((ok) => order.push(`tour ${ok}`));
  p.settle('ump'); await flush();
  expect(order).toEqual([]);
  p.settle('att'); await flush();
  expect(order.sort()).toEqual(['card false', 'tour true']);
});

it('one kind per open; the same kind may come again', async () => {
  const p = await open();
  await expect(p.request('ump')).resolves.toBe(true);
  for (const k of ['att', 'tour', 'card'] as const) expect(p.canShow(k)).toBe('no');
  await expect(p.request('ump')).resolves.toBe(true);
});

it('ATT: not in the first open, not on Android', async () => {
  const first = await open(); first.settle('ump');
  expect(first.canShow('att')).toBe('no');
  expect(first.canShow('tour')).toBe('yes');
  const second = await open(); second.settle('ump');
  expect(second.canShow('att')).toBe('yes');
  rn.Platform.OS = 'android';
  expect(second.canShow('att')).toBe('no');
});

it('questions fall on different days; a tour and an owed UMP form are not held', async () => {
  const first = await open(); await first.request('ump'); await flush();
  const sameDay = await open(); sameDay.settle('ump');
  expect([sameDay.canShow('att'), sameDay.canShow('card'), sameDay.canShow('tour')]).toEqual(['no', 'no', 'yes']);
  jest.setSystemTime(START + DAY);
  const next = await open(); next.settle('ump');
  await expect(next.request('att')).resolves.toBe(true);
  const later = await open();
  expect(later.canShow('ump')).toBe('yes');
});

it('a missing answer holds a tour back for 20 s at most', async () => {
  const p = await open();
  const tour = p.request('tour');
  jest.advanceTimersByTime(20_000);
  await expect(tour).resolves.toBe(true);
  expect(p.canShow('ump')).toBe('no'); // too late for this open
});

it('a return after 30 min is a new open; a short trip or a system prompt is not', async () => {
  const p = await open(); p.settle('ump'); await p.request('tour');
  const onOpen = jest.fn(); p.onNewOpen(onOpen);
  state('inactive'); state('active');
  state('background'); jest.setSystemTime(START + 5 * MIN); state('active');
  expect(onOpen).not.toHaveBeenCalled();
  state('background'); jest.setSystemTime(START + 40 * MIN); state('active');
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(p.openCount()).toBe(2);
  expect(p.canShow('ump')).toBe('yes');
});

it('release gives slot and day back; a prompt the user opened always takes them', async () => {
  const p = await open(); await p.request('ump'); p.release('ump');
  expect(p.canShow('tour')).toBe('yes');
  expect(p.canShow('card')).toBe('wait');
  p.noteUserPrompt('card');
  expect(p.canShow('tour')).toBe('no');
});

it('broken storage counts as a first open', async () => {
  data.set(PROMPT_COORDINATOR_KEY, '{');
  expect((await open()).openCount()).toBe(1);
  const p = createPromptCoordinator({ storage: { getItem: async () => { throw new Error('x'); }, setItem: async () => { throw new Error('x'); } } });
  await p.start(); p.settle('ump');
  expect([p.openCount(), p.canShow('att'), p.canShow('tour')]).toEqual([1, 'no', 'yes']);
});
