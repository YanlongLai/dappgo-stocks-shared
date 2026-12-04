import { favoritesLabels } from './labels';

const t = (key: string, values?: Record<string, string>) =>
  values ? `${key}(${Object.entries(values).map(([k, v]) => `${k}=${v}`).join(',')})` : key;
const fmt = {
  formatDate: (iso: string, o: Intl.DateTimeFormatOptions) => (o.hour ? `${iso}@time` : iso),
  formatNumber: (v: number, d: number) => v.toFixed(d),
  formatPrice: (v: number) => `$${v}`,
};
const zoneKey = {
  deep_below: 'zone.short.deepBelow',
  below: 'zone.short.below',
  within: 'zone.short.within',
  above: 'zone.short.above',
  far_above: 'zone.short.farAbove',
};

describe('favoritesLabels', () => {
  const l = favoritesLabels(t, fmt, zoneKey);

  it('names a signal change by the verdict labels', () => {
    expect(l.event({ kind: 'signal', symbol: 'AAPL', from: 'bullish', to: 'bearish' } as never, 'AAPL'))
      .toBe('favoritesRecord.event.signal(name=AAPL,from=verdict.buy,to=verdict.sell)');
  });

  it('names a valuation change by the zone short keys and keeps unknown values', () => {
    expect(l.event({ kind: 'valuation', symbol: 'X', from: 'below', to: 'odd' } as never, 'X'))
      .toBe('favoritesRecord.event.valuation(name=X,from=zone.short.below,to=odd)');
  });

  it('tags a big move with the signed percent', () => {
    expect(l.eventTag({ kind: 'bigMove', symbol: 'X', to: 4.26 } as never)).toBe('+4.3%');
    expect(l.eventTag({ kind: 'risk', symbol: 'X', to: 'attention' } as never)).toBe('favoritesRecord.tag.risk');
    expect(l.formatPct(-2)).toBe('-2.0%');
  });

  it('formats since-last-visit with date and time, and today without one', () => {
    expect(l.sinceLastVisit('2026-12-04')).toBe('favoritesRecord.since(at=2026-12-04@time)');
    expect(l.sinceLastVisit(null)).toBe('favoritesRecord.today');
    expect(l.formatDate('2026-12-04')).toBe('2026-12-04');
  });

  it('describes put/call heaviness and passes the price formatter through', () => {
    expect(l.pc('1.80', 'put')).toBe('favoritesRecord.pcHeavyRatio(ratio=1.80,side=favoritesRecord.pcHeavy.put)');
    expect(l.pc('0.90', null)).toBe('favoritesRecord.pc(ratio=0.90)');
    expect(l.formatPrice(12)).toBe('$12');
  });
});
