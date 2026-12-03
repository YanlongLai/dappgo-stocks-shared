import { latestTriggers, triggerAge } from './latest-triggers';

const at = (id: string, triggeredAt: string) => ({ alert: { id }, triggeredAt });

it('keeps one latest trigger per alert, newest first', () => {
  const rows = latestTriggers([at('a', '2026-11-06T09:00:00Z'), at('a', '2026-11-06T10:00:00Z'), at('b', '2026-11-06T09:30:00Z')]);
  expect(rows.map((r) => [r.alert.id, r.triggeredAt])).toEqual([['a', '2026-11-06T10:00:00Z'], ['b', '2026-11-06T09:30:00Z']]);
});

it('formats the age in minutes, hours and days', () => {
  const now = Date.parse('2026-11-06T12:00:00Z');
  expect(triggerAge('2026-11-06T11:59:40Z', now)).toEqual({ key: 'alerts.ago.justNow', n: 0 });
  expect(triggerAge('2026-11-06T11:55:00Z', now)).toEqual({ key: 'alerts.ago.minutes', n: 5 });
  expect(triggerAge('2026-11-06T09:00:00Z', now)).toEqual({ key: 'alerts.ago.hours', n: 3 });
  expect(triggerAge('2026-11-04T12:00:00Z', now)).toEqual({ key: 'alerts.ago.days', n: 2 });
});
