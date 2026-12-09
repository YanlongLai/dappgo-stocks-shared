import { latestTurn } from './turn';

const flat = (n: number, value = 100) => Array.from({ length: n }, () => value);

describe('latestTurn', () => {
  it('reports a cross above the average once it has held three days', () => {
    const below = [...flat(20), 95, 95, 95, 95];
    expect(latestTurn([...below, 110])).toBeNull();
    expect(latestTurn([...below, 110, 110])).toBeNull();
    expect(latestTurn([...below, 110, 110, 110])).toEqual({ direction: 'up', daysAgo: 2 });
    expect(latestTurn([...below, 110, 110, 110, 111, 112])).toEqual({ direction: 'up', daysAgo: 4 });
  });

  it('reports a fall below the average the same way', () => {
    const above = [...flat(20), 105, 105, 105, 105];
    expect(latestTurn([...above, 90, 90, 90])).toEqual({ direction: 'down', daysAgo: 2 });
  });

  it('does not call where the series starts a turn', () => {
    expect(latestTurn([...flat(20), 105, 105, 105, 105, 105])).toBeNull();
  });

  it('drops a turn once the close is back on the other side', () => {
    const turned = [...flat(20), 95, 95, 95, 95, 110, 110, 110];
    expect(latestTurn(turned)?.direction).toBe('up');
    expect(latestTurn([...turned, 60])).toBeNull();
  });

  it('forgets a turn after ten trading days', () => {
    const turned = [...flat(20), 95, 95, 95, 95, 110, 110, 110];
    expect(latestTurn([...turned, ...flat(8, 111)])).toEqual({ direction: 'up', daysAgo: 10 });
    expect(latestTurn([...turned, ...flat(9, 111)])).toBeNull();
    expect(latestTurn([...turned, ...flat(9, 111)], { recent: 30 })?.daysAgo).toBe(11);
  });

  it('ignores short or bad input', () => {
    expect(latestTurn(flat(22))).toBeNull();
    expect(latestTurn([])).toBeNull();
    expect(latestTurn([...flat(20), null, 95, 'x', 95, 95, 95, Number.NaN, 110, 110, 110])).toEqual({ direction: 'up', daysAgo: 2 });
  });
});
