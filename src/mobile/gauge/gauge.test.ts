import {
  gaugeAt, gaugeSegment, gaugeTrend, gaugeTrendArrows, percentGauge, shareAboveAverage, shareGauge, toneGauge, verdictGauge, verdictTrend,
} from './gauge';

describe('gauge model', () => {
  it('splits the scale into five equal segments', () => {
    expect([0, 0.19, 0.2, 0.39, 0.4, 0.59, 0.6, 0.79, 0.8, 1].map(gaugeSegment)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(gaugeSegment(-3)).toBe(0);
    expect(gaugeSegment(7)).toBe(4);
  });

  it('reads a position, clamped, with its tone', () => {
    expect(gaugeAt(0.34)).toEqual({ position: 0.34, segment: 1, tone: 'mild_negative' });
    expect(gaugeAt(1.4)).toEqual({ position: 1, segment: 4, tone: 'positive' });
    expect(gaugeAt(0.5)?.tone).toBe('neutral');
    expect(gaugeAt(null)).toBeNull();
    expect(gaugeAt(Number.NaN)).toBeNull();
  });

  it('reads shares and percentages', () => {
    expect(shareGauge(26, 44)?.segment).toBe(2);
    expect(shareGauge(35, 36)?.segment).toBe(4);
    expect(shareGauge(3, 36)?.segment).toBe(0);
    expect(shareGauge(1, 0)).toBeNull();
    expect(shareGauge(-1, 5)).toBeNull();
    expect(shareGauge(null, 5)).toBeNull();
    expect(percentGauge(34)?.segment).toBe(1);
    expect(percentGauge(69)?.segment).toBe(3);
    expect(percentGauge(undefined)).toBeNull();
  });

  it('puts a tone in the middle of its segment', () => {
    expect(toneGauge('negative')).toEqual({ position: 0.1, segment: 0, tone: 'negative' });
    expect(toneGauge('neutral')?.position).toBe(0.5);
    expect(toneGauge('positive')?.segment).toBe(4);
    expect(toneGauge(null)).toBeNull();
  });

  it('reads a signal verdict', () => {
    expect(['SELL', 'AVOID', 'WATCH', 'HOLD', 'BUY'].map((v) => verdictGauge(v)?.segment)).toEqual([0, 1, 2, 3, 4]);
    expect(verdictGauge('buy')?.tone).toBe('positive');
    expect(verdictGauge('UNKNOWN')).toBeNull();
    expect(verdictGauge(null)).toBeNull();
  });
});

describe('gauge trend', () => {
  it('is steady below the turn distance, moving at it, fast at twice it', () => {
    expect(gaugeTrend(0.35, 0.3)).toEqual({ from: 0.3, direction: 'steady', pace: 0 });
    expect(gaugeTrend(0.45, 0.3)).toEqual({ from: 0.3, direction: 'up', pace: 1 });
    expect(gaugeTrend(0.35, 0.63)).toEqual({ from: 0.63, direction: 'down', pace: 1 });
    expect(gaugeTrend(0.14, 0.69)).toEqual({ from: 0.69, direction: 'down', pace: 2 });
    expect(gaugeTrend(0.61, 0.11)?.pace).toBe(2);
    expect(gaugeTrend(1.5, -1)).toEqual({ from: 0, direction: 'up', pace: 2 });
    expect(gaugeTrend(0.5, null)).toBeNull();
    expect(gaugeTrend(Number.NaN, 0.5)).toBeNull();
    expect(gaugeTrend(0.5, 0.42, { turn: 0.05, fast: 0.5 })?.direction).toBe('up');
  });

  it('reads a verdict change by steps', () => {
    expect(verdictTrend('WATCH', 'HOLD')).toEqual({ from: 0.5, direction: 'up', pace: 1 });
    expect(verdictTrend('BUY', 'WATCH')).toEqual({ from: 0.9, direction: 'down', pace: 2 });
    expect(verdictTrend('HOLD', 'HOLD')).toBeNull();
    expect(verdictTrend(null, 'BUY')).toBeNull();
    expect(verdictTrend('BUY', 'nope')).toBeNull();
  });

  it('draws arrows along the scale', () => {
    expect(gaugeTrendArrows(gaugeTrend(0.45, 0.3))).toBe('›');
    expect(gaugeTrendArrows(gaugeTrend(0.9, 0.3))).toBe('››');
    expect(gaugeTrendArrows(gaugeTrend(0.3, 0.45))).toBe('‹');
    expect(gaugeTrendArrows(gaugeTrend(0.1, 0.8))).toBe('‹‹');
    expect(gaugeTrendArrows(gaugeTrend(0.3, 0.3))).toBe('');
    expect(gaugeTrendArrows(null)).toBe('');
  });
});

describe('shareAboveAverage', () => {
  const flat = Array.from({ length: 25 }, () => 10);
  const risingAtEnd = [...flat.slice(0, 24), 12];
  const fallingAtEnd = [...flat.slice(0, 24), 8];
  const risingEarlier = [...flat.slice(0, 19), 12, 10, 10, 10, 10, 10];

  it('counts stocks above their own 20-day average, today and days back', () => {
    expect(shareAboveAverage([risingAtEnd, fallingAtEnd, flat, risingAtEnd])).toBe(50);
    expect(shareAboveAverage([risingAtEnd, risingEarlier], 0)).toBe(50);
    expect(shareAboveAverage([risingAtEnd, risingEarlier], 5)).toBe(50);
    expect(shareAboveAverage([risingAtEnd, fallingAtEnd], 1)).toBe(0);
  });

  it('skips stocks with too little history and bad values', () => {
    expect(shareAboveAverage([[1, 2, 3], risingAtEnd])).toBe(100);
    expect(shareAboveAverage([[...flat.slice(0, 24), null, 12, 'x']])).toBe(100);
    expect(shareAboveAverage([[1, 2, 3]])).toBeNull();
    expect(shareAboveAverage([flat], 6)).toBeNull();
    expect(shareAboveAverage([flat], -1)).toBeNull();
    expect(shareAboveAverage([])).toBeNull();
  });
});
