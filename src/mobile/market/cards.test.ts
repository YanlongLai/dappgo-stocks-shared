import { DEFAULT_CARD_FORMAT, dictionaryText, joinLine, keepLineEnd, messageText, stampMessage } from '../i18n/card-text';
import { headlineParts, headlineText } from './headline';
import { keyLevelMessage, keyLevelMove, KEY_LEVEL_KEYS, keyLevels } from './key-levels';
import { pickPage, pickPageCount, pickReason, PICKS_KEYS, readPicks, type StockPick } from './picks';

describe('card text', () => {
  const text = dictionaryText({ a: '{pct} / {absPct} / {price} / {date} / {ratio}' });

  it('formats params by name with the injected formats', () => {
    const message = { key: 'a', params: { pct: -4.12, absPct: 4, price: 616, date: '2026-12-04', ratio: 1.44 } };
    expect(messageText(message, text)).toBe('−4.1% / 4% / $616.00 / 12/4 / 1.4');
    const de = { ...DEFAULT_CARD_FORMAT, number: (n: number) => String(n).replace('.', ',') };
    expect(messageText({ key: 'a', params: { ratio: 1.5 } }, text, de)).toContain('/ 1,5');
  });

  it('zero has no sign, an unknown key comes back as itself, empty parts leave no separator', () => {
    expect(DEFAULT_CARD_FORMAT.percent(0.04, true)).toBe('0%');
    expect(text('missing')).toBe('missing');
    expect(joinLine(['x', null, '', undefined, 'y'])).toBe('x · y');
    expect(stampMessage({ date: '2026-12-14', state: 'pre' })).toEqual({ key: 'data.pre', params: { date: '2026-12-14' } });
  });
});

it('a headline keeps the word order of its language', () => {
  const slots = { word: { text: 'up', tone: 'up' as const }, link: { text: 'tech', link: true } };
  expect(headlineParts('Market {word}, {link} hot', slots)).toEqual([
    { text: 'Market ' }, { text: 'up', tone: 'up' }, { text: ', ' }, { text: 'tech', link: true }, { text: ' hot' },
  ]);
  expect(headlineText(headlineParts('{link}: {word}', slots))).toBe('tech: up');
  expect(headlineText(headlineParts('{word}{none}', slots))).toBe('up');
});

it('a ratio always has one decimal, with the decimal sign of the format', () => {
  const text = dictionaryText({ a: '{ratio}' });
  const say = (ratio: number, format = DEFAULT_CARD_FORMAT) => messageText({ key: 'a', params: { ratio } }, text, format);
  expect([say(2), say(1.96), say(1.44)]).toEqual(['2.0', '2.0', '1.4']);
  const de = { ...DEFAULT_CARD_FORMAT, number: (n: number, digits: number) => String(Number(n.toFixed(digits))).replace('.', ',') };
  expect([say(2, de), say(1.5, de)]).toEqual(['2,0', '1,5']);
});

it('keeps the end of a Chinese sentence together and nothing else', () => {
  expect(keepLineEnd('追蹤的股票多數走強，恐慌情緒變化不大').replace(/\u2060/g, '|')).toBe('追蹤的股票多數走強，恐慌情緒變|化|不|大');
  for (const same of ['Most stocks we track are strong', '大盤偏空', '追蹤的股票多數走強 71%']) expect(keepLineEnd(same)).toBe(same);
});

describe('key levels', () => {
  const bars = (n: number, close = 100) => Array.from({ length: n }, () => ({ close }));

  it('needs the whole window for each level', () => {
    expect(keyLevels(bars(1))).toBeNull();
    expect(keyLevels(bars(49))!.levels).toEqual([]);
    expect(keyLevels(bars(62))!.levels.map((l) => l.kind)).toEqual(['ma50']);
    expect(keyLevels(bars(63))!.levels.map((l) => l.kind)).toEqual(['high63', 'ma50']);
  });

  it('uses the intraday high of the last 63 days only', () => {
    const list = [{ close: 100, high: 114 }, ...bars(62), { close: 100, high: 105 }];
    expect(keyLevels(list)!.levels[0]).toMatchObject({ kind: 'high63', value: 105, distancePct: expect.closeTo(5), price: 'below' });
  });

  it('a level more than 15% away is not drawn', () => {
    expect(keyLevels(bars(70), { known: { high63: 115, ma50: 84.9 } })!.levels.map((l) => l.kind)).toEqual(['high63']);
    expect(keyLevels(bars(70), { known: { high63: 115.01, ma50: 85 } })!.levels.map((l) => l.kind)).toEqual(['ma50']);
  });

  it('says where the price is, highest level first', () => {
    const at = (high63: number, ma50: number) => keyLevels(bars(70), { known: { high63, ma50 } })!;
    expect(at(101, 98).summary).toBe('between');
    expect(at(103, 102).summary).toBe('below_both');
    expect(at(99, 98).summary).toBe('above_both');
    expect(at(100, 98).summary).toBeNull();
    expect(at(101, 104).levels.map((l) => l.kind)).toEqual(['ma50', 'high63']);
    expect(KEY_LEVEL_KEYS).toContain(keyLevelMessage(at(101, 98).levels[0]).key);
  });

  it('says how far the price must move', () => {
    const at = (high63: number, ma50: number) => keyLevels(bars(70), { known: { high63, ma50 } })!.levels.map(keyLevelMove);
    expect(at(112, 98)).toEqual([{ key: 'keyLevels.move.up', params: { absPct: expect.closeTo(12) } }, { key: 'keyLevels.move.down', params: { absPct: expect.closeTo(2) } }]);
    expect(at(100, 98)[0]).toEqual({ key: 'keyLevels.move.none' });
  });
  it('drops broken bars and cuts the line', () => {
    const model = keyLevels([...bars(30), { close: Number.NaN }, { close: -1 }, { close: 101 }])!;
    expect(model.price).toBe(101);
    expect(model.line).toHaveLength(22);
  });
});

describe('picks', () => {
  const item = (symbol: string, reason: object = { key: 'move', move_ratio: 1.44, volume_ratio: 0.51, market_cap_rank: 10 }, change: unknown = -8.19) => ({ symbol, sector: 'Technology', change_pct: change, reason, session_date: '2026-12-04' });
  const block = (over: object = {}) => ({ picks: { schema_version: 1, session_date: '2026-12-04', items: [item('AVGO')], more: [], ...over } });

  it('reads the documented block', () => {
    expect(readPicks(block())).toEqual({
      sessionDate: '2026-12-04', more: [],
      items: [{ symbol: 'AVGO', sector: 'Technology', changePct: -8.19, reason: 'move', moveRatio: 1.44, volumeRatio: 0.51, marketCapRank: 10, sessionDate: '2026-12-04' }],
    });
  });

  it('is null for data without it, a newer shape, or nothing usable', () => {
    for (const data of [null, {}, { picks: [] }, { picks: 'x' }, block({ schema_version: 2 }), block({ session_date: null }), block({ items: [] }), block({ items: [null, { symbol: 3 }] })]) {
      expect(readPicks(data as never)).toBeNull();
    }
  });

  it('drops duplicates and caps both lists', () => {
    const many = Array.from({ length: 12 }, (_, i) => item(`S${i}`));
    const picks = readPicks(block({ items: [item('A'), item('A'), ...many], more: [item('A'), ...many.map((m) => ({ ...m, symbol: `M${m.symbol}` }))] }))!;
    expect(picks.items.map((x) => x.symbol)).toEqual(['A', 'S0', 'S1', 'S2']);
    expect(picks.more).toHaveLength(8);
    expect(picks.more.some((x) => x.symbol === 'A')).toBe(false);
  });

  it('a reason only uses numbers that are there', () => {
    const why = (reason: object, change: unknown = 2) => pickReason(readPicks(block({ items: [item('A', reason, change)] }))!.items[0]);
    expect(why({ key: 'move', move_ratio: 1.5 })).toEqual({ key: 'picks.reason.moveUp', params: { ratio: 1.5 } });
    expect(why({ key: 'move', move_ratio: 2.4 }, -2).key).toBe('picks.reason.moveDown');
    // 「平常波動的 1 倍」 says nothing: below 1.5 the sentence has no number.
    expect(why({ key: 'move', move_ratio: 1.04 })).toEqual({ key: 'picks.reason.largerRise' });
    expect(why({ key: 'move', move_ratio: 1.49 }, -2)).toEqual({ key: 'picks.reason.largerFall' });
    expect(why({ key: 'move', move_ratio: null, market_cap_rank: 3 })).toEqual({ key: 'picks.reason.largest', params: { rank: 3 } });
    expect(why({ key: 'move', move_ratio: 1.4 }, 'x').key).toBe('picks.reason.large');
    expect(why({ key: 'volume', volume_ratio: 1.8 })).toEqual({ key: 'picks.reason.volume', params: { ratio: 1.8 } });
    expect(why({ key: 'brand_new', market_cap_rank: 2 }).key).toBe('picks.reason.largest');
    expect(PICKS_KEYS).toEqual(expect.arrayContaining(['picks.reason.moveUp', 'picks.reason.moveDown', 'picks.reason.volume', 'picks.reason.largest', 'picks.reason.large']));
  });

  it('goes through the sets and starts again', () => {
    const pick = (symbol: string) => ({ symbol }) as StockPick;
    const picks = { sessionDate: 'd', items: ['a', 'b', 'c', 'd'].map(pick), more: ['e', 'f', 'g', 'h', 'i'].map(pick) };
    expect(pickPageCount(picks)).toBe(3);
    expect([0, 1, 2, 3].map((n) => pickPage(picks, n).map((x) => x.symbol).join(''))).toEqual(['abcd', 'efgh', 'i', 'abcd']);
  });
});
