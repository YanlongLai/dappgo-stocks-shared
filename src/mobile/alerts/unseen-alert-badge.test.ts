import { unseenAlertBadge } from './unseen-alert-badge';

const trig = (id: string, triggeredAt: string) => ({ alert: { id }, triggeredAt });

describe('unseenAlertBadge', () => {
  it('counts distinct alerts triggered after the last visit', () => {
    const history = [trig('a', '2026-11-06T10:00:00Z'), trig('a', '2026-11-06T09:00:00Z'), trig('b', '2026-11-06T08:30:00Z'), trig('c', '2026-11-05T08:00:00Z')];
    expect(unseenAlertBadge(history, '2026-11-06T08:00:00Z')).toBe('2');
  });
  it('clears after a visit and ignores malformed timestamps', () => {
    expect(unseenAlertBadge([trig('a', '2026-11-06T10:00:00Z'), trig('b', 'x')], '2026-11-06T11:00:00Z')).toBeUndefined();
  });
  it('treats a missing visit as everything unseen', () => {
    expect(unseenAlertBadge([trig('a', '2026-11-06T10:00:00Z')], null)).toBe('1');
  });
});
