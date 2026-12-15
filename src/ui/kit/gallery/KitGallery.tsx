/**
 * Component gallery: every kit component in each app's palette, light and
 * dark, side by side. Mounted by an app on a preview-only route (web export
 * or dev builds) so the look of the kit can be reviewed in one place.
 */
import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BaseSamples } from './BaseSamples';
import { CardSamples, type GallerySheet } from './CardSamples';
import { MarketSamples } from './MarketSamples';
import { Card } from '../Card';
import { Chip, ChipRow, SegmentedControl } from '../Chip';
import { ConditionBlock, ConditionChecklistCard, ConditionMetricRow } from '../ConditionChecklist';
import { EmptyState } from '../EmptyState';
import { Skeleton } from '../Skeleton';
import { DisclaimerNote, StaleNote } from '../QuietNotes';
import { NoticeBar, Toast } from '../StatusNotices';
import { LoadingOverlay } from '../LoadingOverlay';
import { CollapsibleHeader, ScreenHeader } from '../Header';
import { Tile, TileGrid, TileRow, TileSection } from '../Tiles';
import { CollapsibleListHeader, ReportEntryTile } from '../ReportEntry';
import { MarketQuad, MyStocksList, VerdictTile } from '../SummaryDashboard';
import { GaugeRows, PeriodStrip, SignalGlance } from '../Glance';
import { gaugeTrend, percentGauge, shareGauge, toneGauge, verdictGauge, verdictTrend } from '../../../mobile/gauge/gauge';
import { BackButton, IconButton } from '../IconButton';
import { MetricCard, MetricGrid } from '../MetricCard';
import { KIT_PALETTES, withIndigoAccent } from '../palettes';
import { PricePill } from '../PricePill';
import { SectionHeader } from '../SectionHeader';
import { SuggestedPicks, type Suggestion } from '../SuggestedPicks';
import { DappGoUIProvider, useUITheme, type DappGoApp, type UIIconRenderer } from '../theme';

interface PanelSpec { app: DappGoApp; name: string; readingScale: number }
const APPS: PanelSpec[] = [
  { app: 'options', name: 'Options Explorer', readingScale: 1 },
  { app: 'us', name: 'US Stocks', readingScale: 1.1 },
  { app: 'tw', name: 'TW Stocks', readingScale: 1.1 },
];

/** The largest text size an app can meet, with the longest language. Web has no system text size, so the reading scale stands in. */
const LARGE: PanelSpec[] = [
  { app: 'us', name: 'US · große Schrift', readingScale: 2 },
  { app: 'tw', name: 'TW · große Schrift', readingScale: 2 },
];

function Label({ children }: { children: ReactNode }) {
  const { colors } = useUITheme();
  return <Text style={[g.label, { color: colors.textMuted }]}>{children}</Text>;
}

function Samples() {
  const { colors } = useUITheme();
  const [seg, setSeg] = useState(0);
  const [chip, setChip] = useState('all');
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set(['MSFT']));
  const add = (s: Suggestion) => setAdded((prev) => new Set(prev).add(s.id));
  const addAll = (list: Suggestion[]) => setAdded((prev) => { const next = new Set(prev); list.forEach((s) => next.add(s.id)); return next; });
  const noop = () => undefined;
  const body = useBody();
  return (
    <View>
      <BaseSamples label={baseLabel} />
      <CardSamples label={baseLabel} />
      <MarketSamples label={baseLabel} />

      <Label>SectionHeader</Label>
      <SectionHeader title="訊號摘要" subtitle="25 檔 · 收盤後更新" kind="signals" action={{ label: '看全部', onPress: noop }} />
      <SectionHeader title="高 CP 推薦" eyebrow="Options" kind="strategies" help={{ term: 'CP', definition: '每單位風險換到的權利金。' }} />
      <SectionHeader title="技術指標" kind="indicators" collapse={{ collapsed: false, onToggle: noop }} />

      <Label>Card</Label>
      <Card><Text style={body}>default</Text></Card>
      <Card variant="elevated"><Text style={body}>elevated</Text></Card>
      <Card variant="outlined"><Text style={body}>outlined</Text></Card>
      <Card variant="highlight"><Text style={body}>highlight · 今日重點</Text></Card>
      <Card onPress={noop} accessibilityLabel="可點的卡片"><Text style={body}>pressable（按下變淡）</Text></Card>

      <Label>PricePill</Label>
      <View style={g.row}>
        <PricePill value="182.40" variant="income" size="lg" layout="inline" />
        <PricePill value="248.10" variant="loss" size="lg" layout="inline" />
        <PricePill value="215" variant="strike" size="lg" layout="inline" />
      </View>
      <View style={g.row}>
        <PricePill value="+2.6%" variant="income" size="sm" />
        <PricePill value="-1.4%" variant="loss" size="sm" />
        <PricePill value="0.0%" size="sm" />
      </View>

      <Label>Chip · SegmentedControl</Label>
      <ChipRow>
        {['all', 'bull', 'bear'].map((k) => (
          <Chip key={k} label={k === 'all' ? '全部 25' : k === 'bull' ? '偏多 15' : '偏空 4'} selected={chip === k} onPress={() => setChip(k)} />
        ))}
        <Chip label="停用" disabled onPress={noop} />
      </ChipRow>
      <View style={g.gap} />
      <SegmentedControl segments={['量能', '異常流向', '高 CP']} selectedIndex={seg} onChange={setSeg} />

      <Label>MetricCard · MetricGrid</Label>
      <MetricGrid columns={2}>
        <MetricCard label="勝率" value="62%" tone="positive" />
        <MetricCard label="最大回撤" value="-8.4%" tone="negative" />
        <MetricCard label="IV 中位數" value="42.2%" subLabel="ATM · 36 檔" />
        <MetricCard label="CP" value="8.4" tone="accent" size="sm" />
      </MetricGrid>

      <Label>ConditionChecklistCard（條件清單）</Label>
      <ConditionChecklistCard
        title="符合 2 / 4 項條件"
        asOf="2026-12-07"
        labels={{ met: '符合', notMet: '未符合' }}
        rows={[
          { key: 'a', label: '站上 20 日與 50 日均線', met: true, verdict: 'no_evidence', verdictLabel: '無效' },
          { key: 'b', label: '20 日報酬勝過大盤', met: true, verdict: 'weak', verdictLabel: '偏弱' },
          { key: 'c', label: '融資一週增幅居前', met: false, verdict: 'edge', verdictLabel: '有效', hint: '回測中，之後 5 日報酬較低' },
          { key: 'd', label: '投信連買 3 日以上', met: false, verdict: 'reverse', verdictLabel: '反向' },
        ]}
        market={{ title: '大盤環境', rows: [{ key: 'm', label: 'VIX 高於三個月 VIX', met: true, verdict: 'edge', verdictLabel: '有效', hint: '之後 20 日大盤報酬較高；回測僅 10 次' }] }}
        invalidation={{ label: '跌破後情況改變', value: '960.5 (-3.9%)', note: '依 2 倍日均波幅 (ATR)' }}
        footnote="標籤為引擎回測結果（截至 2026-12-03）。過去結果不代表未來走勢。"
        disclaimer="僅供研究參考，非投資建議。"
      >
        <ConditionBlock>
          <ConditionMetricRow items={[{ label: '相對大盤 (20日)', value: '+2.4%' }, { label: '量比', value: '1.6×' }]} />
        </ConditionBlock>
      </ConditionChecklistCard>

      <Label>Skeleton（載入中：掃光為各 app 主色）</Label>
      <View style={{ gap: 8 }}>
        <Skeleton width="100%" height={72} tone="surface" borderRadius={16} />
        <Skeleton width="60%" height={14} delay={80} />
        <Skeleton width="40%" height={14} delay={160} />
      </View>

      <Label>IconButton · BackButton（圓形按鈕 44 pt）</Label>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <BackButton accessibilityLabel="返回" onPress={noop} />
        <IconButton icon="close" variant="tonal" accessibilityLabel="關閉" onPress={noop} />
        <IconButton icon="share-outline" accessibilityLabel="分享" onPress={noop} />
        <IconButton icon="arrow-up" variant="accent" iconSize={24} accessibilityLabel="回到頂端" onPress={noop} />
      </View>

      <Label>StaleNote · DisclaimerNote（安靜提示）</Label>
      <StaleNote tone="amber" label="資料來自 12/1" onRefresh={noop} />
      <StaleNote tone="red" label="資料來自 11/28" />
      <DisclaimerNote text="僅供資訊參考，不構成投資建議。過往表現不代表未來結果。" />

      <Label>Tile · TileGrid · TileSection · TileRow（儀表板方塊與清單）</Label>
      <TileGrid
        items={[
          { key: 'iv', size: 'small', render: (w) => <Tile width={w} label="IV 中位數" value="42.3%" sub="價平 · 36 檔" onPress={noop} accessibilityHint="打開 IV 清單" /> },
          { key: 'pc', size: 'small', render: (w) => <Tile width={w} label="Put/Call 未平倉比" value="0.75" sub="Put ÷ Call" /> },
          { key: 'mv', size: 'wide', render: (w) => <Tile width={w} label="市場狀態" value="風險規避" sub="站上月線 14% · 跌多於漲" kind="detail" footer="查看今日報告 ›" onPress={noop} accessibilityHint="打開今日報告" accentColor="#2E9E5B" /> },
        ]}
      />
      <Label>ReportEntryTile · CollapsibleListHeader（今日報告入口與可收合清單）</Label>
      <TileGrid
        items={[
          {
            key: 'report', size: 'wide', render: (w) => (
              <ReportEntryTile
                width={w} regime="風險規避" tone="negative" line="站上月線 14% · 跌多於漲" onOpenReport={noop} onFallback={noop}
                labels={{ title: '市場狀態', noData: '資料不足', reportFooter: '查看今日報告 ›', reportHint: '打開今日報告', fallbackFooter: '打開 ›', fallbackHint: '打開個股訊號' }}
              />
            ),
          },
        ]}
      />
      <CollapsibleListHeader title="個股詳細" count={44} expanded={false} onToggle={noop} />

      <Label>SignalGlance · PeriodStrip · GaugeRows（個股頁第一屏）</Label>
      <SignalGlance
        label="訊號" word="溫和偏多" reading={verdictGauge('HOLD')} trend={verdictTrend('WATCH', 'HOLD')} ends={{ low: '弱', high: '強' }}
        turn={{ label: '7 天前轉強', direction: 'up', detail: '收盤站回月線，並已維持 3 天以上。' }}
      />
      <PeriodStrip
        cells={[
          { key: 'w', label: '5 日', value: '+13.1%', direction: 'up' }, { key: 'm', label: '30 日', value: '-10.5%', direction: 'down' },
          { key: 'q', label: '90 日', value: '+34.8%', direction: 'up' }, { key: 'y', label: '今年', value: null },
        ]}
      />
      <GaugeRows
        rows={[
          { key: 'range', label: '一年區間', word: '接近高點', reading: percentGauge(94) },
          { key: 'valuation', label: '估值', word: '無資料', reading: null },
        ]}
      />

      <Label>VerdictTile · MyStocksList · MarketQuad（摘要優先的首頁）</Label>
      <TileGrid
        items={[
          {
            key: 'verdict', size: 'wide', render: (w) => (
              <VerdictTile
                width={w} label="市場狀態" regime="風險規避" tone="negative" noData="資料不足"
                line="波動偏高，34% 的股票站上月線。不過今天 26 檔上漲、18 檔下跌。"
                benchmark={{ text: 'QQQ 650.05', change: '▲ +0.91%', changeColor: colors.positive, onPress: noop }}
                gauge={toneGauge('negative')} gaugeEnds={{ low: '弱', high: '強' }}
                onPress={noop} footer="查看今日報告 ›" accessibilityHint="打開今日報告"
              />
            ),
          },
        ]}
      />
      <MyStocksList
        rows={[
          { symbol: 'MSFT', meta: '訊號 中性 → 偏多', price: '476.85', change: '▲ +3.46%', changeColor: colors.positive, gauge: verdictGauge('HOLD'), gaugeLabel: '溫和偏多', trend: verdictTrend('WATCH', 'HOLD'), onPress: noop },
          { symbol: 'TSLA', meta: 'Tesla Inc.', price: '361.22', change: '▼ -1.88%', changeColor: colors.negative, gauge: verdictGauge('WATCH'), gaugeLabel: '中性', onPress: noop },
        ]}
      />
      <MarketQuad
        tiles={[
          { key: 'updown', label: '上漲家數', value: '漲跌相當', gauge: shareGauge(26, 44), second: { text: '26 漲 18 跌' } },
          { key: 'breadth', label: '站上月線', value: '偏少', gauge: percentGauge(34), trend: gaugeTrend(0.34, 0.63), second: { text: '34% · 5 天前 63%' } },
          { key: 'signals', label: '訊號', value: '6 : 0', sub: '偏多 : 偏空，中性 37 檔', onPress: noop },
          { key: 'sectors', label: '類股', value: '工業', sub: '▲ +5.61%', subColor: colors.positive, second: { text: '金融', value: '▼ -1.14%', valueColor: colors.negative }, onPress: noop },
          { key: 'own', label: '選擇權 Put/Call', value: '0.64', sub: '買權成交較多' },
        ]}
      />
      <View style={{ height: 8 }} />
      <TileSection label="我的最愛" actionLabel="看全部" onAction={noop}>
        <TileRow title="2330" meta="台積電" value="1,050" valueSub="▲ +1.2%" valueSubColor="#16a34a" onPress={noop} />
        <TileRow title="NVDA" meta="NVIDIA" value="182.40" valueSub="▼ -0.8%" valueSubColor="#dc2626" onPress={noop} />
      </TileSection>

      <Label>ScreenHeader · CollapsibleHeader（頁首）</Label>
      <ScreenHeader topInset={0} title="名詞解釋" subtitle="從 A 到 Z" onBack={noop} backLabel="返回" />
      <View style={{ height: HEADER_DEMO_HEIGHT, marginTop: 8 }}>
        <CollapsibleHeader topInset={0} translateY={STILL} title="儀表板" large right={<IconButton icon="help-circle-outline" variant="tonal" accessibilityLabel="說明" onPress={noop} />} />
      </View>

      <Label>LoadingOverlay（冷啟動載入）</Label>
      <View style={{ height: 180, borderRadius: 12, overflow: 'hidden' }}>
        <LoadingOverlay visible tagline="正在載入市場資料…" viewportWidth={390} />
      </View>

      <Label>NoticeBar · Toast（離線、資料不全、更新完成）</Label>
      <NoticeBar placement="top" tone="negative" icon="wifi-outline" title="離線中 — 顯示 12/2 21:30 的快取資料" />
      <View style={{ height: 8 }} />
      <NoticeBar tone="warning" icon="warning-outline" title="78 / 80 檔有資料，2 檔缺漏" hint="點一下看缺哪些" onPress={noop} />
      <ToastDemo />

      <Label>EmptyState + SuggestedPicks（沒有自選股時）</Label>
      <EmptyState compact icon="star-outline" message="還沒有自選股" hint="先從今天的推薦開始，或在訊號頁點星號。" />
      <SuggestedPicks
        items={SAMPLE_PICKS}
        addedIds={added}
        onAdd={add}
        onAddAll={addAll}
        labels={{ title: '今日推薦', source: '依今日訊號自動挑選', add: '加入', added: '已加入', addAll: '全部加入' }}
      />
    </View>
  );
}

const baseLabel = (text: string) => <Label>{text}</Label>;

const SAMPLE_PICKS: Suggestion[] = [
  { id: 'NVDA', title: 'NVDA', subtitle: 'NVIDIA', reason: '偏多訊號', reasonTone: 'positive', metric: '+2.6%', metricTone: 'positive' },
  { id: 'MSFT', title: 'MSFT', subtitle: 'Microsoft', reason: '偏多訊號', reasonTone: 'positive', metric: '+0.9%', metricTone: 'positive' },
  { id: 'AAPL-215P', title: 'AAPL 215P', subtitle: '12-19 · 17 DTE · 權利金 2.35', reason: 'CP 8.4', reasonTone: 'accent', metric: 'PoP 72%' },
];

function useBody() {
  const { colors } = useUITheme();
  return { color: colors.text, fontSize: 15 };
}

function Panel({ app, name, readingScale, isDark, indigo, icon, children }: PanelSpec & { isDark: boolean; indigo?: boolean; icon: UIIconRenderer; children: ReactNode }) {
  const base = KIT_PALETTES[app][isDark ? 'dark' : 'light'];
  const colors = useMemo(() => (indigo ? withIndigoAccent(base, isDark) : base), [base, indigo, isDark]);
  return (
    <DappGoUIProvider app={app} isDark={isDark} colors={colors} readingScale={readingScale} icon={icon}>
      <View style={[g.panel, { backgroundColor: colors.background, borderColor: colors.border }]} testID={`gallery-${app}-${isDark ? 'dark' : 'light'}${readingScale >= 2 ? '-large' : ''}`}>
        <View style={g.panelHead}>
          <View style={[g.dot, { backgroundColor: colors.accent }]} />
          <Text style={[g.panelTitle, { color: colors.textHeading }]}>{name}</Text>
          <Text style={[g.panelMode, { color: colors.textMuted }]}>{isDark ? '深色' : '淺色'}</Text>
        </View>
        {children}
      </View>
    </DappGoUIProvider>
  );
}

export interface KitGalleryProps {
  /** The app's icon renderer (Ionicons in every DappGo app). */
  icon: UIIconRenderer;
  /** Only one part of 2.1.0: its base components, its content cards, or its market indicators card. */
  only?: 'base' | 'cards' | 'market';
  /** One panel with this sheet open. */
  sheet?: GallerySheet;
  /** US and TW with the 2.1.0 accent. */
  indigo?: boolean;
}

/** Every kit component × 3 apps × light/dark. */
export function KitGallery({ icon, only, sheet, indigo }: KitGalleryProps) {
  if (sheet) return <Panel {...APPS[0]} isDark={false} icon={icon}><CardSamples label={baseLabel} sheet={sheet} /></Panel>;
  return (
    <ScrollView style={g.page} contentContainerStyle={g.pageContent}>
      <Text style={g.title}>DappGo 元件總表</Text>
      <Text style={g.subtitle}>shared ui/kit · 三個 App 共用同一份元件，只換識別色與漲跌色</Text>
      <View style={g.grid}>
        {APPS.flatMap((a) => [false, true].map((dark) => (
          <Panel key={`${a.app}-${dark}`} {...a} isDark={dark} indigo={indigo} icon={icon}>
            {only === 'base' ? <BaseSamples label={baseLabel} /> : only === 'cards' ? <CardSamples label={baseLabel} /> : only === 'market' ? <MarketSamples label={baseLabel} /> : <Samples />}
          </Panel>
        )))}
        {LARGE.map((a, i) => (
          <Panel key={`large-${a.app}`} {...a} isDark={i === 1} indigo={indigo} icon={icon}>
            {only == null || only === 'base' ? <BaseSamples lang="de" label={baseLabel} /> : null}
            {only == null || only === 'cards' ? <CardSamples lang="de" label={baseLabel} /> : null}
            {only == null || only === 'market' ? <MarketSamples lang="de" label={baseLabel} /> : null}
          </Panel>
        ))}
      </View>
    </ScrollView>
  );
}

const g = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#ececea' },
  pageContent: { paddingVertical: 24, paddingHorizontal: 16, gap: 8 },
  title: { fontSize: 28, fontWeight: '700', color: '#17181c' },
  subtitle: { fontSize: 15, color: '#5b5e66', marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  panel: { width: '100%', maxWidth: 390, padding: 16, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  dot: { width: 12, height: 12, borderRadius: 4 },
  panelTitle: { fontSize: 18, fontWeight: '700' },
  panelMode: { fontSize: 14, marginLeft: 'auto' },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, marginTop: 20, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 16, marginBottom: 8 },
  gap: { height: 12 },
});

const STILL = new Animated.Value(0);
const HEADER_DEMO_HEIGHT = 56;

/** Replays the toast every few seconds so the gallery shows its fade. */
function ToastDemo() {
  const [round, setRound] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setRound((n) => n + 1), 3500);
    return () => clearInterval(timer);
  }, []);
  return (
    <View style={{ height: 56 }}>
      <Toast key={round} visible label="資料已更新" top={8} />
    </View>
  );
}
