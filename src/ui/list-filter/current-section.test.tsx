import { currentSectionAt } from './SmartList';

// Items: group A (0–40), row, row, group B (160–200), row. Offsets are item tops.
const offsets = [0, 40, 100, 160, 200, 260];
const sectionOf = [0, 0, 0, 3, 3];

describe('currentSectionAt (pinned section title)', () => {
  it('has no current section before the first header reaches the pinned chip row', () => {
    expect(currentSectionAt(offsets, sectionOf, -5)).toBeNull();
  });

  it('switches when a header reaches the bottom of the chip row, not one header-height earlier', () => {
    expect(currentSectionAt(offsets, sectionOf, 0)).toBe(0);
    // B's header is still fully visible 40–80 pt below the chip row: the pinned bar keeps A,
    // otherwise "B" would show twice (pinned copy + real header). Android walkthrough 2026-12-04.
    expect(currentSectionAt(offsets, sectionOf, 120)).toBe(0);
    expect(currentSectionAt(offsets, sectionOf, 159)).toBe(0);
    expect(currentSectionAt(offsets, sectionOf, 160)).toBe(3);
    expect(currentSectionAt(offsets, sectionOf, 1000)).toBe(3);
  });

  it('handles an empty list', () => {
    expect(currentSectionAt([0], [], 10)).toBeNull();
  });
});
