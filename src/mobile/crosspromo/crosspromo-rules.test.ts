import { CROSSPROMO_SNOOZE_MS, shouldShowCrossPromo } from './crosspromo-rules';

const NOW = 1_800_000_000_000;

describe('shouldShowCrossPromo', () => {
  it('stays hidden on the first two active days', () => {
    expect(shouldShowCrossPromo({ daysActive: 0, dismissedAt: 0, now: NOW })).toBe(false);
    expect(shouldShowCrossPromo({ daysActive: 1, dismissedAt: 0, now: NOW })).toBe(false);
    expect(shouldShowCrossPromo({ daysActive: 2, dismissedAt: 0, now: NOW })).toBe(false);
  });
  it('shows from the third active day', () => {
    expect(shouldShowCrossPromo({ daysActive: 3, dismissedAt: 0, now: NOW })).toBe(true);
    expect(shouldShowCrossPromo({ daysActive: 40, dismissedAt: 0, now: NOW })).toBe(true);
  });
  it('stays hidden for 90 days after dismissal, then returns', () => {
    expect(shouldShowCrossPromo({ daysActive: 9, dismissedAt: NOW - 1000, now: NOW })).toBe(false);
    expect(shouldShowCrossPromo({ daysActive: 9, dismissedAt: NOW - CROSSPROMO_SNOOZE_MS + 1, now: NOW })).toBe(false);
    expect(shouldShowCrossPromo({ daysActive: 9, dismissedAt: NOW - CROSSPROMO_SNOOZE_MS, now: NOW })).toBe(true);
  });
  it('treats corrupt counters as hidden', () => {
    expect(shouldShowCrossPromo({ daysActive: Number.NaN, dismissedAt: 0, now: NOW })).toBe(false);
  });
});
