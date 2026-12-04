import { adClearance, useBottomLayoutStore } from './ad-free-layout';

it('prefers the measured window position and falls back to the container estimate', () => {
  expect(adClearance({ rootBottomY: 800, adTopWindowY: 700, adTop: 50 })).toBe(100);
  expect(adClearance({ rootBottomY: 600, adTopWindowY: 700, adTop: 50 })).toBe(0);
  expect(adClearance({ rootBottomY: null, adTopWindowY: 700, adTop: 50 })).toBe(50);
  expect(adClearance({ rootBottomY: 800, adTopWindowY: null, adTop: 0 })).toBe(0);
});

it('stores the bar height and banner edges', () => {
  const s = useBottomLayoutStore.getState();
  s.setBarHeight(83); s.setAdTop(140); s.setAdTopWindowY(700);
  expect(useBottomLayoutStore.getState()).toMatchObject({ barHeight: 83, adTop: 140, adTopWindowY: 700 });
});
