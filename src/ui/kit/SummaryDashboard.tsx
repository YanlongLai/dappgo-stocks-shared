import React, { memo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { normalizeBlockOrder, type DashboardBlock } from '../../mobile/dashboard/summary-first';
import { gaugeTrendArrows, type GaugeReading, type GaugeTrend } from '../../mobile/gauge/gauge';
import { Gauge } from './Gauge';
import { CardFooter, PressableCard, TapHint } from '../tiles/PressableCard';
import { reportEntryToneColor, type ReportEntryTone } from './ReportEntry';
import { TILE_RADIUS } from './styles';
import { Tile, TileGrid, TileRow, TileSection, useTileText } from './Tiles';
import { scaleSize, useUITheme } from './theme';

// ── Verdict ─────────────────────────────────────────────────────────────────

export interface VerdictBenchmark {
  /** Symbol and price, e.g. 「QQQ 650.05」. */
  text: string;
  /** Formatted change, e.g. 「▲ +0.91%」. */
  change?: string | null;
  changeColor?: string;
  onPress?: () => void;
  accessibilityHint?: string;
}

export interface VerdictTileProps {
  /** Pixel width from TileGrid. */
  width: number;
  /** Tile label, e.g. 「市場狀態」. */
  label: string;
  /** Translated regime word; null shows `noData`. */
  regime?: string | null;
  tone?: ReportEntryTone | null;
  noData: string;
  /** The verdict sentences, already joined: the reason, then what happened today. */
  line?: string | null;
  benchmark?: VerdictBenchmark | null;
  /** Where today's market sits on the weak–strong scale; leave out for no gauge. */
  gauge?: GaugeReading | null;
  /** Words under the gauge's two ends, e.g. 「弱」「強」. */
  gaugeEnds?: { low: string; high: string } | null;
  onPress: () => void;
  /** Where the tap goes, e.g. 「查看今日報告 ›」. */
  footer: string;
  accessibilityHint: string;
  testID?: string;
}

/**
 * First block of the summary-first dashboard: the regime word, why it reads
 * that way and what happened today, and the way into the report. The market
 * proxy sits on the label line, so the tile is no taller than it has to be;
 * the sentence gets three lines so it is never cut mid-thought.
 */
export const VerdictTile = memo(function VerdictTile({
  width, label, regime, tone, noData, line, benchmark, gauge, gaugeEnds, onPress, footer, accessibilityHint, testID = 'tile-verdict',
}: VerdictTileProps) {
  const { colors, readingScale: r } = useUITheme();
  const text = useTileText();
  // Large text: the benchmark takes its own line instead of squeezing the label.
  const big = useWindowDimensions().fontScale >= 1.5;
  const value = regime || noData;
  const benchmarkText = benchmark ? [benchmark.text, benchmark.change].filter(Boolean).join(' ') : null;
  const a11y = [label, value, line, benchmarkText, footer.replace(/\s*›$/, '')].filter(Boolean).join(', ');
  return (
    <PressableCard
      style={[styles.verdict, { width, minHeight: scaleSize(84, r), backgroundColor: colors.card }]}
      onPress={onPress}
      pressedColor={colors.cardElevated}
      accessibilityLabel={a11y}
      accessibilityHint={accessibilityHint}
      testID={testID}
    >
      <View style={[styles.top, big ? styles.topBig : null]}>
        <Text style={[text.label, { fontSize: scaleSize(12, r) }, styles.flex, { color: colors.textMuted }]} numberOfLines={big ? 3 : 1}>{label}</Text>
        {benchmark ? (
          <Text
            style={[text.sub, big ? styles.full : null, { color: colors.textMuted }]}
            numberOfLines={1}
            onPress={benchmark.onPress}
            accessibilityRole={benchmark.onPress ? 'link' : undefined}
            accessibilityHint={benchmark.onPress ? benchmark.accessibilityHint : undefined}
            testID={`${testID}-benchmark`}
          >
            {benchmark.text}
            {benchmark.change ? <Text style={{ color: benchmark.changeColor ?? colors.textMuted }}>{`  ${benchmark.change}`}</Text> : null}
          </Text>
        ) : null}
        <TapHint />
      </View>
      <View style={styles.body}>
        <Text
          style={[text.value, { color: regime ? reportEntryToneColor(tone, colors) : colors.textHeading }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={big ? 0.45 : 0.7}
        >
          {value}
        </Text>
        {gauge !== undefined ? <View style={styles.verdictGauge}><Gauge reading={gauge} size="lg" ends={gaugeEnds} testID={`${testID}-gauge`} /></View> : null}
        {line ? <Text style={[text.sub, { color: colors.textMuted }]} numberOfLines={big ? 5 : 3} testID={`${testID}-line`}>{line}</Text> : null}
        <CardFooter text={footer} color={colors.accent} borderColor={colors.border} />
      </View>
    </PressableCard>
  );
});

// ── My stocks ───────────────────────────────────────────────────────────────

export interface MyStocksListRow {
  symbol: string;
  /** Under the symbol: today's change in words, or the company name. */
  meta?: string | null;
  price?: string | null;
  change?: string | null;
  changeColor?: string;
  /** The stock's own reading (its signal), drawn as a small gauge before the price; leave out for none. */
  gauge?: GaugeReading | null;
  /** The word for that reading, e.g. 「溫和偏多」, shown above the small gauge. */
  gaugeLabel?: string | null;
  /** How the reading moved (e.g. the signal changed today): arrows after the word, right is stronger. */
  trend?: GaugeTrend | null;
  /** Colours for the arrows; defaults to the theme's positive and negative. */
  trendColors?: { up: string; down: string };
  onPress: () => void;
}

export interface MyStocksListProps {
  rows: readonly MyStocksListRow[];
  /** Hint for every row, e.g. 「打開個股頁」. */
  rowHint?: string;
  testID?: string;
}

/** A row's reading: the word (and arrows when it moved) above, the small gauge under it, right-aligned before the price. */
function RowGauge({ reading, label, trend, changeColors, testID }: {
  reading: GaugeReading | null; label?: string | null; trend?: GaugeTrend | null; changeColors?: { up: string; down: string }; testID: string;
}) {
  const { colors } = useUITheme();
  const text = useTileText();
  const arrows = gaugeTrendArrows(trend);
  const arrowColor = trend?.direction === 'up' ? changeColors?.up ?? colors.positive : changeColors?.down ?? colors.negative;
  return (
    <View style={styles.rowGauge}>
      {label || arrows ? (
        <Text style={[text.label, styles.rowGaugeLabel, { color: colors.textMuted }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {label}
          {arrows ? <Text style={{ color: arrowColor, fontWeight: '700' }} testID={`${testID}-arrows`}>{` ${arrows}`}</Text> : null}
        </Text>
      ) : null}
      <Gauge reading={reading} size="sm" testID={testID} />
    </View>
  );
}

/** The user's own stocks as one framed list: symbol and what changed on the left, price and change on the right. */
export function MyStocksList({ rows, rowHint, testID = 'my-stocks-list' }: MyStocksListProps) {
  return (
    <TileSection testID={testID}>
      {rows.map((row) => (
        <TileRow
          key={row.symbol}
          title={row.symbol}
          meta={row.meta ?? null}
          value={row.price ?? '—'}
          valueSub={row.change ?? null}
          valueSubColor={row.changeColor}
          middle={row.gauge !== undefined ? <RowGauge reading={row.gauge} label={row.gaugeLabel} trend={row.trend} changeColors={row.trendColors} testID={`${testID}-gauge-${row.symbol}`} /> : undefined}
          onPress={row.onPress}
          // The gauge is a picture: its word (and which way it moved) is read with the row.
          accessibilityLabel={[row.symbol, row.meta, row.gaugeLabel ? `${row.gaugeLabel}${gaugeTrendArrows(row.trend) ? ` ${gaugeTrendArrows(row.trend)}` : ''}` : null, row.price, row.change].filter(Boolean).join(', ')}
          accessibilityHint={rowHint}
          testID={`${testID}-row-${row.symbol}`}
        />
      ))}
    </TileSection>
  );
}

// ── Market tiles ────────────────────────────────────────────────────────────

export interface MarketQuadTile {
  key: string;
  label: string;
  value: string;
  sub?: string | null;
  subColor?: string;
  /** A gauge under the value: the value is then the word for the reading and `second` carries the numbers. */
  gauge?: GaugeReading | null;
  /** Where that reading was: the gauge draws the earlier position and a line to the marker. */
  trend?: GaugeTrend | null;
  /** A second line under `sub`, e.g. the weakest sector: plain text and a coloured number. */
  second?: { text: string; value?: string | null; valueColor?: string } | null;
  onPress?: () => void;
  accessibilityHint?: string;
}

export const MARKET_QUAD_TILES = 4;

/**
 * The market block of the summary-first dashboard: at most four small tiles
 * in a 2×2 grid. The first three are the same in every app (breadth, signals,
 * sectors); the fourth is the app's own.
 */
export function MarketQuad({ tiles, testID = 'market-quad' }: { tiles: readonly MarketQuadTile[]; testID?: string }) {
  const { colors } = useUITheme();
  const text = useTileText();
  return (
    <TileGrid
      testID={testID}
      items={tiles.slice(0, MARKET_QUAD_TILES).map((tile) => ({
        key: tile.key,
        size: 'small' as const,
        render: (w: number) => (
          <Tile
            width={w}
            label={tile.label}
            value={tile.value}
            sub={tile.sub ?? null}
            subColor={tile.subColor}
            subLines={2}
            onPress={tile.onPress}
            kind={tile.onPress ? 'detail' : undefined}
            accessibilityLabel={[tile.label, tile.value, tile.sub, tile.second ? [tile.second.text, tile.second.value].filter(Boolean).join(' ') : null].filter(Boolean).join(', ')}
            accessibilityHint={tile.accessibilityHint}
            testID={`${testID}-${tile.key}`}
          >
            {tile.gauge !== undefined ? <View style={styles.tileGauge}><Gauge reading={tile.gauge} trend={tile.trend} testID={`${testID}-${tile.key}-gauge`} /></View> : null}
            {tile.second ? (
              <Text style={[text.sub, { color: colors.textMuted }]} numberOfLines={1} testID={`${testID}-${tile.key}-second`}>
                {tile.second.text}
                {tile.second.value ? <Text style={{ color: tile.second.valueColor ?? colors.textMuted }}>{` ${tile.second.value}`}</Text> : null}
              </Text>
            ) : null}
          </Tile>
        ),
      }))}
    />
  );
}

// ── Skeleton ────────────────────────────────────────────────────────────────

export interface DashboardBlocksProps {
  /** Block order from configuration; cleaned by `normalizeBlockOrder`. Omit for the default. */
  order?: readonly string[] | null;
  /** One node per block. A null node is skipped (e.g. valuation where it is not configured). */
  blocks: Record<DashboardBlock, React.ReactNode>;
}

/**
 * The summary-first skeleton: the content blocks above the first ad, in a
 * given order. Order is data, and a bad value can reorder blocks but never
 * drop one. Ads, the AI summary and news stay with the screen: their places
 * are fixed by the ad policy.
 */
export function DashboardBlocks({ order, blocks }: DashboardBlocksProps) {
  return (
    <>
      {normalizeBlockOrder(order).map((name) => <React.Fragment key={name}>{blocks[name]}</React.Fragment>)}
    </>
  );
}

const styles = StyleSheet.create({
  verdict: { borderRadius: TILE_RADIUS, paddingHorizontal: 12, paddingVertical: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topBig: { flexWrap: 'wrap', rowGap: 2 },
  flex: { flex: 1, minWidth: 0 },
  full: { width: '100%' },
  body: { marginTop: 8, gap: 2 },
  verdictGauge: { marginTop: 6, marginBottom: 4 },
  tileGauge: { marginTop: 4, marginBottom: 2 },
  rowGauge: { width: 88, alignItems: 'flex-end', gap: 3 },
  rowGaugeLabel: { alignSelf: 'stretch', textAlign: 'right' },
});
