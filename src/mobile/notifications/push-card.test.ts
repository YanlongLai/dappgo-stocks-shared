jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, AppState: { addEventListener: () => ({ remove() {} }) } }));
import { createPromptCoordinator } from '../consent/prompt-coordinator';
import { createPushCard } from './push-card';
import { createPushOptIn, PUSH_OPT_IN_STORAGE_KEY, type PushPermission } from './push-opt-in';

const DAY = 24 * 60 * 60_000;
const flush = async () => { for (let n = 0; n < 60; n++) await Promise.resolve(); };
let data: Map<string, string>;
const storage = { getItem: async (k: string) => data.get(k) ?? null, setItem: async (k: string, v: string) => { data.set(k, v); } };
let permission: PushPermission;
let registered = false;
const register = jest.fn();
const ask = jest.fn();
const stops: (() => void)[] = [];

async function open({ stocks = 1, settle = true } = {}) {
  const prompts = createPromptCoordinator({ storage });
  await prompts.start();
  if (settle) (['ump', 'att', 'tour'] as const).forEach((k) => prompts.settle(k));
  let change = () => {};
  const world = { stocks };
  const optIn = createPushOptIn({
    storage: () => storage, isNative: () => true, permission: async () => permission, register, ask, mode: 'card',
    onPermission: jest.fn(), onSwitch: jest.fn(), ready: () => true, watch: [],
    registered: async () => registered,
  });
  const card = createPushCard({ optIn, prompts, eligible: () => world.stocks > 0, watch: [(l) => { change = l; return () => undefined; }] });
  stops.push(optIn.start(), card.start());
  await flush();
  return { prompts, optIn, card, set: async (n: number) => { world.stocks = n; change(); await flush(); } };
}
beforeEach(() => {
  data = new Map(); registered = false; permission = { status: 'undetermined', canAskAgain: true };
  ask.mockReset();
  register.mockReset().mockImplementation(async () => { permission = { status: 'granted' }; return 'registered'; });
  jest.useFakeTimers(); jest.setSystemTime(new Date(2026, 11, 14, 9));
});
afterEach(() => { stops.splice(0).forEach((s) => s()); jest.clearAllTimers(); jest.useRealTimers(); });

it('appears after the first stock, never as a launch pop-up', async () => {
  const { card, set } = await open({ stocks: 0 });
  jest.advanceTimersByTime(60_000); await flush();
  expect(card.getSnapshot()).toBe(false);
  await set(1);
  expect(card.getSnapshot()).toBe(true);
  expect(ask).not.toHaveBeenCalled();
  await set(0);
  expect(card.getSnapshot()).toBe(false);
});

it('dismissed: once more after 7 days, then never', async () => {
  const shown: boolean[] = [];
  for (let day = 0; day < 4; day++) {
    const { card } = await open();
    shown.push(card.getSnapshot());
    await card.dismiss();
    expect((await open()).card.getSnapshot()).toBe(false);
    jest.setSystemTime(Date.now() + 8 * DAY);
  }
  expect(shown).toEqual([true, true, false, false]);
  expect(register).not.toHaveBeenCalled();
});

it('an ignored card does not use up an ask', async () => {
  await open(); jest.setSystemTime(Date.now() + DAY);
  expect((await open()).card.getSnapshot()).toBe(true);
});

it.each([
  ['asked twice in 2.0.x', { asks: 2, lastAskedAt: 0, systemDenied: false }, false],
  ['asked once, long ago', { asks: 1, lastAskedAt: 0, systemDenied: false }, true],
  ['asked once, yesterday', { asks: 1, lastAskedAt: new Date(2026, 11, 13).getTime(), systemDenied: false }, false],
  ['refused in the system prompt', { asks: 1, lastAskedAt: 0, systemDenied: true }, false],
  ['deleted their data', { asks: 0, lastAskedAt: null, systemDenied: false, dataDeleted: true }, false],
])('keeps the stored state: %s', async (_l, state, shown) => {
  data.set(PUSH_OPT_IN_STORAGE_KEY, JSON.stringify(state));
  expect((await open()).card.getSnapshot()).toBe(shown);
});

it('allowed by the system only (Android 12): the card asks once the user follows a stock; registered before: no card', async () => {
  permission = { status: 'granted' };
  const { card } = await open();
  expect(register).not.toHaveBeenCalled();
  expect(card.getSnapshot()).toBe(true);
  await expect(card.enable()).resolves.toBe('granted');
  expect(register).toHaveBeenCalledWith(expect.objectContaining({ prompt: true, enable: true }));
  expect((await open()).card.getSnapshot()).toBe(false);
  data.clear(); registered = true;
  expect((await open()).card.getSnapshot()).toBe(false);
});

it('enable asks the system; a refusal ends asking, also for alerts', async () => {
  const { card } = await open();
  register.mockImplementation(async () => { permission = { status: 'denied', canAskAgain: true }; return 'denied'; });
  await expect(card.enable()).resolves.toBe('denied');
  expect(register).toHaveBeenCalledWith(expect.objectContaining({ prompt: true, enable: true }));
  jest.setSystemTime(Date.now() + 30 * DAY);
  const next = await open();
  expect(next.card.getSnapshot()).toBe(false);
  register.mockClear();
  await expect(next.card.enableForAlert()).resolves.toBe('open-settings');
  expect(register).not.toHaveBeenCalled();
});

it('switching an alert on asks directly, also after two dismissals, and uses the open’s slot', async () => {
  data.set(PUSH_OPT_IN_STORAGE_KEY, JSON.stringify({ asks: 2, lastAskedAt: 0, systemDenied: false, dataDeleted: true }));
  const { card, prompts, optIn } = await open({ settle: false });
  await expect(card.enableForAlert()).resolves.toBe('granted');
  expect(prompts.canShow('tour')).toBe('no');
  expect((await optIn.readState()).dataDeleted).toBeUndefined();
});

it('an alert switch when the system already allows notifications registers, and leaves the open’s slot free', async () => {
  permission = { status: 'granted' };
  const { card, prompts } = await open({ settle: false });
  await expect(card.enableForAlert()).resolves.toBe('granted');
  expect(register).toHaveBeenCalledTimes(1);
  expect(prompts.canShow('tour')).not.toBe('no');
});

it('waits for, and never follows, another prompt in the same open', async () => {
  const a = await open({ settle: false });
  expect(a.card.getSnapshot()).toBe(false);
  await a.prompts.request('ump'); await flush();
  expect(a.card.getSnapshot()).toBe(false);
});

it('a user without ads never gets the form: the card comes as soon as the app says so', async () => {
  const { card, prompts } = await open({ settle: false });
  expect(card.getSnapshot()).toBe(false);
  (['ump', 'att', 'tour'] as const).forEach((k) => prompts.settle(k)); await flush();
  expect(card.getSnapshot()).toBe(true);
});

it('the consent check never answers (blocked): the card comes after the time limit', async () => {
  const { card } = await open({ settle: false });
  jest.advanceTimersByTime(19_000); await flush();
  expect(card.getSnapshot()).toBe(false);
  jest.advanceTimersByTime(2_000); await flush();
  expect(card.getSnapshot()).toBe(true);
  await expect(card.enable()).resolves.toBe('granted');
});
