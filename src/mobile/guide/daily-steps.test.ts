import { memoryStorage } from '../storage/memory-storage';
import {
  createDailySteps, dailyStepsView, emptyDailySteps, hideDailySteps, isWeekdayKey, markDailyStepDone,
  marketDayKey, marketUtcOffset, msUntilNextMarketDay, noteDailyStepsShown, parseDailySteps, rollDailySteps, type DailyStepsEvent,
} from './daily-steps';

const STEPS = ['market', 'myStocks', 'valuation'];
const utc = (iso: string) => Date.parse(iso);

describe('market day key', () => {
  it('New York: midnight local, with daylight time', () => {
    // Winter (EST, UTC-5): 04:59 UTC is still the previous day.
    expect(marketDayKey('America/New_York', utc('2026-01-15T04:59:00Z'))).toBe('2026-01-14');
    expect(marketDayKey('America/New_York', utc('2026-01-15T05:00:00Z'))).toBe('2026-01-15');
    // Summer (EDT, UTC-4).
    expect(marketDayKey('America/New_York', utc('2026-07-01T03:59:00Z'))).toBe('2026-06-30');
    expect(marketDayKey('America/New_York', utc('2026-07-01T04:00:00Z'))).toBe('2026-07-01');
  });

  it('switches to daylight time on the second Sunday of March and back on the first Sunday of November', () => {
    // 2026: DST starts Sun 8 March 07:00 UTC, ends Sun 1 November 06:00 UTC.
    expect(marketUtcOffset('America/New_York', utc('2026-03-08T06:59:00Z'))).toBe(-5);
    expect(marketUtcOffset('America/New_York', utc('2026-03-08T07:00:00Z'))).toBe(-4);
    expect(marketUtcOffset('America/New_York', utc('2026-11-01T05:59:00Z'))).toBe(-4);
    expect(marketUtcOffset('America/New_York', utc('2026-11-01T06:00:00Z'))).toBe(-5);
    // 2027: 14 March / 7 November.
    expect(marketUtcOffset('America/New_York', utc('2027-03-14T07:00:00Z'))).toBe(-4);
    expect(marketUtcOffset('America/New_York', utc('2027-11-07T05:00:00Z'))).toBe(-4);
    expect(marketUtcOffset('America/New_York', utc('2027-11-07T06:00:00Z'))).toBe(-5);
  });

  it('agrees with Intl for every hour of a year (where Intl has time zones)', () => {
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
    const tw = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' });
    for (let t = utc('2026-01-01T00:30:00Z'); t < utc('2027-01-01T00:00:00Z'); t += 3_600_000) {
      expect(marketDayKey('America/New_York', t)).toBe(fmt.format(t));
      expect(marketDayKey('Asia/Taipei', t)).toBe(tw.format(t));
    }
  });

  it('time to the next market midnight, also on a daylight-time switch day', () => {
    const H = 3_600_000;
    expect(msUntilNextMarketDay('Asia/Taipei', utc('2026-12-09T15:00:00Z'))).toBe(H); // 23:00 Taipei
    expect(msUntilNextMarketDay('America/New_York', utc('2026-12-09T15:00:00Z'))).toBe(14 * H); // 10:00 EST
    // 01:00 EST on 8 March 2026; daylight time starts at 02:00, so midnight is 04:00 UTC on the 9th.
    const t = utc('2026-03-08T06:00:00Z');
    expect(t + msUntilNextMarketDay('America/New_York', t)).toBe(utc('2026-03-09T04:00:00Z'));
    // 01:30 EDT on 1 November 2026, the day daylight time ends: midnight is 05:00 UTC on the 2nd.
    const u = utc('2026-11-01T05:30:00Z');
    expect(u + msUntilNextMarketDay('America/New_York', u)).toBe(utc('2026-11-02T05:00:00Z'));
    expect(marketDayKey('America/New_York', u + msUntilNextMarketDay('America/New_York', u))).toBe('2026-11-02');
  });

  it('Taipei: UTC+8 all year', () => {
    expect(marketDayKey('Asia/Taipei', utc('2026-12-09T15:59:00Z'))).toBe('2026-12-09');
    expect(marketDayKey('Asia/Taipei', new Date('2026-12-09T16:00:00Z'))).toBe('2026-12-10');
  });

  it('default trading days are Monday to Friday', () => {
    expect(isWeekdayKey('2026-12-11')).toBe(true); // Friday
    expect(isWeekdayKey('2026-12-12')).toBe(false); // Saturday
    expect(isWeekdayKey('2026-12-13')).toBe(false); // Sunday
    expect(isWeekdayKey('2026-12-14')).toBe(true); // Monday
    expect(isWeekdayKey('nonsense')).toBe(false);
  });
});

describe('daily steps state', () => {
  const day = '2026-12-09';

  it('a new day starts fresh; the same day keeps its progress', () => {
    const s = { day, done: ['market'], hidden: true, started: true };
    expect(rollDailySteps(s, day)).toBe(s);
    expect(rollDailySteps(s, '2026-12-10')).toEqual(emptyDailySteps('2026-12-10'));
    expect(rollDailySteps(null, day)).toEqual(emptyDailySteps(day));
  });

  it('marks steps once, in any order, and reports completion once', () => {
    let s = emptyDailySteps(day);
    const events: DailyStepsEvent[] = [];
    for (const id of ['valuation', 'market', 'market', 'unknown', 'myStocks']) {
      const r = markDailyStepDone(s, 'daily3', STEPS, id);
      s = r.state;
      events.push(...r.events);
    }
    expect(events).toEqual([
      { type: 'daily_step_done', guide: 'daily3', step: 3, stepId: 'valuation', day },
      { type: 'daily_step_done', guide: 'daily3', step: 1, stepId: 'market', day },
      { type: 'daily_step_done', guide: 'daily3', step: 2, stepId: 'myStocks', day },
      { type: 'daily_steps_completed', guide: 'daily3', steps: 3, day },
    ]);
    expect(markDailyStepDone(s, 'daily3', STEPS, 'market').events).toEqual([]);
  });

  it('hide is once a day and blocks ticks; start is reported once', () => {
    const shown = noteDailyStepsShown(emptyDailySteps(day), 'daily3', STEPS);
    expect(shown.events).toEqual([{ type: 'daily_steps_started', guide: 'daily3', steps: 3, day }]);
    expect(noteDailyStepsShown(shown.state, 'daily3', STEPS).events).toEqual([]);
    const ticked = markDailyStepDone(shown.state, 'daily3', STEPS, 'market').state;
    const hidden = hideDailySteps(ticked, 'daily3', STEPS);
    expect(hidden.events).toEqual([{ type: 'daily_steps_hidden', guide: 'daily3', done: 1, day }]);
    expect(hideDailySteps(hidden.state, 'daily3', STEPS).events).toEqual([]);
    expect(markDailyStepDone(hidden.state, 'daily3', STEPS, 'myStocks').events).toEqual([]);
  });

  it('the view counts only today’s step ids, and hides on closed days, when off or hidden', () => {
    const s = { day, done: ['market', 'oldStep'], hidden: false, started: true };
    const on = { enabled: true, tradingDay: true };
    expect(dailyStepsView(s, STEPS, on)).toEqual({ visible: true, done: ['market'], doneCount: 1, total: 3, completed: false, next: 'myStocks' });
    // Pro swaps step 3: progress on the other steps stays.
    expect(dailyStepsView(s, ['market', 'myStocks', 'belowToday'], on).doneCount).toBe(1);
    expect(dailyStepsView(s, STEPS, { enabled: true, tradingDay: false }).visible).toBe(false);
    expect(dailyStepsView(s, STEPS, { enabled: false, tradingDay: true }).visible).toBe(false);
    expect(dailyStepsView({ ...s, hidden: true }, STEPS, on).visible).toBe(false);
    expect(dailyStepsView({ ...s, done: STEPS }, STEPS, on)).toMatchObject({ completed: true, next: null });
  });

  it('reads stored JSON defensively', () => {
    expect(parseDailySteps(null)).toBeNull();
    expect(parseDailySteps('{')).toBeNull();
    expect(parseDailySteps('{"day":1}')).toBeNull();
    expect(parseDailySteps('{"day":"2026-12-09","done":["a",3],"hidden":"yes"}')).toEqual({ day: '2026-12-09', done: ['a'], hidden: false, started: false });
  });
});

describe('createDailySteps', () => {
  // Wednesday 9 Dec 2026, 10:00 in New York.
  const WED = utc('2026-12-09T15:00:00Z');

  function make(seed: Record<string, string> = {}, at = WED) {
    let now = at;
    const storage = memoryStorage(seed);
    const events: DailyStepsEvent[] = [];
    const c = createDailySteps({ guide: 'daily3', timeZone: 'America/New_York', storage, now: () => now, onEvent: (e) => events.push(e) });
    return { c, storage, events, setNow: (t: number) => { now = t; } };
  }

  it('persists progress and reloads it the same day', async () => {
    const a = make();
    await a.c.markDone(STEPS, 'market');
    const stored = a.storage.data.get('dappgo.dailySteps.daily3');
    expect(JSON.parse(stored!)).toMatchObject({ day: '2026-12-09', done: ['market'] });
    const b = make({ 'dappgo.dailySteps.daily3': stored! });
    await b.c.load();
    expect(b.c.getSnapshot()).toMatchObject({ loaded: true, tradingDay: true, state: { done: ['market'] } });
  });

  it('a tick made before storage is read is not lost', async () => {
    const a = make({ 'dappgo.dailySteps.daily3': JSON.stringify({ day: '2026-12-09', done: ['valuation'], hidden: false, started: true }) });
    const p = a.c.markDone(STEPS, 'market'); // load() not called yet
    await p;
    expect(a.c.getSnapshot().state.done).toEqual(['valuation', 'market']);
    expect(a.events.map((e) => e.type)).toEqual(['daily_step_done']);
  });

  it('two quick ticks both land, writes in order', async () => {
    const a = make();
    await Promise.all([a.c.markDone(STEPS, 'market'), a.c.markDone(STEPS, 'myStocks'), a.c.markDone(STEPS, 'market')]);
    expect(a.c.getSnapshot().state.done).toEqual(['market', 'myStocks']);
    expect(JSON.parse(a.storage.data.get('dappgo.dailySteps.daily3')!).done).toEqual(['market', 'myStocks']);
    expect(a.events.filter((e) => e.type === 'daily_step_done')).toHaveLength(2);
  });

  it('resets when the market day changes (refresh notifies subscribers)', async () => {
    const a = make();
    await a.c.markDone(STEPS, 'market');
    await a.c.hide(STEPS);
    const listener = jest.fn();
    a.c.subscribe(listener);
    a.setNow(utc('2026-12-10T05:01:00Z')); // 00:01 Thursday in New York
    a.c.refresh();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(a.c.getSnapshot().state).toEqual(emptyDailySteps('2026-12-10'));
  });

  it('the snapshot is stable between changes and rolls by itself on a new day', async () => {
    const a = make();
    await a.c.load();
    expect(a.c.getSnapshot()).toBe(a.c.getSnapshot());
    a.setNow(utc('2026-12-12T15:00:00Z')); // Saturday
    const snap = a.c.getSnapshot();
    expect(snap).toMatchObject({ tradingDay: false, state: { day: '2026-12-12', done: [] } });
    expect(a.c.getSnapshot()).toBe(snap);
  });

  it('injected trading-day rule (holidays)', async () => {
    const storage = memoryStorage();
    const c = createDailySteps({ guide: 'd', timeZone: 'Asia/Taipei', storage, now: () => utc('2027-01-01T02:00:00Z'), isTradingDay: (d) => d !== '2027-01-01' });
    await c.load();
    expect(c.getSnapshot().tradingDay).toBe(false);
  });

  it('unreadable storage starts the day fresh', async () => {
    const storage = { getItem: () => { throw new Error('disk'); }, setItem: () => {}, removeItem: () => {} };
    const c = createDailySteps({ guide: 'd', timeZone: 'Asia/Taipei', storage, now: () => WED });
    await c.load();
    expect(c.getSnapshot()).toMatchObject({ loaded: true, state: { done: [] } });
  });
});
