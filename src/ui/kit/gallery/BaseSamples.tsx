/** Gallery entries of the 2.1.0 base components: InfoCard, TapRow, FlipCard, ZoneMeter, SettingsGroup. */
import React, { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { FlipCard, FlipHint } from '../FlipCard';
import { InfoCard } from '../InfoCard';
import { SettingsGroup, SettingsRow } from '../SettingsGroup';
import { TapRow } from '../TapRow';
import { useUITheme } from '../theme';
import { valuationMeterPosition } from '../zone-meter';
import { ZoneMeter } from '../ZoneMeter';

const ZH = {
  first: '先看', conclusion: '今日結論', conclusionSub: 'AI · 08:30 更新', headline: '大盤偏多，但科技股短線過熱', why: '為什麼偏多？', whySub: '完整分析',
  hint: '翻面看原因', hintBack: '翻回', reasons: ['追蹤的 30 檔有 71% 站上 20 日線', '恐慌情緒降到 22，市場比上週平靜', '半導體近 5 天漲 3.8%，是最強的產業'],
  dir: { low: '偏空', mid: '中性', high: '偏多' }, val: { low: '偏低', mid: '合理', high: '偏高' }, now: '現在 $182.40', valuation: '估值', valuationSub: '你的自選今天在哪裡',
  rows: '產業裡的股票', rowsSub: '依近 5 天漲跌', amd: '趨勢向上 · 估值偏低', nvda: '趨勢向上 · 估值合理', plain: '下次財報', plainValue: '2/24 公布',
  more: '更多', news: '新聞', newsValue: '12 則', notify: '通知', daily: '每日重點', dailySub: '開盤前 · 每天 1 則', changes: '我的自選變化', changesSub: '每檔每天最多 1 則',
  events: '重大市場事件', eventsSub: '先在系統設定開啟通知', display: '顯示', language: '語言', languageValue: '繁體中文', theme: '主題', themeValue: '跟隨系統', remove: '刪除我的資料',
};
const DE: typeof ZH = {
  first: 'Zuerst lesen', conclusion: 'Zusammenfassung des heutigen Börsentages', conclusionSub: 'KI · aktualisiert um 08:30 Uhr', headline: 'Gesamtmarkt freundlich, Technologiewerte kurzfristig überhitzt',
  why: 'Warum freundlich?', whySub: 'Vollständige Analyse', hint: 'Begründung ansehen', hintBack: 'Zurückdrehen',
  reasons: ['71 % der 30 beobachteten Aktien liegen über der 20-Tage-Linie', 'Die Angststimmung ist auf 22 gefallen', 'Halbleiterwerte: +3,8 % in 5 Tagen, stärkste Branche'],
  dir: { low: 'Abwärtstrend', mid: 'Neutral', high: 'Aufwärtstrend' }, val: { low: 'Unterer Bereich', mid: 'Angemessen', high: 'Oberer Bereich' }, now: 'Aktuell 182,40 $', valuation: 'Bewertung', valuationSub: 'Wo Ihre Beobachtungsliste heute steht',
  rows: 'Aktien dieser Branche', rowsSub: 'Nach Kursveränderung in 5 Tagen', amd: 'Aufwärtstrend · Bewertung niedrig', nvda: 'Aufwärtstrend · Bewertung angemessen', plain: 'Nächste Quartalszahlen', plainValue: 'Veröffentlichung am 24.02.',
  more: 'Weitere Informationen', news: 'Unternehmensnachrichten', newsValue: '12 Meldungen', notify: 'Benachrichtigungen', daily: 'Tägliche Zusammenfassung', dailySub: 'Vor Börsenbeginn · einmal täglich', changes: 'Änderungen der Beobachtungsliste', changesSub: 'Höchstens eine Meldung pro Aktie und Tag',
  events: 'Wichtige Marktereignisse', eventsSub: 'Zuerst in den Systemeinstellungen erlauben', display: 'Darstellung', language: 'Sprache', languageValue: 'Deutsch', theme: 'Farbschema', themeValue: 'Systemeinstellung', remove: 'Meine Daten löschen',
};

function Tag({ children }: { children: string }) {
  return (
    <View style={{ backgroundColor: '#3f4bc4', borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '700' }}>{children}</Text>
    </View>
  );
}

function Headline({ children }: { children: ReactNode }) {
  const { colors, readingScale } = useUITheme();
  return <Text style={{ fontSize: 19 * readingScale, fontWeight: '700', color: colors.textHeading, marginBottom: 12 }}>{children}</Text>;
}

/** Plain kit-themed text: shows that the back needs no special props. */
function Reasons({ items }: { items: string[] }) {
  return <>{items.map((text, i) => <TapRow key={text} divider={i > 0} title={text} />)}</>;
}

export function BaseSamples({ lang = 'zh', label }: { lang?: 'zh' | 'de'; label: (text: string) => ReactNode }) {
  const x = lang === 'de' ? DE : ZH;
  const [daily, setDaily] = useState(true);
  const [changes, setChanges] = useState(false);
  const noop = () => undefined;
  const flip = { showBack: x.hint, showFront: x.hintBack };
  const front = (
    <InfoCard kind="ai" title={x.conclusion} subtitle={x.conclusionSub} right={<Tag>{x.first}</Tag>}>
      <Headline>{x.headline}</Headline>
      <ZoneMeter kind="direction" position={0.82} bubble={x.dir.high} labels={x.dir} />
      <View style={{ alignItems: 'flex-end', marginTop: 12 }}><FlipHint label={x.hint} /></View>
    </InfoCard>
  );
  const back = (
    <InfoCard kind="conditions" title={x.why} subtitle={x.whySub} right={<FlipHint label={x.hintBack} />}>
      <Reasons items={x.reasons} />
      <ZoneMeter kind="direction" position={0.82} bubble={x.dir.high} labels={x.dir} />
    </InfoCard>
  );
  return (
    <View>
      {label('FlipCard · InfoCard rank 1（點一下翻面）')}
      <FlipCard rank={1} labels={flip} front={front} back={back} />
      <FlipCard rank={1} labels={flip} front={front} back={back} defaultFlipped />

      {label('InfoCard rank 2 / 3 / 4 · ZoneMeter marks')}
      <InfoCard rank={2} kind="valuation" title={x.valuation} subtitle={x.valuationSub}>
        <ZoneMeter
          kind="valuation" labels={x.val}
          marks={[
            { key: 'AMD', label: 'AMD', position: 0.18 }, { key: 'NVDA', label: 'NVDA', position: 0.56, highlight: true },
            { key: 'AAPL', label: 'AAPL', position: 0.62 }, { key: 'TSLA', label: 'TSLA', position: 0.97 },
          ]}
        />
      </InfoCard>
      <InfoCard rank={3} kind="valuation" title="NVDA">
        <View style={{ gap: 16 }}>
          <ZoneMeter kind="valuation" position={valuationMeterPosition(182.4, 148, 204) ?? 0} bubble={x.now} labels={x.val} />
          <ZoneMeter kind="valuation" position={0.04} bubble={x.val.low} labels={x.val} />
          <ZoneMeter kind="valuation" position={1} bubble={x.now} labels={x.val} />
        </View>
      </InfoCard>
      <InfoCard kind="marketDirection" title="ZoneMeter">
        <View style={{ gap: 16 }}>
          <ZoneMeter kind="direction" position={0.2} bubble={x.dir.low} labels={x.dir} />
          <ZoneMeter kind="direction" position={0.45} bubble={x.dir.mid} labels={x.dir} />
        </View>
      </InfoCard>

      {label('TapRow（有 › 才能點）')}
      <InfoCard kind="sectors" title={x.rows} subtitle={x.rowsSub}>
        <TapRow title="AMD" subtitle={x.amd} value="$168.90" valueSub="+3.4%" valueSubTone="positive" onPress={noop} />
        <TapRow divider title="NVDA" subtitle={x.nvda} value="$182.40" valueSub="−2.1%" valueSubTone="negative" onPress={noop} />
        <TapRow divider title={x.news} value={x.newsValue} valueTone="muted" onPress={noop} />
        <TapRow divider title={x.plain} value={x.plainValue} valueTone="muted" />
      </InfoCard>

      {label('SettingsGroup · SettingsRow')}
      <SettingsGroup title={x.notify}>
        <SettingsRow kind="switch" title={x.daily} subtitle={x.dailySub} value={daily} onValueChange={setDaily} />
        <SettingsRow kind="switch" title={x.changes} subtitle={x.changesSub} value={changes} onValueChange={setChanges} />
        <SettingsRow kind="switch" title={x.events} subtitle={x.eventsSub} value={false} onValueChange={noop} disabled />
      </SettingsGroup>
      <SettingsGroup title={x.display}>
        <SettingsRow title={x.language} value={x.languageValue} onPress={noop} />
        <SettingsRow title={x.theme} value={x.themeValue} onPress={noop} disabled />
        <SettingsRow kind="destructive" title={x.remove} onPress={noop} />
      </SettingsGroup>
    </View>
  );
}
