import {
  advanceHeaderScrollState,
  headerContentTopPadding,
  HEADER_ROW_HEIGHT,
  INITIAL_HEADER_SCROLL_STATE,
  resetHeaderScrollState,
} from './header-scroll';

describe('advanceHeaderScrollState', () => {
  it('hides only after meaningful downward movement', () => {
    const first = advanceHeaderScrollState(INITIAL_HEADER_SCROLL_STATE, 8);
    expect(first.visibility).toBe('visible');
    const hidden = advanceHeaderScrollState(first, 15);
    expect(hidden).toMatchObject({ visibility: 'hidden', direction: 'down' });
  });

  it('does not let a small reversal flicker the header', () => {
    const hidden = advanceHeaderScrollState(advanceHeaderScrollState(INITIAL_HEADER_SCROLL_STATE, 20), 24);
    expect(hidden.visibility).toBe('hidden');
    const stillHidden = advanceHeaderScrollState(hidden, 20);
    expect(stillHidden.visibility).toBe('hidden');
    expect(advanceHeaderScrollState(stillHidden, 9)).toMatchObject({ visibility: 'visible', direction: 'up' });
  });

  it('restarts the distance count after a reversal', () => {
    const reversed = advanceHeaderScrollState(advanceHeaderScrollState(INITIAL_HEADER_SCROLL_STATE, 12), 9);
    expect(reversed).toMatchObject({ direction: 'up', distance: 3, visibility: 'visible' });
  });

  it('always shows at the top and during pull-to-refresh', () => {
    const top = advanceHeaderScrollState(advanceHeaderScrollState(INITIAL_HEADER_SCROLL_STATE, 30), -2);
    expect(top).toMatchObject({ visibility: 'visible', lastOffset: 0, distance: 0 });
  });

  it('ignores a non-finite offset and resets cleanly', () => {
    const state = advanceHeaderScrollState(INITIAL_HEADER_SCROLL_STATE, 30);
    expect(advanceHeaderScrollState(state, Number.NaN)).toBe(state);
    expect(resetHeaderScrollState()).toEqual(INITIAL_HEADER_SCROLL_STATE);
  });
});

describe('headerContentTopPadding', () => {
  const gap = 8;
  for (const platform of ['ios', 'android', 'web']) {
    for (const isTabletDevice of [false, true]) {
      for (const topInset of [0, 24, 59]) {
        it(`${platform} tablet=${isTabletDevice} top=${topInset}`, () => {
          const nativeIosPhone = platform === 'ios' && !isTabletDevice;
          expect(headerContentTopPadding({ platform, isTabletDevice, topInset, gap }))
            .toBe(HEADER_ROW_HEIGHT + gap + (nativeIosPhone ? 0 : topInset));
        });
      }
    }
  }

  it('uses the given row height', () => {
    expect(headerContentTopPadding({ platform: 'android', isTabletDevice: false, topInset: 24, rowHeight: 60, gap: 12 })).toBe(96);
  });
});
