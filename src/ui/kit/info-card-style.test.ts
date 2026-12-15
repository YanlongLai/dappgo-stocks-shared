import { contrastRatio } from './contrast';
import { GLOW_OPACITY, GLOW_SPREAD, GLOW_SPREAD_TOP, glowGeometry, iconTileColors, infoCardShadow, type CardRank } from './info-card-style';
import { KIT_PALETTES } from './palettes';

describe('InfoCard glow', () => {
  it('is 30 / 18 / 10 / 0 percent', () => {
    expect(GLOW_OPACITY).toEqual({ 1: 0.3, 2: 0.18, 3: 0.1, 4: 0 });
  });

  it('fades steadily to nothing inside its own box, so no edge can show', () => {
    for (const height of [80, 240, 900]) {
      const g = glowGeometry(343, height, 1);
      expect(g.width).toBe(343 + 2 * GLOW_SPREAD);
      expect(g.height).toBe(height + GLOW_SPREAD + GLOW_SPREAD_TOP);
      g.stops.slice(1).forEach((s, i) => expect(s.opacity).toBeLessThanOrEqual(g.stops[i].opacity));
      expect(g.stops[g.stops.length - 1].opacity).toBeCloseTo(0, 5);
      expect(g.stops[0].opacity).toBeLessThanOrEqual(0.3);
    }
    expect(glowGeometry(343, 900, 1).stops[0].opacity).toBeGreaterThan(0.25);
  });

  it('ends in the gap above the card, so it never tints the card before it', () => {
    expect(GLOW_SPREAD_TOP).toBeLessThanOrEqual(24);
  });
});

describe('InfoCard tile and shadow', () => {
  it('rank 1 is white glass, rank 4 grey, and every icon reads on its tile', () => {
    for (const app of ['options', 'us', 'tw'] as const) {
      for (const isDark of [false, true]) {
        const colors = KIT_PALETTES[app][isDark ? 'dark' : 'light'];
        for (const rank of [1, 2, 3, 4] as CardRank[]) {
          const tile = iconTileColors(colors, isDark, rank, false);
          expect(tile.border != null).toBe(rank === 1);
          for (const fill of [tile.from, tile.to]) expect(contrastRatio(tile.icon, fill)!).toBeGreaterThanOrEqual(4.4);
        }
      }
    }
    expect(iconTileColors(KIT_PALETTES.options.light, false, 1, false).from).toBe('#ffffff');
  });

  it('casts no shadow in dark mode', () => {
    expect(infoCardShadow(true, 'ios')).toEqual({});
    expect(infoCardShadow(false, 'android')).toEqual({ elevation: 2 });
  });
});
