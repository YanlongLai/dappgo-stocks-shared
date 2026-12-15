import React from 'react';
import { resetRewardUnlocksForTests } from './useRewardUnlock';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { CONDITION_FLIP_KEYS, conditionFlipRows } from '../../mobile/signals/condition-flip';
import { DATA_STAMP_KEYS, DEFAULT_CARD_FORMAT, dictionaryText } from '../../mobile/i18n/card-text';
import { headlineParts } from '../../mobile/market/headline';
import { KEY_LEVEL_KEYS, keyLevels } from '../../mobile/market/key-levels';
import { PICKS_KEYS, type StockPick, type StockPicks } from '../../mobile/market/picks';
import { VALUATION_CARD_KEYS, type ValuationCardState } from '../../mobile/valuation/card-state';
import { DAILY_PROGRESS_KEYS } from '../../mobile/guide/daily-streak';
import { accentFill, markColors, type MarkTone } from './card-parts';
import { ConclusionCard, CONCLUSION_KEYS, type ConclusionCardProps } from './ConclusionCard';
import { ConditionsFlip } from './ConditionsFlip';
import { contrastRatio } from './contrast';
import { CARD_ZH } from './gallery/card-strings';
import { invertedTheme } from './inverted-theme';
import { KeyLevels, labelTops } from './KeyLevels';
import { KIT_PALETTES } from './palettes';
import { PicksCard } from './PicksCard';
import { NOTIFICATION_CARD_KEYS, PERMISSION_SHEET_KEYS, REWARD_SHEET_KEYS } from './Sheets';
import { renderWithTheme } from './testing';
import { FALLBACK_THEME } from './theme';
import { ValuationConclusion, ValuationEntry } from './ValuationCards';

const text = dictionaryText(CARD_ZH);
const STAMP = { date: '2026-12-14', state: 'closed' } as const;
const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); jest.restoreAllMocks(); });
const settle = () => act(async () => { jest.runOnlyPendingTimers(); });
const shown = () => JSON.stringify(screen.toJSON());

it('every key the cards ask for has a sample sentence', () => {
  const keys = [...DATA_STAMP_KEYS, ...CONCLUSION_KEYS, ...KEY_LEVEL_KEYS, ...CONDITION_FLIP_KEYS, ...VALUATION_CARD_KEYS, ...PICKS_KEYS, ...DAILY_PROGRESS_KEYS, ...REWARD_SHEET_KEYS, ...PERMISSION_SHEET_KEYS, ...NOTIFICATION_CARD_KEYS];
  expect(keys.filter((key) => CARD_ZH[key] == null)).toEqual([]);
});

it('marks and buttons read at 4.5:1 in every palette, front and back', () => {
  for (const app of ['us', 'tw', 'options'] as const) {
    for (const isDark of [false, true]) {
      const theme = { ...FALLBACK_THEME, app, isDark, colors: KIT_PALETTES[app][isDark ? 'dark' : 'light'] };
      for (const t of [theme, invertedTheme(theme)]) {
        const button = accentFill(t.colors.accent);
        expect(contrastRatio(button.fill, button.label)).toBeGreaterThanOrEqual(4.5);
        for (const tone of ['up', 'down', 'warning', 'accent', 'muted', 'done'] satisfies MarkTone[]) {
          const { ink, fill } = markColors(tone, t);
          expect(contrastRatio(ink, fill)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  }
});

describe('ConclusionCard', () => {
  const onOpen = jest.fn();
  const request = jest.fn<boolean | Promise<boolean>, [unknown]>();
  const onRevealed = jest.fn();
  const onSubscribe = jest.fn();
  let ready = true;
  beforeEach(() => { resetRewardUnlocksForTests(); ready = true; [onOpen, onRevealed, onSubscribe].forEach((f) => f.mockClear()); request.mockReset().mockReturnValue(true); });
  const locked = { title: 'Why?', subtitle: '3 reasons', onOpen, lock: { reveal: { offersAd: () => ready, request, onRevealed }, contentKey: 'k', offer: { unlocks: 'reasons', duration: '30 s', until: 'all day' }, onSubscribe } };
  const card = (props: Partial<ConclusionCardProps> = {}) => <ConclusionCard {...({ kind: 'ai', title: 'Today', stamp: STAMP, headline: 'Calm', text, ...props } as ConclusionCardProps)} />;

  it('shows the date with its state, and a direction word without a score', async () => {
    renderWithTheme(card({ direction: 'up', note: 'trend' })); await settle();
    expect(screen.getByText('12/14 收盤 · trend')).toBeTruthy();
    expect(screen.getByTestId('conclusion-direction').props.accessibilityLabel).toBe('方向：偏多');
    expect(StyleSheet.flatten(screen.getByTestId('conclusion-direction-knob').props.style).left).toBe(`${(5 / 6) * 100}%`);
  });

  it('shows at most three points', async () => {
    renderWithTheme(card({ points: ['a', 'b', 'c', 'd'].map((t) => ({ kind: 'info' as const, text: `point ${t}` })) })); await settle();
    expect(screen.getAllByText(/^point /)).toHaveLength(3);
  });

  it('the headline is one link that reads as a sentence and is tall enough to hit', async () => {
    const onPressLink = jest.fn();
    renderWithTheme(card({ headline: headlineParts('{word}, but {link} is hot', { word: { text: 'Up', tone: 'up' }, link: { text: 'tech', link: true } }), onPressLink })); await settle();
    const link = screen.getByRole('link', { name: 'Up, but tech is hot' });
    expect(StyleSheet.flatten(link.props.style).minHeight).toBe(44);
    fireEvent.press(link);
    expect(onPressLink).toHaveBeenCalledTimes(1);
  });

  it('open analysis opens directly', async () => {
    renderWithTheme(card({ analysis: { ...locked, lock: null } })); await settle();
    fireEvent.press(screen.getByTestId('conclusion-analysis'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('看廣告解鎖')).toBeNull();
  });

  it('a ready ad is explained first; the ad starts only after the sheet is gone', async () => {
    renderWithTheme(card({ analysis: locked })); await settle();
    expect(screen.getByRole('button', { name: 'Why?, 3 reasons, 看廣告解鎖' })).toBeTruthy();
    fireEvent.press(screen.getByTestId('conclusion-analysis'));
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByText('30 s。看完後all day都能看。')).toBeTruthy();
    fireEvent.press(screen.getByTestId('conclusion-reward-watch'));
    expect(request).not.toHaveBeenCalled();
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toMatchObject({ optedIn: true });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onRevealed).toHaveBeenCalledTimes(1);
    // The sheet promised it until the app closes: leaving the page and coming back keeps it open.
    screen.unmount();
    renderWithTheme(card({ analysis: locked })); await settle();
    fireEvent.press(screen.getByTestId('conclusion-analysis'));
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('a cancelled ad opens nothing; closing the sheet asks for no ad', async () => {
    request.mockResolvedValue(false);
    renderWithTheme(card({ analysis: locked })); await settle();
    fireEvent.press(screen.getByTestId('conclusion-analysis'));
    fireEvent.press(screen.getByTestId('conclusion-reward-close'));
    await settle();
    expect(request).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('conclusion-analysis'));
    fireEvent.press(screen.getByTestId('conclusion-reward-watch'));
    await settle(); await settle();
    expect(request).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('without a ready ad it opens through the same module, with no sheet and no lock shown', async () => {
    ready = false;
    renderWithTheme(card({ analysis: locked })); await settle();
    expect(screen.queryByText('看廣告解鎖')).toBeNull();
    fireEvent.press(screen.getByTestId('conclusion-analysis'));
    expect(request.mock.calls[0][0]).toMatchObject({ optedIn: false });
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('the subscription is the way without ads', async () => {
    renderWithTheme(card({ analysis: locked })); await settle();
    fireEvent.press(screen.getByTestId('conclusion-analysis'));
    fireEvent.press(screen.getByTestId('conclusion-reward-subscribe'));
    await settle();
    expect(onSubscribe).toHaveBeenCalledTimes(1);
    expect(request).not.toHaveBeenCalled();
  });

  it('turns only when it has a back', async () => {
    const back = { title: 'Levels', content: null, labels: { showBack: 'Show levels', showFront: 'Back', hint: 'flip', hintBack: 'flip' } };
    const view = renderWithTheme(card()); await settle();
    expect(screen.queryByRole('button')).toBeNull();
    view.rerenderWithTheme(card({ back })); await settle();
    fireEvent.press(screen.getByRole('button', { name: 'Show levels' }));
    expect(screen.getByText('Levels')).toBeTruthy();
  });
});

describe('KeyLevels', () => {
  const model = (high63: number, ma50: number) => keyLevels(Array.from({ length: 70 }, () => ({ close: 100 })), { known: { high63, ma50 } })!;

  it('names each line with price and distance; a far one is not drawn', async () => {
    const view = renderWithTheme(<KeyLevels model={model(102, 97)} symbol="SPY" text={text} />); await settle();
    fireEvent(screen.getByTestId('key-levels-plot'), 'layout', { nativeEvent: { layout: { width: 300, height: 104 } } });
    expect(screen.getByTestId('key-levels-high63').props.accessibilityLabel).toBe('近 63 天高點, $102.00, 再漲 2% 才到. 站上就是近 3 個月新高');
    expect(screen.getByTestId('key-levels-line-ma50')).toBeTruthy();
    view.rerenderWithTheme(<KeyLevels model={model(130, 97)} symbol="SPY" text={text} />);
    expect(screen.queryByTestId('key-levels-high63')).toBeNull();
    expect(screen.queryByTestId('key-levels-line-high63')).toBeNull();
    view.rerenderWithTheme(<KeyLevels model={model(130, 70)} symbol="SPY" text={text} />);
    expect(screen.getByText(CARD_ZH['keyLevels.none'])).toBeTruthy();
    const short = keyLevels([{ close: 10 }, { close: 11 }])!;
    expect(short.none).toBe('short');
    view.rerenderWithTheme(<KeyLevels model={short} symbol="NEW" text={text} />);
    expect(screen.getByText(CARD_ZH['keyLevels.short'])).toBeTruthy();
  });

  it('never says support or resistance', () => {
    for (const key of KEY_LEVEL_KEYS) expect(CARD_ZH[key]).not.toMatch(/支撐|壓力|support|resistance/i);
  });

  it('price labels never overlap and stay in the plot', () => {
    expect(labelTops([50, 52], 16, 104)).toEqual([42, 58]);
    expect(labelTops([100, 102], 16, 104)).toEqual([72, 88]);
    expect(labelTops([2], 16, 104)).toEqual([0]);
  });
});

describe('ConditionsFlip', () => {
  const board = { asOfDate: null, evidenceAsOf: null, price: null, met: 2, adverseMet: 1, total: 3, invalidation: null, raw: { rel_strength_20d: 2.4, chips: { trust_streak: 4 } } };
  const item = (key: string, over: object) => ({ key, met: true, evidence: 'weak' as const, direction: null, adverse: false, ...over });
  const rows = conditionFlipRows({ ...board, conditions: [item('stronger_than_market', {}), item('trust_streak_3', { met: false, adverse: true, evidence: 'reverse', direction: 'down' }), item('earnings_soon', { met: false, evidence: 'untested' })] });

  it('front: groups with today’s number, and no count anywhere', async () => {
    renderWithTheme(<ConditionsFlip rows={rows} stamp={STAMP} text={text} />); await settle();
    expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(['條件', '趨勢', '籌碼', '提醒']);
    expect(screen.getByTestId('conditions-row-stronger_than_market').props.accessibilityLabel).toBe('比大盤強, 成立, 近 20 天 +2.4%');
    expect(screen.getByTestId('conditions-row-trust_streak_3').props.accessibilityLabel).toBe('投信連買 3 天以上, 成立，但回測偏不利, 連買 4 天');
    expect(shown()).not.toMatch(/[0-9]\s*\/\s*3|符合 \d/);
  });

  it('back: what it means and what the backtest found, with the direction', async () => {
    renderWithTheme(<ConditionsFlip rows={rows} stamp={STAMP} evidenceAsOf="2026-12-03" text={text} defaultFlipped />); await settle();
    expect(screen.getByTestId('conditions-why-trust_streak_3').props.accessibilityLabel).toBe('投信連買 3 天以上. 投信連續 3 天以上買超. 回測：結果相反 · 之後報酬較低');
    expect(screen.getByText('沒有回測')).toBeTruthy();
    expect(screen.getByText('引擎用歷史資料回測 · 截至 12/3')).toBeTruthy();
  });

  it('nothing to show without conditions', () => {
    renderWithTheme(<ConditionsFlip rows={[]} stamp={STAMP} text={text} />);
    expect(screen.toJSON()).toBeNull();
  });
});

describe('valuation cards', () => {
  const full: ValuationCardState = { kind: 'full', band: 'within', price: 182.4, low: 148, base: 175, high: 204, gapPct: 4.2 };
  const anchors = [{ id: 'pb', base: 176, weightPct: 60 }, { id: 'peers', base: 170, weightPct: 40 }];

  it('entry: one button for one stock', async () => {
    const onPress = jest.fn();
    renderWithTheme(<ValuationEntry state={full} onPress={onPress} text={text} />); await settle();
    fireEvent.press(screen.getByRole('button', { name: '估值：合理, 比中間值高 4%' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('entry: a list speaks each stock’s zone and leaves out stocks without one', async () => {
    renderWithTheme(<ValuationEntry title="V" stocks={[{ symbol: 'A', state: full }, { symbol: 'B', state: { kind: 'locked', band: 'above' } }, { symbol: 'C', state: { kind: 'low_confidence', reason: 'data' } }]} onPress={jest.fn()} text={text} />); await settle();
    expect(screen.getByRole('button', { name: 'V, A 合理, B 偏高' })).toBeTruthy();
    expect(screen.queryByText('C', hidden)).toBeNull();
  });

  it('a weight is a share: its own format, not the one of price changes', async () => {
    const format = { ...DEFAULT_CARD_FORMAT, percent: (v: number) => `${v.toFixed(1)}%`, share: (v: number) => `${Math.round(v)}%` };
    renderWithTheme(<ValuationConclusion state={full} stamp={STAMP} anchors={anchors} text={text} format={format} defaultFlipped />); await settle();
    expect(shown()).toContain('60%');
    expect(shown()).not.toContain('60.0%');
  });

  it('locked: the word, the trial and the plans, and no price', async () => {
    const [onStartTrial, onPlans] = [jest.fn(), jest.fn()];
    renderWithTheme(<><ValuationConclusion state={{ kind: 'locked', band: 'above' }} stamp={STAMP} anchors={anchors} lock={{ onStartTrial, onPlans }} text={text} /><ValuationEntry state={{ kind: 'locked', band: 'above' }} onPress={jest.fn()} text={text} /></>); await settle();
    expect(shown()).not.toMatch(/\$\d|中間值[高低]/);
    expect(screen.queryByTestId('valuation-conclusion-flip')).toBeNull();
    fireEvent.press(screen.getByTestId('valuation-conclusion-trial'));
    fireEvent.press(screen.getByTestId('valuation-conclusion-plans'));
    expect([onStartTrial, onPlans].map((f) => f.mock.calls.length)).toEqual([1, 1]);
  });

  it('low confidence and not applicable: a sentence, no meter', async () => {
    const view = renderWithTheme(<ValuationConclusion state={{ kind: 'low_confidence', reason: 'earnings' }} stamp={STAMP} text={text} />); await settle();
    expect(screen.getByText('獲利變動大，區間參考性低')).toBeTruthy();
    expect(screen.queryByTestId('valuation-conclusion-meter')).toBeNull();
    view.rerenderWithTheme(<ValuationConclusion state={{ kind: 'not_applicable', reason: 'loss' }} stamp={STAMP} text={text} />);
    expect(screen.getByText('不適用')).toBeTruthy();
    expect(screen.queryByTestId('valuation-conclusion-meter')).toBeNull();
  });

  it('full: the zone and gap, and the anchors of this stock on the back', async () => {
    renderWithTheme(<ValuationConclusion state={full} stamp={STAMP} anchors={anchors} text={text} />); await settle();
    expect(screen.getByTestId('valuation-conclusion-meter').props.accessibilityLabel).toBe('現在 $182.40，合理');
    fireEvent.press(screen.getByRole('button', { name: '翻面看區間怎麼算' }));
    expect(screen.getByTestId('valuation-conclusion-anchor-pb').props.accessibilityLabel).toBe('自己的股價淨值比歷史, $176.00. 過去的倍數 × 每股淨值 · 佔 60%');
    expect(screen.queryByTestId('valuation-conclusion-anchor-pe')).toBeNull();
  });
});

describe('PicksCard', () => {
  const pick = (symbol: string, changePct: number | null): StockPick => ({ symbol, changePct, sector: '', reason: 'move', moveRatio: 1.4, volumeRatio: null, marketCapRank: 3, sessionDate: '2026-12-14' });
  const picks: StockPicks = { sessionDate: '2026-12-14', items: [pick('A', 2), pick('B', -2), pick('C', null), pick('D', 1)], more: [pick('E', 1)] };
  const [onAdd, onUndo, onOpen] = [jest.fn(), jest.fn(), jest.fn()];
  beforeEach(() => [onAdd, onUndo, onOpen].forEach((f) => f.mockClear()));
  const card = (added: string[] = [], undo = true) => <PicksCard picks={picks} addedSymbols={new Set(added)} onAdd={onAdd} onUndo={undo ? onUndo : undefined} onOpen={onOpen} text={text} />;

  it('takes another title', () => {
    renderWithTheme(<PicksCard picks={picks} addedSymbols={new Set()} onAdd={onAdd} onOpen={onOpen} text={text} title="More" />);
    expect(screen.getByText('More')).toBeTruthy();
  });

  it('opens a stock and adds it as two separate buttons of at least 44', async () => {
    renderWithTheme(card()); await settle();
    fireEvent.press(screen.getByRole('button', { name: 'A, +2%, 漲幅比平常的一天大' }));
    expect(onOpen).toHaveBeenCalledWith('A');
    const add = screen.getByRole('button', { name: '把 A 加入自選' });
    expect(StyleSheet.flatten(add.props.style)).toMatchObject({ width: 44, height: 44 });
    fireEvent.press(add);
    expect(onAdd).toHaveBeenCalledWith(['A']);
  });

  it('adds only what is missing, and undo takes back only that', async () => {
    const view = renderWithTheme(card(['A'])); await settle();
    fireEvent.press(screen.getByText('加入 3 檔推薦'));
    expect(onAdd).toHaveBeenCalledWith(['B', 'C', 'D']);
    view.rerenderWithTheme(card(['A', 'B', 'C', 'D']));
    expect(screen.getByText('已加入 3 檔')).toBeTruthy();
    fireEvent.press(screen.getByTestId('picks-undo'));
    expect(onUndo).toHaveBeenCalledWith(['B', 'C', 'D']);
    expect(screen.queryByTestId('picks-undo')).toBeNull();
  });

  it('"not advice" stays in view whatever is added', async () => {
    const view = renderWithTheme(card()); await settle();
    for (const added of [['A'], ['A', 'B', 'C', 'D']]) {
      view.rerenderWithTheme(card(added, false));
      expect(screen.getByTestId('picks-advice').props.children).toContain('不是買賣建議');
    }
    expect(screen.queryByTestId('picks-add-all')).toBeNull();
  });

  it('shows the others and comes back', async () => {
    renderWithTheme(card()); await settle();
    fireEvent.press(screen.getByTestId('picks-others'));
    expect(screen.getByText('E')).toBeTruthy();
    expect(screen.queryByText('A')).toBeNull();
    fireEvent.press(screen.getByTestId('picks-others'));
    expect(screen.getByText('A')).toBeTruthy();
  });

  it('rises and falls in the app’s colours: red is a rise in Taiwan', async () => {
    renderWithTheme(card(), { app: 'tw', colors: KIT_PALETTES.tw.light }); await settle();
    expect(screen.getByText('+2%')).toHaveStyle({ color: KIT_PALETTES.tw.light.positive });
    expect(screen.getByText('−2%')).toHaveStyle({ color: KIT_PALETTES.tw.light.negative });
  });
});
