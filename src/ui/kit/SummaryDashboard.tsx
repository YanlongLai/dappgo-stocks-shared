import React, { memo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { normalizeBlockOrder, type DashboardBlock } from '../../mobile/dashboard/summary-first';
import { reportEntryToneColor, type ReportEntryTone } from './ReportEntry';
import { Tile, TileGrid, TileRow, TileSection, useTileText } from './Tiles';
import { useUITheme } from './theme';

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
  onPress: () => void;
  /** Where the tap goes, e.g. 「查看今日報告 ›」. */
  footer: string;
  accessibilityHint: string;
  testID?: string;
}

/**
 * First block of the summary-first dashboard: the regime word, why it reads
 * that way and what happened today, the market proxy, and the way into the
 * report. The sentence gets three lines so it is never cut mid-thought.
 */
export const VerdictTile = memo(function VerdictTile({
  width, label, regime, tone, noData, line, benchmark, onPress, footer, accessibilityHint, testID = 'tile-verdict',
}: VerdictTileProps) {
  const { colors } = useUITheme();
  const text = useTileText();
  return (
    <Tile
      width={width}
      label={label}
      value={regime || noData}
      valueColor={regime ? reportEntryToneColor(tone, colors) : colors.textHeading}
      sub={line || null}
      subLines={3}
      onPress={onPress}
      kind="detail"
      footer={footer}
      accessibilityHint={accessibilityHint}
      testID={testID}
    >
      {benchmark ? (
        <Text
          style={[text.sub, styles.benchmark, { color: colors.textMuted }]}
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
    </Tile>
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
  onPress: () => void;
}

export interface MyStocksListProps {
  rows: readonly MyStocksListRow[];
  /** Hint for every row, e.g. 「打開個股頁」. */
  rowHint?: string;
  testID?: string;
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
          onPress={row.onPress}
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
            accessibilityHint={tile.accessibilityHint}
            testID={`${testID}-${tile.key}`}
          >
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
  benchmark: { marginTop: 4 },
});
