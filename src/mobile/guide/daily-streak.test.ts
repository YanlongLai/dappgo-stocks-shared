import { memoryStorage } from '../storage/memory-storage';
import { createDailySteps } from './daily-steps';
import { completeStreakDay, createDailyStreak, EMPTY_STREAK, parseDailyStreak, streakMessage, streakView, type DailyStreakState } from './daily-streak';

// 2026-12-07 is a Monday.
const run = (days: string[], trading?: (d: string) => boolean) => days.reduce<DailyStreakState>((s, d) => completeStreakDay(s, d, trading), EMPTY_STREAK);

describe('daily streak', () => {
  it('counts finished days in a row, once each', () => {
    expect(run(['2026-12-07', '2026-12-07', '2026-12-08', '2026-12-09'])).toMatchObject({ run: 3, total: 3, last: '2026-12-09' });
  });

  it('days the market is closed are skipped: weekends and holidays', () => {
    const s = run(['2026-12-11', '2026-12-14']); // Friday, Monday
    expect(s.run).toBe(2);
    expect(streakView(s, '2026-12-15')).toEqual({ run: 2, total: 2 });
    const noChristmas = (d: string) => d !== '2026-12-25' && ![0, 6].includes(new Date(d).getUTCDay());
    expect(run(['2026-12-24', '2026-12-28'], noChristmas).run).toBe(2);
    expect(run(['2026-12-24', '2026-12-28']).run).toBe(1);
  });

  it('a missed day takes nothing away: the card says the total', () => {
    const s = run(['2026-12-07', '2026-12-08', '2026-12-09']);
    const view = streakView(s, '2026-12-11');
    expect(view).toEqual({ run: 0, total: 3 });
    expect(streakMessage(view)).toEqual({ key: 'dailySteps.total', params: { days: 3 } });
    expect(completeStreakDay(s, '2026-12-11')).toMatchObject({ run: 1, total: 4 });
  });

  it('not finished yet today is not a miss', () => {
    expect(streakView(run(['2026-12-07', '2026-12-08']), '2026-12-09').run).toBe(2);
  });

  it('a clock set back or a broken day changes nothing', () => {
    const s = run(['2026-12-09']);
    expect(completeStreakDay(s, '2026-12-08')).toBe(s);
    expect(completeStreakDay(s, 'tomorrow')).toBe(s);
    expect(run(['2025-01-02', '2026-12-09']).run).toBe(1);
  });

  it('says nothing before the first day, "in a row" from two', () => {
    expect(streakMessage({ run: 0, total: 0 })).toBeNull();
    expect(streakMessage({ run: 1, total: 1 })?.key).toBe('dailySteps.total');
    expect(streakMessage({ run: 2, total: 7 })).toEqual({ key: 'dailySteps.streak', params: { days: 2 } });
  });

  it('reads stored JSON defensively', () => {
    for (const raw of [null, '', '{', '[]', '7', 'null', '{"last":"x","run":3}', '{"last":"2026-13-45","run":3}']) expect(parseDailyStreak(raw)).toMatchObject({ last: null, run: 0 });
    expect(parseDailyStreak('{"last":"2026-12-09","run":4,"total":2}')).toEqual({ last: '2026-12-09', run: 4, total: 4, collapsed: false });
    expect(parseDailyStreak('{"last":null,"run":-1,"total":6,"collapsed":true}')).toEqual({ last: null, run: 0, total: 6, collapsed: true });
  });
});

describe('createDailyStreak', () => {
  const STEPS_KEY = 'dappgo.dailySteps.daily3';
  const STREAK_ENTRY = 'dappgo.dailyStreak.daily3';

  it('an update from 2.0.8: stored steps load as before and stay as they are', async () => {
    const old = JSON.stringify({ day: '2026-12-09', done: ['market', 'myStocks'], hidden: false, started: true });
    const storage = memoryStorage({ [STEPS_KEY]: old });
    const steps = createDailySteps({ guide: 'daily3', timeZone: 'America/New_York', storage, now: () => Date.parse('2026-12-09T15:00:00Z') });
    const streak = createDailyStreak({ guide: 'daily3', storage });
    await Promise.all([steps.load(), streak.load()]);
    expect(steps.getSnapshot().state.done).toEqual(['market', 'myStocks']);
    expect(streak.getSnapshot()).toEqual({ loaded: true, state: EMPTY_STREAK });
    await streak.complete('2026-12-09');
    expect(storage.data.get(STEPS_KEY)).toBe(old);
    expect(JSON.parse(storage.data.get(STREAK_ENTRY)!)).toMatchObject({ last: '2026-12-09', run: 1 });
  });

  it('keeps a tick made before storage was read, and the folded bar', async () => {
    const storage = memoryStorage({ [STREAK_ENTRY]: JSON.stringify({ last: '2026-12-08', run: 4, total: 9, collapsed: false }) });
    const a = createDailyStreak({ guide: 'daily3', storage });
    await Promise.all([a.complete('2026-12-09'), a.complete('2026-12-09'), a.setCollapsed(true)]);
    const b = createDailyStreak({ guide: 'daily3', storage });
    await b.load();
    expect(b.getSnapshot().state).toEqual({ last: '2026-12-09', run: 5, total: 10, collapsed: true });
    expect(b.view('2026-12-10')).toEqual({ run: 5, total: 10 });
  });

  it('clear forgets it, also in storage; broken storage does not throw', async () => {
    const storage = memoryStorage();
    const c = createDailyStreak({ guide: 'daily3', storage });
    const heard = jest.fn();
    c.subscribe(heard);
    await c.complete('2026-12-09');
    await c.clear();
    expect(storage.data.has(STREAK_ENTRY)).toBe(false);
    expect(c.getSnapshot().state).toEqual(EMPTY_STREAK);
    expect(heard).toHaveBeenCalled();
    const broken = createDailyStreak({ guide: 'x', storage: { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); }, removeItem: () => undefined } });
    await broken.complete('2026-12-09');
    expect(broken.getSnapshot().state.run).toBe(1);
  });
});
