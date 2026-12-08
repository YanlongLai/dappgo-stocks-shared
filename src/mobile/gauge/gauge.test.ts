import { gaugeAt, gaugeSegment, percentGauge, shareGauge, toneGauge, verdictGauge } from './gauge';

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
