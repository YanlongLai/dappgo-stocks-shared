/** Gallery entries of the market indicators card, in a rising and a falling market. The strings show what an app provides. */
import React, { type ReactNode } from 'react';
import { View } from 'react-native';
import { FALLING_PULSE, RISING_PULSE } from '../../../mobile/__fixtures__/market-pulse';
import { marketPulseModel, readMarketPulse, type MarketPulseKey, type MarketPulseOptions, type PulseTranslate } from '../../../mobile/market/market-pulse';
import { MarketPulseCard } from '../MarketPulseCard';
import { useUITheme } from '../theme';

type Strings = Record<MarketPulseKey, string>;

export const MARKET_ZH: Strings = {
  'marketPulse.title': '市場指標', 'marketPulse.subtitle': '追蹤的 {count} 檔 · 小圖近 1 個月', 'marketPulse.showTrend': '點數字看走勢', 'marketPulse.showFront': '翻回',
  'marketPulse.today': '當天 {value}', 'marketPulse.chart': '{name}走勢：{from} {first}，{to} {last}',
  'marketPulse.percent': '{value}%', 'marketPulse.points': '{value} 點', 'marketPulse.score': '{value} 分',
  'marketPulse.head': '{breadth}，恐慌情緒{fear}',
  'marketPulse.head.breadth.most': '追蹤的股票多數走強', 'marketPulse.head.breadth.half': '追蹤的股票強弱各半', 'marketPulse.head.breadth.few': '追蹤的股票多數還沒轉強',
  'marketPulse.head.fear.rising': '升高', 'marketPulse.head.fear.falling': '降低', 'marketPulse.head.fear.highFalling': '仍高但回落',
  'marketPulse.head.fear.high': '仍高', 'marketPulse.head.fear.low': '仍低', 'marketPulse.head.fear.steady': '變化不大',
  'marketPulse.bench.name': 'S&P 500（{symbol}）', 'marketPulse.bench.tab': '大盤',
  'marketPulse.breadth.name': '站上 20 日線的股票', 'marketPulse.breadth.tab': '站上均線',
  'marketPulse.rising.name': '當天上漲的股票', 'marketPulse.rising.tab': '上漲家數',
  'marketPulse.fear.name': '恐慌情緒', 'marketPulse.fear.tab': '恐慌情緒',
  'marketPulse.rising.value': '{up} / {count} 檔上漲', 'marketPulse.fear.value': '{level} {score}',
  'marketPulse.level.calm': '平靜', 'marketPulse.level.normal': '普通', 'marketPulse.level.tense': '緊張', 'marketPulse.level.panic': '恐慌',
  'marketPulse.vsWeek': '比上週 {value}', 'marketPulse.vsAverage': '5 天平均 {value} 上漲',
  'marketPulse.bench.up': '走高', 'marketPulse.bench.same': '差不多', 'marketPulse.bench.down': '走低',
  'marketPulse.breadth.up': '變多', 'marketPulse.breadth.same': '差不多', 'marketPulse.breadth.down': '變少',
  'marketPulse.rising.up': '比平均多', 'marketPulse.rising.same': '差不多', 'marketPulse.rising.down': '比平均少',
  'marketPulse.fear.up': '升高', 'marketPulse.fear.same': '差不多', 'marketPulse.fear.down': '降低',
  'marketPulse.then.month': '上月', 'marketPulse.then.week': '上週', 'marketPulse.then.now': '現在',
  'marketPulse.then.average20': '20 天平均', 'marketPulse.then.average5': '5 天平均', 'marketPulse.then.day': '當天',
  'marketPulse.ref.start': '起點 0%', 'marketPulse.ref.half': '一半', 'marketPulse.ref.even': '一半上漲',
  'marketPulse.bench.say': '{since} 以來 {symbol} {change}。', 'marketPulse.bench.sayPair': '{since} 以來 {symbol} {change}、{second} {secondChange}，{compare}。',
  'marketPulse.bench.ahead': '科技股表現比大盤好', 'marketPulse.bench.behind': '科技股落後大盤', 'marketPulse.bench.equal': '兩者差不多',
  'marketPulse.breadth.say': '{share}的股票站上 20 天平均價，{change}。越高代表漲的不只少數幾檔。',
  'marketPulse.breadth.share.most': '超過一半', 'marketPulse.breadth.share.half': '剛好一半', 'marketPulse.breadth.share.few': '還不到一半',
  'marketPulse.breadth.change.up': '比上週多', 'marketPulse.breadth.change.same': '和上週差不多', 'marketPulse.breadth.change.down': '比上週少',
  'marketPulse.rising.say': '每天跳動很大，所以和 5 天平均比，不和單一天比。',
  'marketPulse.fear.say': '0 最平靜，100 最恐慌。由股價晃動、離高點多遠、轉弱和下跌的股票多寡算出。',
  'marketPulse.direction.up': '偏多', 'marketPulse.direction.neutral': '中性', 'marketPulse.direction.down': '偏空',
};

const MARKET_TW: Partial<Strings> = {
  'marketPulse.bench.name': '{symbol}', 'marketPulse.bench.ahead': '大型股表現比大盤好', 'marketPulse.bench.behind': '大型股落後大盤',
};

export const MARKET_DE: Strings = {
  'marketPulse.title': 'Marktindikatoren', 'marketPulse.subtitle': '{count} beobachtete Aktien · kleine Grafik: 1 Monat', 'marketPulse.showTrend': 'Wert antippen für den Verlauf', 'marketPulse.showFront': 'Zurückdrehen',
  'marketPulse.today': 'Tagesveränderung {value}', 'marketPulse.chart': '{name}: {first} am {from}, {last} am {to}',
  'marketPulse.percent': '{value} %', 'marketPulse.points': '{value} Punkte', 'marketPulse.score': '{value} Punkte',
  'marketPulse.head': '{breadth}, Angststimmung {fear}',
  'marketPulse.head.breadth.most': 'Die meisten beobachteten Aktien zeigen Stärke', 'marketPulse.head.breadth.half': 'Die beobachteten Aktien sind geteilt', 'marketPulse.head.breadth.few': 'Die meisten beobachteten Aktien sind noch schwach',
  'marketPulse.head.fear.rising': 'steigt', 'marketPulse.head.fear.falling': 'sinkt', 'marketPulse.head.fear.highFalling': 'noch hoch, aber rückläufig',
  'marketPulse.head.fear.high': 'weiterhin hoch', 'marketPulse.head.fear.low': 'weiterhin niedrig', 'marketPulse.head.fear.steady': 'kaum verändert',
  'marketPulse.bench.name': 'S&P 500 ({symbol})', 'marketPulse.bench.tab': 'Gesamtmarkt',
  'marketPulse.breadth.name': 'Aktien über der 20-Tage-Linie', 'marketPulse.breadth.tab': 'Über Durchschnitt',
  'marketPulse.rising.name': 'Gestiegene Aktien am Handelstag', 'marketPulse.rising.tab': 'Gestiegene Aktien',
  'marketPulse.fear.name': 'Angststimmung', 'marketPulse.fear.tab': 'Angststimmung',
  'marketPulse.rising.value': '{up} von {count} gestiegen', 'marketPulse.fear.value': '{level} {score}',
  'marketPulse.level.calm': 'Ruhig', 'marketPulse.level.normal': 'Normal', 'marketPulse.level.tense': 'Angespannt', 'marketPulse.level.panic': 'Panik',
  'marketPulse.vsWeek': 'ggü. Vorwoche {value}', 'marketPulse.vsAverage': '5-Tage-Durchschnitt: {value} gestiegen',
  'marketPulse.bench.up': 'Gestiegen', 'marketPulse.bench.same': 'Kaum verändert', 'marketPulse.bench.down': 'Gefallen',
  'marketPulse.breadth.up': 'Mehr als zuvor', 'marketPulse.breadth.same': 'Kaum verändert', 'marketPulse.breadth.down': 'Weniger als zuvor',
  'marketPulse.rising.up': 'Über dem Schnitt', 'marketPulse.rising.same': 'Kaum verändert', 'marketPulse.rising.down': 'Unter dem Schnitt',
  'marketPulse.fear.up': 'Gestiegen', 'marketPulse.fear.same': 'Kaum verändert', 'marketPulse.fear.down': 'Gesunken',
  'marketPulse.then.month': 'Vormonat', 'marketPulse.then.week': 'Vorwoche', 'marketPulse.then.now': 'Aktuell',
  'marketPulse.then.average20': 'Ø 20 Tage', 'marketPulse.then.average5': 'Ø 5 Tage', 'marketPulse.then.day': 'Handelstag',
  'marketPulse.ref.start': 'Ausgangswert 0 %', 'marketPulse.ref.half': 'Hälfte', 'marketPulse.ref.even': 'Hälfte gestiegen',
  'marketPulse.bench.say': 'Seit {since}: {symbol} {change}.', 'marketPulse.bench.sayPair': 'Seit {since}: {symbol} {change}, {second} {secondChange}. {compare}.',
  'marketPulse.bench.ahead': 'Technologiewerte liefen besser als der Gesamtmarkt', 'marketPulse.bench.behind': 'Technologiewerte blieben hinter dem Gesamtmarkt zurück', 'marketPulse.bench.equal': 'Beide liefen etwa gleich',
  'marketPulse.breadth.say': '{share} der Aktien liegt über dem 20-Tage-Durchschnitt, {change}. Je höher der Wert, desto breiter ist der Anstieg.',
  'marketPulse.breadth.share.most': 'Mehr als die Hälfte', 'marketPulse.breadth.share.half': 'Genau die Hälfte', 'marketPulse.breadth.share.few': 'Weniger als die Hälfte',
  'marketPulse.breadth.change.up': 'mehr als in der Vorwoche', 'marketPulse.breadth.change.same': 'ähnlich wie in der Vorwoche', 'marketPulse.breadth.change.down': 'weniger als in der Vorwoche',
  'marketPulse.rising.say': 'Der Wert schwankt täglich stark. Deshalb wird er mit dem 5-Tage-Durchschnitt verglichen, nicht mit einem einzelnen Tag.',
  'marketPulse.fear.say': '0 ist am ruhigsten, 100 ist Panik. Berechnet aus Kursschwankungen, Abstand zum Hoch sowie schwachen und fallenden Aktien.',
  'marketPulse.direction.up': 'Aufwärtstrend', 'marketPulse.direction.neutral': 'Neutral', 'marketPulse.direction.down': 'Abwärtstrend',
};

export const translate = (strings: Partial<Strings>): PulseTranslate => (key, values = {}) =>
  (strings[key as MarketPulseKey] ?? key).replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);

const grouped: NonNullable<MarketPulseOptions['formatNumber']> = (v, o) => v.toLocaleString('en-US', o);
const german: NonNullable<MarketPulseOptions['formatNumber']> = (v, o) => v.toLocaleString('de-DE', o);
const TW_NAMES: Record<string, string> = { '^TWII': '加權指數', '0050': '0050' };

/** The same sessions with Taiwan's benchmark pair and index-sized numbers. */
function taiwan(pulse: typeof RISING_PULSE | typeof FALLING_PULSE) {
  const scale = (by: number) => (v: number) => Math.round(v * by * 100) / 100;
  return { ...pulse, benchmark: { symbol: '^TWII' }, second: { symbol: '0050' }, series: { ...pulse.series, bench: pulse.series.bench.map(scale(42)), second: pulse.series.second.map(scale(0.11)) } };
}

export function MarketSamples({ lang = 'zh', label }: { lang?: 'zh' | 'de'; label: (text: string) => ReactNode }) {
  const { app } = useUITheme();
  const tw = app === 'tw';
  const t = translate(lang === 'de' ? { ...MARKET_DE, ...(tw && { 'marketPulse.bench.name': '{symbol}' }) } : tw ? { ...MARKET_ZH, ...MARKET_TW } : MARKET_ZH);
  const options: MarketPulseOptions = {
    formatNumber: lang === 'de' ? german : grouped, symbolLabel: (x) => (tw ? (lang === 'de' && x === '^TWII' ? 'TAIEX' : TW_NAMES[x] ?? x) : x),
    ...(lang === 'de' && { formatDate: (d: string) => `${d.slice(8)}.${d.slice(5, 7)}.` }),
  };
  const model = (pulse: typeof RISING_PULSE | typeof FALLING_PULSE) => marketPulseModel(readMarketPulse(tw ? taiwan(pulse) : pulse), options);
  const rising = model(RISING_PULSE);
  const falling = model(FALLING_PULSE);
  const [up, down] = lang === 'de' ? ['14.12. Börsenschluss', '24.11. Börsenschluss'] : ['12/14 收盤', '11/24 收盤'];
  const ids = ['bench', 'breadth', 'rising', 'fear'];
  return (
    <View>
      {label('MarketPulseCard · 上漲的市場（點一格看走勢）')}
      <MarketPulseCard model={rising} sessionText={up} t={t} />
      {ids.map((id) => <MarketPulseCard key={id} model={rising} sessionText={up} t={t} defaultTileId={id} defaultFlipped />)}
      {label('MarketPulseCard · 下跌的市場')}
      <MarketPulseCard model={falling} sessionText={down} t={t} />
      {ids.map((id) => <MarketPulseCard key={id} model={falling} sessionText={down} t={t} defaultTileId={id} defaultFlipped />)}
      {lang === 'zh' ? <GermanSample label={label} /> : null}
    </View>
  );
}

/** The longest language at the normal text size. */
function GermanSample({ label }: { label: (text: string) => ReactNode }) {
  const t = translate(MARKET_DE);
  const model = marketPulseModel(readMarketPulse(FALLING_PULSE), { formatNumber: german });
  return (
    <>
      {label('MarketPulseCard · Deutsch')}
      <MarketPulseCard model={model} sessionText="24.11. Börsenschluss" t={t} />
      <MarketPulseCard model={model} sessionText="24.11. Börsenschluss" t={t} defaultTileId="fear" defaultFlipped />
    </>
  );
}
