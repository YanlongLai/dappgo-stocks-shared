import { priceBand } from '../../mobile/valuation/zone-palette';
import { contrastRatio } from './contrast';
import { KIT_PALETTES } from './palettes';
import { clampPosition, estimateTextWidth, labelLeft, meterColors, meterZone, placeMarks, tickLabelsFit, valuationMeterPosition } from './zone-meter';

describe('zone meter positions', () => {
  it('splits the bar in thirds', () => {
    expect([0, 0.33, 1 / 3, 0.5, 2 / 3, 0.67, 1].map(meterZone)).toEqual(['low', 'low', 'mid', 'mid', 'mid', 'high', 'high']);
    expect(clampPosition(1.4)).toBe(1);
    expect(clampPosition(NaN)).toBeNull();
  });

  it('puts a price in the zone its band says, range ends included', () => {
    const zone = { below: 'low', within: 'mid', above: 'high' } as const;
    for (const price of [100, 147.99, 148, 175, 204, 204.01, 500]) {
      expect(meterZone(valuationMeterPosition(price, 148, 204)!)).toBe(zone[priceBand(price, 148, 204)]);
    }
    expect(valuationMeterPosition(100, 204, 148)).toBeNull();
  });
});

describe('zone meter colours', () => {
  it('direction follows the rise / fall convention, valuation never does; text reads at 4.5:1', () => {
    const us = KIT_PALETTES.us.light;
    const tw = KIT_PALETTES.tw.light;
    expect(meterColors('direction', 'high', us).fill).toBe(us.positive);
    expect(meterColors('direction', 'high', tw).fill).toBe(tw.positive);
    for (const zone of ['low', 'mid', 'high'] as const) {
      expect(meterColors('valuation', zone, tw)).toEqual(meterColors('valuation', zone, us));
      for (const app of ['options', 'us', 'tw'] as const) for (const mode of ['light', 'dark'] as const) for (const kind of ['direction', 'valuation'] as const) {
        const c = KIT_PALETTES[app][mode];
        expect(contrastRatio(meterColors(kind, zone, c).ink, c.card)!).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('zone meter labels', () => {
  it('keeps labels inside the bar', () => {
    expect(labelLeft(0.5, 300, 60)).toBe(120);
    expect(labelLeft(0, 300, 60)).toBe(0);
    expect(labelLeft(1, 300, 60)).toBe(240);
    expect(labelLeft(1, 300, 60, 8)).toBe(248);
  });

  it('moves a colliding label up a lane and keeps input order in the result', () => {
    const { placed, lanes } = placeMarks([{ position: 0.62, width: 40 }, { position: 0.18, width: 40 }, { position: 0.56, width: 40 }], 300);
    expect(placed.map((p) => p.lane)).toEqual([1, 0, 0]);
    expect(lanes).toBe(2);
  });

  it('never overlaps, whatever the crowd', () => {
    const marks = [0.5, 0.5, 0.52, 0.9, 0.99, 1, 0].map((position) => ({ position, width: 70 }));
    const { placed } = placeMarks(marks, 300);
    placed.forEach((a, i) => placed.forEach((b, j) => {
      if (i < j && a.lane === b.lane) expect(Math.abs(a.left - b.left)).toBeGreaterThanOrEqual(74);
    }));
    placed.forEach((p) => { expect(p.left).toBeGreaterThanOrEqual(0); expect(p.left).toBeLessThanOrEqual(230); });
  });

  it('gives long words two lines under the bar', () => {
    expect(tickLabelsFit({ low: '偏低', mid: '合理', high: '偏高' }, 311, 13)).toBe(true);
    expect(tickLabelsFit({ low: 'Unterer Bereich', mid: 'Angemessen', high: 'Oberer Bereich' }, 311, 24)).toBe(false);
    expect(estimateTextWidth('現在', 10)).toBe(20);
  });
});
