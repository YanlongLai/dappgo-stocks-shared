import { createAdSessionStats, type AdFormatPolicy } from './ad-session-stats';

const open = { enabled: true, maxPerSession: Number.POSITIVE_INFINITY };
const policy: AdFormatPolicy = { appOpen: open, interstitial: open, rewarded: open, collapsibleBanner: open };
const { beginAdSession, canServeAdInSession, getAdSessionStats, incrementAdSession, resetAdSessionStats, subscribeAdSessionStats } =
  createAdSessionStats(policy);

beforeEach(() => resetAdSessionStats());

test('counters increment by format and reset for a new session', () => {
  incrementAdSession('appOpen');
  incrementAdSession('rewarded');
  incrementAdSession('rewarded');

  expect(getAdSessionStats()).toEqual({ appOpen: 1, interstitial: 0, rewarded: 2, collapsibleBanner: 0 });
  expect(canServeAdInSession('appOpen')).toBe(true);

  beginAdSession();
  expect(getAdSessionStats()).toEqual({ appOpen: 0, interstitial: 0, rewarded: 0, collapsibleBanner: 0 });
  expect(canServeAdInSession('appOpen')).toBe(true);
});

test('a per-session cap or a disabled format stops serving; observers hear each change', () => {
  const capped = createAdSessionStats({ ...policy, interstitial: { enabled: true, maxPerSession: 2 }, rewarded: { enabled: false, maxPerSession: 9 } });
  const seen: number[] = [];
  capped.subscribeAdSessionStats(() => seen.push(capped.getAdSessionCount('interstitial')));
  capped.incrementAdSession('interstitial');
  expect(capped.canServeAdInSession('interstitial')).toBe(true);
  capped.incrementAdSession('interstitial');
  expect(capped.canServeAdInSession('interstitial')).toBe(false);
  expect(capped.canServeAdInSession('rewarded')).toBe(false);
  expect(seen).toEqual([1, 2]);
  const off = subscribeAdSessionStats(() => { throw new Error('observer'); });
  expect(() => incrementAdSession('appOpen')).not.toThrow();
  off();
});
