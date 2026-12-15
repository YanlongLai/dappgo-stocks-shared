/** Gallery entries of the 2.1.0 content cards. Illustrative numbers. */
import React, { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { dictionaryText, type CardText, type DataStamp } from '../../../mobile/i18n/card-text';
import { headlineParts } from '../../../mobile/market/headline';
import { keyLevels } from '../../../mobile/market/key-levels';
import { readPicks } from '../../../mobile/market/picks';
import { conditionFlipRows } from '../../../mobile/signals/condition-flip';
import { readConditionBoard } from '../../../mobile/signals/condition-board';
import type { ValuationCardState } from '../../../mobile/valuation/card-state';
import { CardButton } from '../card-parts';
import { ConclusionCard, type ConclusionCardProps } from '../ConclusionCard';
import { ConditionsFlip } from '../ConditionsFlip';
import { DailyProgressCard, type DailyProgressStep } from '../DailyProgress';
import { KeyLevels } from '../KeyLevels';
import { PicksCard } from '../PicksCard';
import { PermissionSheet, RewardSheet } from '../Sheets';
import { Toast } from '../StatusNotices';
import { ValuationConclusion, ValuationEntry } from '../ValuationCards';
import { CARD_DE, CARD_ZH } from './card-strings';

const ZH = {
  title: '今日結論', note: '看趨勢、上漲範圍、波動', headline: '大盤{word}，但{link}短線過熱', word: '偏多', link: '科技股', down: '大盤{word}，先看風險', downWord: '偏空',
  p1: '追蹤的 30 檔有 71% 站上 20 日線', p2: '半導體 RSI 達 74，短線過熱', p3: '週三晚上 CPI 公布，波動可能放大', why: '為什麼偏多？', sub: '還有 3 個原因 · 1 個風險', full: '看完整分析',
  levels: '關鍵價位', levelsSub: '現價離兩條線多遠', show: '翻面看關鍵價位', back: '翻回結論', hintBack: '翻回', stock: '趨勢{word}，距近期高點 3%', stockWord: '向上', chips: ['估值合理', '財報 72 天後'],
  duration: '約 15–30 秒', until: '今天整天', unlocks: '3 個原因 · 1 個風險 · 關鍵價位', entry: '估值', entrySub: '你的自選今天在哪一區', reason: '獲利成長撐住了股價，看價格有沒有跟著獲利走。',
  s1: '看今日結論', s2: '自選有 2 檔有變化', s2d: '漲跌、成交量或估值和昨天不同', s3: '學一招：看估值', s3d: '一眼看出偏高還是偏低 · 第 3/5 課', lesson: '50 日線怎麼看', added: '已加入 4 檔', undo: '復原',
  notif: 'NVDA 站上 50 日線', notifBody: '估值在合理區，離近期高點 $188 剩 3%。', f1: '每日重點', f1v: '開盤前 1 則', f2: '我的自選變化', f2v: '每檔每天最多 1 則',
};
const DE: typeof ZH = {
  title: 'Zusammenfassung des heutigen Börsentages', note: 'Trend, Breite und Schwankung', headline: 'Gesamtmarkt im {word}, aber {link} kurzfristig überhitzt', word: 'Aufwärtstrend', link: 'Technologiewerte', down: 'Gesamtmarkt im {word}, zuerst auf Risiken achten', downWord: 'Abwärtstrend',
  p1: '71 % der 30 beobachteten Aktien liegen über der 20-Tage-Linie', p2: 'Halbleiterwerte mit RSI 74 kurzfristig überhitzt', p3: 'Am Mittwochabend werden die Verbraucherpreise veröffentlicht', why: 'Warum ein Aufwärtstrend?', sub: 'Noch 3 Gründe und 1 Risiko', full: 'Vollständige Analyse ansehen',
  levels: 'Wichtige Kursmarken', levelsSub: 'Abstand des Kurses zu beiden Linien', show: 'Umdrehen: wichtige Kursmarken', back: 'Zurück zur Zusammenfassung', hintBack: 'Zurückdrehen', stock: 'Trend {word}, 3 % unter dem letzten Höchststand', stockWord: 'aufwärts', chips: ['Bewertung angemessen', 'Quartalszahlen in 72 Tagen'],
  duration: 'Etwa 15–30 Sekunden', until: 'den ganzen Tag', unlocks: '3 Gründe, 1 Risiko, wichtige Kursmarken', entry: 'Bewertung', entrySub: 'Wo Ihre Beobachtungsliste heute steht', reason: 'Das Gewinnwachstum hat den Kurs getragen.',
  s1: 'Zusammenfassung des Tages lesen', s2: '2 Aktien Ihrer Beobachtungsliste haben sich verändert', s2d: 'Kurs, Volumen oder Bewertung anders als gestern', s3: 'Etwas lernen: Bewertung lesen', s3d: 'Lektion 3 von 5', lesson: 'Die 50-Tage-Linie lesen', added: '4 Aktien hinzugefügt', undo: 'Rückgängig',
  notif: 'NVDA über der 50-Tage-Linie', notifBody: 'Bewertung angemessen, 3 % unter dem letzten Höchststand.', f1: 'Tägliche Zusammenfassung', f1v: 'Eine vor Börsenbeginn', f2: 'Änderungen der Beobachtungsliste', f2v: 'Höchstens eine pro Aktie und Tag',
};

const STAMP: DataStamp = { date: '2026-12-14', state: 'closed' };
const bars = Array.from({ length: 70 }, (_, i) => ({ close: Number((598 + i * 0.2 + Math.sin(i / 2.1) * 4 + Math.sin(i / 5) * 3).toFixed(2)) }));
const LEVELS = keyLevels(bars, { known: { high63: 619.4 } })!;
const PICKS = readPicks({ picks: {
  schema_version: 1, session_date: '2026-12-14',
  items: [
    { symbol: 'AMD', sector: 'Technology', change_pct: 3.4, reason: { key: 'volume', move_ratio: 0.9, volume_ratio: 1.8, market_cap_rank: 18 } },
    { symbol: 'AVGO', sector: 'Technology', change_pct: -8.19, reason: { key: 'move', move_ratio: 1.44, volume_ratio: 0.51, market_cap_rank: 10 } },
    { symbol: 'META', sector: 'Communication', change_pct: 2.6, reason: { key: 'move', move_ratio: 1.2, market_cap_rank: 7 } },
    { symbol: 'COST', sector: 'Consumer', change_pct: -0.2, reason: { key: 'largest', move_ratio: 0.1, market_cap_rank: 16 } },
  ],
  more: [{ symbol: 'LLY', sector: 'Health', change_pct: 0.4, reason: { key: 'largest', market_cap_rank: 12 } }, { symbol: 'JPM', sector: 'Financials', change_pct: -0.6, reason: { key: 'largest', market_cap_rank: 13 } }],
} })!;
const KEYS = ['trend_up', 'stronger_than_market', 'volume_confirms', 'trust_streak_3', 'margin_rising', 'earnings_soon'] as const;
const CONDITIONS = conditionFlipRows(readConditionBoard({ signal_board: { schema_version: 1, as_of_date: '2026-12-14', tickers: { X: {
  price: 182.4, trend: { volume_ratio: 0.8 }, rel_strength_20d: 2.4, days_to_earnings: 72, chips: { trust_streak: 4, margin_chg_5d_pct: 1.2 },
  checklist: { items: [
    { key: 'trend_up', met: true, evidence: 'no_evidence' }, { key: 'stronger_than_market', met: true, evidence: 'weak', direction: 'up' }, { key: 'volume_confirms', met: false, evidence: 'weak', direction: 'up' },
    { key: 'trust_streak_3', met: true, evidence: 'reverse', direction: 'down' }, { key: 'margin_rising', met: false, evidence: 'edge', direction: 'down' }, { key: 'earnings_soon', met: false, evidence: 'untested' },
  ] },
} } } }, 'X', KEYS), null, { vsAveragePct: 4.1 });
const FULL: Extract<ValuationCardState, { kind: 'full' }> = { kind: 'full', band: 'within', price: 182.4, low: 148, base: 175, high: 204, gapPct: 4.2 };
const ANCHORS = [{ id: 'pe', base: 176, weightPct: 50 }, { id: 'pfcf', base: 170, weightPct: 30 }, { id: 'peers', base: 175, weightPct: 20 }];
const noop = () => undefined;

export type GallerySheet = 'reward' | 'permission';

export function CardSamples({ lang = 'zh', label, sheet: openAtStart }: { lang?: 'zh' | 'de'; label: (text: string) => ReactNode; sheet?: GallerySheet }) {
  const x = lang === 'de' ? DE : ZH;
  const text: CardText = dictionaryText(lang === 'de' ? CARD_DE : CARD_ZH);
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const [slim, setSlim] = useState(false);
  const [sheet, setSheet] = useState<GallerySheet | null>(openAtStart ?? null);
  const offer = { duration: x.duration, until: x.until, unlocks: x.unlocks };
  const conclusion: ConclusionCardProps = {
    kind: 'ai', title: x.title, stamp: STAMP, note: x.note, text, direction: 'up', onPressLink: noop,
    headline: headlineParts(x.headline, { word: { text: x.word, tone: 'up' }, link: { text: x.link, link: true } }),
    points: [{ kind: 'up', text: x.p1 }, { kind: 'risk', text: x.p2 }, { kind: 'event', text: x.p3 }],
    analysis: { title: x.why, subtitle: x.sub, onOpen: noop, lock: { reveal: { offersAd: () => true, request: () => true }, contentKey: 'market', offer, onSubscribe: noop } },
    back: {
      title: x.levels, subtitle: x.levelsSub, content: <KeyLevels model={LEVELS} symbol="SPY" text={text} />,
      labels: { showBack: x.show, showFront: x.back, hint: x.show, hintBack: x.hintBack },
    },
  };
  const steps = (done: number): DailyProgressStep[] => [
    { id: 'a', title: x.s1, done: done > 0 }, { id: 'b', title: x.s2, detail: x.s2d, done: done > 1 }, { id: 'c', title: x.s3, detail: x.s3d, done: done > 2 },
  ];
  const add = (symbols: string[]) => setAdded((cur) => new Set([...cur, ...symbols]));
  const undo = (symbols: string[]) => setAdded((cur) => new Set([...cur].filter((k) => !symbols.includes(k))));
  return (
    <View>
      {label('ConclusionCard · KeyLevels')}
      <ConclusionCard {...conclusion} />
      <ConclusionCard {...conclusion} defaultFlipped />
      <ConclusionCard
        kind="ai" title={x.title} stamp={{ date: '2026-12-14', state: 'open' }} text={text} direction="down" rank={2}
        headline={headlineParts(x.down, { word: { text: x.downWord, tone: 'down' } })} points={[{ kind: 'risk', text: x.p2 }]}
        analysis={{ title: x.full, subtitle: x.sub, onOpen: noop }}
      />
      <ConclusionCard kind="ai" title="NVDA" stamp={STAMP} text={text} rank={4} headline={headlineParts(x.stock, { word: { text: x.stockWord, tone: 'up' } })} chips={x.chips} />

      {label('DailyProgressCard')}
      <DailyProgressCard steps={steps(1)} onOpenStep={noop} collapsed={slim} onCollapsedChange={setSlim} minutes={2} streak={{ run: 5, total: 9 }} text={text} />
      <DailyProgressCard steps={steps(3)} onOpenStep={noop} collapsed={false} onCollapsedChange={noop} nextLesson={x.lesson} streak={{ run: 0, total: 9 }} text={text} rank={4} />
      <DailyProgressCard steps={steps(2)} onOpenStep={noop} collapsed onCollapsedChange={noop} text={text} />
      <DailyProgressCard steps={steps(3)} onOpenStep={noop} collapsed onCollapsedChange={noop} text={text} />

      {label('PicksCard')}
      <PicksCard picks={PICKS} addedSymbols={added} onAdd={add} onUndo={undo} onOpen={noop} text={text} />
      <PicksCard picks={PICKS} addedSymbols={new Set(['AMD'])} onAdd={noop} onOpen={noop} text={text} rank={4} />

      {label('ValuationEntry')}
      <ValuationEntry text={text} onPress={noop} state={FULL} rank={2} />
      <ValuationEntry text={text} onPress={noop} state={{ kind: 'locked', band: 'above' }} />
      <ValuationEntry text={text} onPress={noop} state={{ kind: 'low_confidence', reason: 'earnings' }} />
      <ValuationEntry
        text={text} onPress={noop} title={x.entry} subtitle={x.entrySub}
        stocks={[{ symbol: 'NVDA', state: FULL }, { symbol: 'AAPL', state: { ...FULL, price: 191 } }, { symbol: 'AMD', state: { ...FULL, band: 'below', price: 130 } }, { symbol: 'TSLA', state: { kind: 'low_confidence', reason: 'earnings' } }]}
      />

      {label('ValuationConclusion')}
      <ValuationConclusion state={FULL} stamp={STAMP} anchors={ANCHORS} reason={x.reason} text={text} />
      <ValuationConclusion state={FULL} stamp={STAMP} anchors={ANCHORS} text={text} defaultFlipped rank={4} />
      <ValuationConclusion state={{ kind: 'locked', band: 'above' }} stamp={STAMP} lock={{ onStartTrial: noop, onPlans: noop }} text={text} rank={4} />
      <ValuationConclusion state={{ kind: 'low_confidence', reason: 'earnings' }} stamp={STAMP} text={text} rank={4} />
      <ValuationConclusion state={{ kind: 'not_applicable', reason: 'fund' }} stamp={STAMP} text={text} rank={4} />

      {label('ConditionsFlip')}
      <ConditionsFlip rows={CONDITIONS} stamp={STAMP} evidenceAsOf="2026-12-03" text={text} />
      <ConditionsFlip rows={CONDITIONS} stamp={STAMP} evidenceAsOf="2026-12-03" text={text} defaultFlipped />

      {label('RewardSheet · PermissionSheet · Toast')}
      <View style={{ gap: 8 }}>
        <CardButton label="RewardSheet" onPress={() => setSheet('reward')} />
        <CardButton label="PermissionSheet" onPress={() => setSheet('permission')} />
      </View>
      <View style={{ height: 84 }}><Toast visible label={x.added} action={{ label: x.undo, onPress: noop }} bottom={12} /></View>
      <RewardSheet visible={sheet === 'reward'} offer={offer} text={text} onClose={() => setSheet(null)} onWatch={noop} onSubscribe={noop} />
      <PermissionSheet
        visible={sheet === 'permission'} text={text} onClose={() => setSheet(null)} onEnable={noop}
        example={{ appName: 'DappGo US Stocks', title: x.notif, body: x.notifBody }} facts={[{ label: x.f1, value: x.f1v }, { label: x.f2, value: x.f2v }]}
      />
    </View>
  );
}
