import { VALUATION_ZONES } from './valuation-v2';
import {
  BAND_LABEL_KEY, VALUATION_BAND_COLORS, ZONE_LEVEL_KEY, priceBand, rangePosition, valuationBandTint,
  valuationZoneColor, zoneBand, zoneWording,
} from './zone-palette';
import { UI_STRINGS_EN } from '../../ui/kit/styles';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return { r, g, b };
};

describe('valuation palette', () => {
  it('folds five zones into three bands and words them', () => {
    expect(VALUATION_ZONES.map(zoneBand)).toEqual(['below', 'below', 'within', 'above', 'above']);
    expect(zoneWording('deep_below')).toEqual({ band: 'below', labelKey: 'valuationPro.band.below', levelKey: 'valuationPro.level.deepBelow' });
    expect(zoneWording('far_above').labelKey).toBe(BAND_LABEL_KEY.above);
    for (const key of [...Object.values(BAND_LABEL_KEY), ...Object.values(ZONE_LEVEL_KEY)]) expect(UI_STRINGS_EN).toHaveProperty([key]);
  });

  it('blue / grey / orange, never red or green; light colours read as text on white', () => {
    for (const mode of ['light', 'dark'] as const) {
      const c = VALUATION_BAND_COLORS[mode];
      const below = hue(c.below); const above = hue(c.above); const within = hue(c.within);
      expect(below.b).toBeGreaterThan(below.r); // blue
      expect(above.r).toBeGreaterThan(above.b); // orange, not red: clear green part
      expect(above.g).toBeGreaterThan(above.b);
      expect(Math.max(within.r, within.g, within.b) - Math.min(within.r, within.g, within.b)).toBeLessThan(30); // grey
    }
    for (const color of Object.values(VALUATION_BAND_COLORS.light)) expect(contrast(color, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    for (const color of Object.values(VALUATION_BAND_COLORS.dark)) expect(contrast(color, '#15191f')).toBeGreaterThanOrEqual(4.5);
    expect(valuationZoneColor(null, false)).toBe(VALUATION_BAND_COLORS.light.within);
    expect(valuationZoneColor('below', true)).toBe(VALUATION_BAND_COLORS.dark.below);
    expect(valuationBandTint('above', false)).toBe(`${VALUATION_BAND_COLORS.light.above}29`);
  });

  it('places a price on the bar: range in the middle 60%, ends clamp, bad ranges are null', () => {
    expect(rangePosition(100, 100, 200)).toBeCloseTo(0.2);
    expect(rangePosition(200, 100, 200)).toBeCloseTo(0.8);
    expect(rangePosition(150, 100, 200)).toBeCloseTo(0.5);
    expect(rangePosition(10, 100, 200)).toBe(0);
    expect(rangePosition(900, 100, 200)).toBe(1);
    expect(rangePosition(150, 200, 100)).toBeNull();
    expect(rangePosition(Number.NaN, 100, 200)).toBeNull();
    expect(priceBand(99, 100, 200)).toBe('below');
    expect(priceBand(100, 100, 200)).toBe('within');
    expect(priceBand(201, 100, 200)).toBe('above');
  });
});
