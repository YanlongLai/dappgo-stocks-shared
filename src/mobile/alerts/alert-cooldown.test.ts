import { ALERT_COOLDOWN_MS, dueTriggers, historyEntries, lastTriggerTimes } from './alert-cooldown';

const trig = (id: string, triggeredAt = '2026-11-06T12:00:00Z') => ({ alert: { id }, triggeredAt });

it('re-notifies a still-crossed alert only after the cooldown', () => {
  const now = Date.parse('2026-11-06T12:00:00Z');
  const last = lastTriggerTimes(historyEntries([trig('a', '2026-11-06T11:30:00Z'), trig('b', '2026-11-06T10:00:00Z')]));
  expect(dueTriggers([trig('a'), trig('b'), trig('c')], last, now).map((t) => t.alert.id)).toEqual(['b', 'c']);
  expect(ALERT_COOLDOWN_MS).toBe(3_600_000);
});

it('takes the latest time across sources', () => {
  const last = lastTriggerTimes([['a', '2026-11-06T09:00:00Z']], [['a', '2026-11-06T11:00:00Z'], ['b', 'bad']]);
  expect(last.get('a')).toBe(Date.parse('2026-11-06T11:00:00Z'));
  expect(last.has('b')).toBe(false);
});
