import { markGuideSeen, resetGuides, shouldShowGuide } from './guide-state';

const welcome = { id: 'welcome', version: 1 };

describe('guide state', () => {
  it('shows a guide once, only while the switch is on', () => {
    expect(shouldShowGuide({}, welcome, true)).toBe(true);
    expect(shouldShowGuide(undefined, welcome, true)).toBe(true);
    expect(shouldShowGuide({}, welcome, false)).toBe(false);
    const seen = markGuideSeen({}, welcome);
    expect(seen).toEqual({ welcome: 1 });
    expect(shouldShowGuide(seen, welcome, true)).toBe(false);
  });

  it('a higher version shows a changed guide again; other guides are kept', () => {
    const seen = markGuideSeen({ dashboard: 1 }, welcome);
    expect(shouldShowGuide(seen, { id: 'welcome', version: 2 }, true)).toBe(true);
    expect(shouldShowGuide(seen, { id: 'dashboard', version: 1 }, true)).toBe(false);
    expect(shouldShowGuide(seen, { id: 'whatsnew-alerts', version: 1 }, true)).toBe(true);
  });

  it('a corrupt record counts as not seen; reset replays everything', () => {
    expect(shouldShowGuide({ welcome: Number.NaN }, welcome, true)).toBe(true);
    expect(shouldShowGuide(resetGuides(), welcome, true)).toBe(true);
  });
});
