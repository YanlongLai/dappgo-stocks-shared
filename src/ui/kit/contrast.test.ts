import { contrastRatio, mixColors, readableInk, withAlpha } from './contrast';

describe('contrast', () => {
  it('measures WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#ffffff', 'rgba(0,0,0,1)')).toBeNull();
  });

  it('keeps a colour that already reads and moves others only as far as needed', () => {
    expect(readableInk('#1a1d2e', '#ffffff')).toBe('#1a1d2e');
    const green = readableInk('#00a551', '#ffffff');
    expect(green).not.toBe('#00a551');
    expect(contrastRatio(green, '#ffffff')!).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(green, '#ffffff')!).toBeLessThan(5.5);
    expect(contrastRatio(readableInk('#4f5bd5', '#15191f'), '#15191f')!).toBeGreaterThanOrEqual(4.5);
    expect(readableInk('tomato', '#ffffff')).toBe('tomato');
  });

  it('mixes and fades', () => {
    expect(mixColors('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(withAlpha('#123456', 0.5)).toBe('#12345680');
    expect(withAlpha('red', 0.5)).toBe('red');
  });
});
