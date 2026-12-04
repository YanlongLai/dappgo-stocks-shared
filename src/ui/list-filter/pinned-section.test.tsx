import { pinnedSectionAt } from './SmartList';

// Measured tops (content offsets) of rendered section header cells, keyed by list index.
const tops = new Map<number, number>([[0, 300], [4, 620], [9, 1000]]);

describe('pinnedSectionAt (pinned section title)', () => {
  it('has no section before the first header reaches the pinned row', () => {
    expect(pinnedSectionAt(tops, 299)).toBeNull();
    expect(pinnedSectionAt(new Map(), 500)).toBeNull();
  });

  it('switches exactly when a measured header reaches the pinned row bottom, never one header early', () => {
    expect(pinnedSectionAt(tops, 300)).toBe(0);
    expect(pinnedSectionAt(tops, 619)).toBe(0); // header 4 still visible below: keep section 0 (no duplicate)
    expect(pinnedSectionAt(tops, 620)).toBe(4); // header 4 now under the pinned copy (no lag)
    expect(pinnedSectionAt(tops, 5000)).toBe(9);
  });

  it('uses real positions, so rows taller than their estimate (Android fonts) do not shift the switch', () => {
    const taller = new Map<number, number>([[0, 300], [4, 700]]); // same list, rows 20 pt taller each
    expect(pinnedSectionAt(taller, 650)).toBe(0);
    expect(pinnedSectionAt(taller, 700)).toBe(4);
  });

  it('after a jump, headers that were never rendered do not matter', () => {
    const afterJump = new Map<number, number>([[0, 300], [40, 9000]]);
    expect(pinnedSectionAt(afterJump, 9000)).toBe(40);
  });
});
