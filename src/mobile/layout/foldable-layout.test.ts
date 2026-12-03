import { getAdaptiveResponsiveValues, getUsableViewport, type ReservedRegion } from './foldable-layout';

const occlusion = (x: number, y: number, width: number, height: number): ReservedRegion =>
  ({ kind: 'occlusion', x, y, width, height });
const division = (x: number, y: number, width: number, height: number): ReservedRegion =>
  ({ kind: 'division', x, y, width, height });

describe('getUsableViewport', () => {
  it('returns the full window when nothing is reserved', () => {
    expect(getUsableViewport(393, 852, [])).toEqual({ x: 0, y: 0, width: 393, height: 852 });
  });

  // Regions reported by the iOS 27.1 simulator for a closed iPhone Duo (466x678 pt):
  // the camera, the status column, and the matching right safe-area inset.
  const duoClosed = [
    occlusion(399.67, 29.33, 37, 37),
    occlusion(382, 0, 84, 174),
    occlusion(382, 0, 84, 678),
  ];

  it('keeps the closed iPhone Duo pane at the top, beside the status column', () => {
    expect(getUsableViewport(466, 678, duoClosed)).toEqual({ x: 0, y: 0, width: 382, height: 678 });
  });

  it('gives the same pane whatever order the regions arrive in', () => {
    const expected = { x: 0, y: 0, width: 382, height: 678 };
    expect(getUsableViewport(466, 678, [...duoClosed].reverse())).toEqual(expected);
    expect(getUsableViewport(466, 678, [duoClosed[1], duoClosed[0]])).toEqual(expected);
  });

  it('keeps everything beside a full-height side cutout', () => {
    const pane = getUsableViewport(951, 669, [occlusion(869, 0, 82, 669)]);
    expect(pane).toEqual({ x: 0, y: 0, width: 869, height: 669 });
  });

  it('keeps the leading pane beside a vertical separating fold', () => {
    expect(getUsableViewport(800, 600, [division(396, 0, 8, 600)]))
      .toEqual({ x: 0, y: 0, width: 388, height: 600 });
  });

  it('keeps the upper pane above a horizontal separating fold', () => {
    expect(getUsableViewport(600, 800, [division(0, 396, 600, 8)]))
      .toEqual({ x: 0, y: 0, width: 600, height: 388 });
  });

  it('ignores an occlusion that only touches the edge of the pane', () => {
    expect(getUsableViewport(400, 800, [occlusion(400, 0, 40, 800)]))
      .toEqual({ x: 0, y: 0, width: 400, height: 800 });
  });

  it('falls back to the full window when a region covers everything', () => {
    expect(getUsableViewport(400, 800, [occlusion(0, 0, 400, 800)]))
      .toEqual({ x: 0, y: 0, width: 400, height: 800 });
  });
});

describe('getAdaptiveResponsiveValues on iPhone Duo', () => {
  it('stays single column on the closed pane', () => {
    expect(getAdaptiveResponsiveValues(382, 678, 1).numColumns).toBe(1);
  });

  it('uses two columns on the open screen in both orientations', () => {
    expect(getAdaptiveResponsiveValues(669, 951, 1).numColumns).toBe(2);
    expect(getAdaptiveResponsiveValues(951, 669, 1).numColumns).toBe(2);
  });
});

describe('getAdaptiveResponsiveValues reading scale', () => {
  it('defaults to 1 and widens the minimum column when the app reads larger', () => {
    expect(getAdaptiveResponsiveValues(620, 900, 1).numColumns).toBe(2);
    expect(getAdaptiveResponsiveValues(620, 900, 1, 1).numColumns).toBe(2);
    expect(getAdaptiveResponsiveValues(620, 900, 1, 1.1).numColumns).toBe(1);
  });
});
