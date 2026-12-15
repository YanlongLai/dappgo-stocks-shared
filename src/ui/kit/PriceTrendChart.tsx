import { memo, useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { formatChangeText } from '../../utils/change-text';
import { trendInsights, type TrendBar } from '../../utils/trend-insights';
import { tileTextStyles } from './styles';
import { useUITheme } from './theme';

export interface TrendPoint { date: string; close: number; volume?: number | null }
export interface ChartAlertLine { id: string; price: number; direction: 'above' | 'below' }

const HEIGHT = 120;
const PAD_Y = 14;
const VOL_H = 22;
const LABEL_W = 72;
export const TREND_DAYS = 30;
export const MAX_ALERT_LINES = 3;
/** Alerts this far beyond the price range (as a share of it) widen the axis; farther ones are pinned to the edge. */
const ALERT_REACH = 0.5;
/** Volume at least this many times the window median is drawn as a spike. */
const SPIKE = 2;

/** The last `count` finite daily closes, oldest first (volume kept when present). */
export function recentCloses<T>(
  bars: readonly T[] | null | undefined,
  read: (bar: T) => { date?: string | null; close?: number | null; volume?: number | null },
  count = TREND_DAYS,
): TrendPoint[] {
  const byDate = new Map<string, TrendPoint>();
  for (const bar of bars ?? []) {
    const { date, close, volume } = read(bar);
    if (typeof date === 'string' && date && typeof close === 'number' && Number.isFinite(close)) {
      byDate.set(date.slice(0, 10), { date: date.slice(0, 10), close, ...(typeof volume === 'number' ? { volume } : {}) });
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-count);
}

/**
 * Vertical domain driven by the closes so the trend never flattens. Alert lines
 * near the range widen it; distant ones stay off-axis and are pinned to an edge.
 */
export function chartDomain(points: readonly TrendPoint[], lines: readonly ChartAlertLine[], extra: readonly (number | null)[] = []): [number, number] {
  const closes = points.map((p) => p.close).filter(Number.isFinite);
  if (closes.length === 0) return [0, 1];
  let lo = Math.min(...closes); let hi = Math.max(...closes);
  const span = Math.max(hi - lo, Math.abs(closes[closes.length - 1]) * 0.02 || 1);
  for (const v of extra) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= lo - span * ALERT_REACH && v <= hi + span * ALERT_REACH) {
      lo = Math.min(lo, v); hi = Math.max(hi, v);
    }
  }
  for (const { price } of lines) {
    if (Number.isFinite(price) && price >= lo - span * ALERT_REACH && price <= hi + span * ALERT_REACH) {
      lo = Math.min(lo, price); hi = Math.max(hi, price);
    }
  }
  if (hi === lo) { const pad = Math.abs(hi) * 0.01 || 1; lo -= pad; hi += pad; }
  const pad = (hi - lo) * 0.08;
  return [lo - pad, hi + pad];
}

function shortDate(date: string): string {
  const [, m, d] = date.split('-');
  return m && d ? `${Number(m)}/${Number(d)}` : date;
}

/**
 * Thirty-day trend at the top of the detail page, built to be read in one look:
 * the period change and where the price sits in its range (header), the path
 * with its 20-day average, labelled high and low, the biggest one-day move,
 * volume spikes underneath, and three facts below. Each enabled price alert
 * (up to three) draws a dashed line in its own colour.
 *
 * `history` (longer than 30 bars, with volume) feeds the moving average and the
 * first day's move; without it the chart uses `points` only.
 */
/** Formats a price for labels; apps pass their locale formatter. */
export type FormatNumber = (value: number, options: Intl.NumberFormatOptions) => string;
const defaultFormat: FormatNumber = (value, options) => value.toLocaleString(undefined, options);

export const PriceTrendChart = memo(function PriceTrendChart({ points, history, alerts = [], currency = '$', alertColors, formatNumber = defaultFormat, changeDecimals = 2, testID = 'price-trend-chart' }: {
  points: TrendPoint[]; history?: readonly TrendBar[]; alerts?: ChartAlertLine[]; currency?: string;
  /** Colours of the first three price-alert lines (the app's alert palette). */
  alertColors?: readonly [string, string, string];
  formatNumber?: FormatNumber;
  /** Decimals of the change over the period. Default 2. */
  changeDecimals?: number;
  testID?: string;
}) {
  const { colors, t, readingScale } = useUITheme();
  const tileText = useMemo(() => tileTextStyles(readingScale), [readingScale]);
  const [width, setWidth] = useState(0);
  const lines = useMemo(() => alerts.slice(0, MAX_ALERT_LINES), [alerts]);
  const palette = alertColors ?? [colors.accent, colors.gold, colors.negative];
  const insight = useMemo(() => trendInsights(history && history.length >= points.length ? history : points, TREND_DAYS), [history, points]);
  const bars = insight.bars;
  const [lo, hi] = useMemo(() => chartDomain(bars, lines, insight.ma), [bars, lines, insight.ma]);
  if (bars.length < 2) return null;

  const money = (v: number) => `${currency}${formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const plotW = Math.max(0, width - (lines.length ? LABEL_W : 0));
  const top = PAD_Y; const bottom = HEIGHT - PAD_Y;
  const y = (v: number) => PAD_Y + (1 - (v - lo) / (hi - lo)) * (HEIGHT - PAD_Y * 2);
  const lineY = (v: number) => Math.min(bottom, Math.max(top, y(v)));
  const x = (i: number) => (i / (bars.length - 1)) * plotW;
  const path = bars.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.close).toFixed(1)}`).join(' ');
  const area = `${path} L${x(bars.length - 1).toFixed(1)},${HEIGHT} L0,${HEIGHT} Z`;
  let maPath = '';
  let pen = false;
  insight.ma.forEach((v, i) => {
    if (v === null) { pen = false; return; }
    maPath += `${pen ? ' L' : ' M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    pen = true;
  });
  maPath = maPath.trim();
  const first = bars[0]; const last = bars[bars.length - 1];
  const up = last.close >= first.close;
  const stroke = up ? colors.positive : colors.negative;
  const changeColor = insight.changePct == null ? colors.textMuted : up ? colors.positive : colors.negative;
  const high = insight.high!; const low = insight.low!;
  const move = insight.biggestMove;
  const moveColor = move && move.pct >= 0 ? colors.positive : colors.negative;
  const showMove = move && move.index !== high.index && move.index !== low.index && Math.abs(move.pct) >= 1;

  const summary = t('chart.trend.a11y')
    .replace('{from}', money(first.close))
    .replace('{to}', money(last.close))
    .replace('{alerts}', String(lines.length));
  // Labels sit at their line, nudged apart so pinned or close alerts never overlap.
  const labelTops = lines
    .map((line, i) => ({ i, top: Math.min(HEIGHT - 14, Math.max(0, lineY(line.price) - 7)) }))
    .sort((a, b) => a.top - b.top);
  for (let k = 1; k < labelTops.length; k += 1) labelTops[k].top = Math.max(labelTops[k].top, labelTops[k - 1].top + 13);
  const overflow = labelTops.length ? labelTops[labelTops.length - 1].top - (HEIGHT - 14) : 0;
  if (overflow > 0) for (const label of labelTops) label.top -= overflow;
  const labelTop = new Map(labelTops.map((l) => [l.i, l.top]));
  // High / low tags: placed above the high and below the low, kept inside the plot.
  const tagLeft = (i: number) => Math.min(Math.max(0, x(i) - 40), Math.max(0, plotW - 80));

  return (
    <View testID={testID} style={styles.wrap} accessible accessibilityRole="image" accessibilityLabel={summary}>
      <View style={styles.head}>
        <Text style={[tileText.label, { color: colors.textMuted }]}>{t('chart.trend.title')}</Text>
        <Text style={[tileText.sub, { color: changeColor }]} testID="price-trend-change">
          {insight.changePct == null ? '—' : formatChangeText(insight.changePct, changeDecimals)}
          {insight.rangePositionPct != null ? (
            <Text style={{ color: colors.textMuted }}>{`  ·  ${t('chart.trend.range').replace('{pct}', String(insight.rangePositionPct))}`}</Text>
          ) : null}
        </Text>
      </View>
      <View style={styles.row} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={stroke} stopOpacity={0.22} />
                <Stop offset="1" stopColor={stroke} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={area} fill="url(#trendFill)" />
            {maPath ? (
              <Path d={maPath} stroke={colors.textMuted} strokeWidth={1.25} strokeDasharray="3 3" fill="none" opacity={0.8} testID="price-trend-ma" />
            ) : null}
            {lines.map((line, i) => (
              <Line key={line.id} testID={`price-trend-alert-line-${i}`} x1={0} x2={plotW} y1={lineY(line.price)} y2={lineY(line.price)}
                stroke={palette[i]} strokeWidth={1.25} strokeDasharray="5 4" />
            ))}
            <Path d={path} stroke={stroke} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={x(high.index)} cy={y(high.value)} r={2.5} fill={colors.textHeading} />
            <Circle cx={x(low.index)} cy={y(low.value)} r={2.5} fill={colors.textHeading} />
            {showMove ? (
              <Circle cx={x(move!.index)} cy={y(bars[move!.index].close)} r={5} stroke={moveColor} strokeWidth={1.5} fill="none" testID="price-trend-move" />
            ) : null}
            <Circle cx={x(bars.length - 1)} cy={y(last.close)} r={3.5} fill={stroke} />
          </Svg>
        ) : <View style={{ height: HEIGHT }} />}
        {width > 0 ? (
          <>
            <Text style={[styles.tag, { left: tagLeft(high.index), top: Math.max(0, y(high.value) - 14), color: colors.textMuted }]} numberOfLines={1}>
              {`${t('chart.trend.highShort')} ${money(high.value)}`}
            </Text>
            <Text style={[styles.tag, { left: tagLeft(low.index), top: Math.min(HEIGHT - 12, y(low.value) + 4), color: colors.textMuted }]} numberOfLines={1}>
              {`${t('chart.trend.lowShort')} ${money(low.value)}`}
            </Text>
          </>
        ) : null}
        {width > 0 && lines.map((line, i) => {
          const off = line.price > hi ? '↑ ' : line.price < lo ? '↓ ' : '';
          return (
            <Text key={line.id} numberOfLines={1} testID={`price-trend-alert-label-${i}`}
              style={[styles.lineLabel, { top: labelTop.get(i) ?? 0, color: palette[i] }]}>
              {off}{line.direction === 'above' ? '≥' : '≤'} {money(line.price)}
            </Text>
          );
        })}
      </View>
      {width > 0 && insight.volumeRatio ? (
        <Svg width={plotW} height={VOL_H} testID="price-trend-volume">
          {insight.volumeRatio.map((r, i) => {
            if (r === null) return null;
            const h = Math.max(1.5, Math.min(1, r / (SPIKE * 1.5)) * VOL_H);
            const bw = Math.max(1.5, (plotW / bars.length) * 0.55);
            return (
              <Rect key={bars[i].date} x={Math.min(plotW - bw, Math.max(0, x(i) - bw / 2))} y={VOL_H - h} width={bw} height={h} rx={1}
                fill={r >= SPIKE ? colors.gold : colors.textMuted} opacity={r >= SPIKE ? 0.9 : 0.35} />
            );
          })}
        </Svg>
      ) : null}
      <View style={[styles.dates, { width: plotW || undefined }]}>
        <Text style={[styles.date, { color: colors.textMuted }]}>{shortDate(first.date)}</Text>
        {insight.ma.some((v) => v !== null) ? (
          <Text style={[styles.date, { color: colors.textMuted }]} numberOfLines={1}>{t('chart.trend.maLegend')}</Text>
        ) : null}
        <Text style={[styles.date, { color: colors.textMuted }]}>{shortDate(last.date)}</Text>
      </View>
      <View style={[styles.facts, { borderTopColor: colors.border }]} testID="price-trend-facts">
        <View style={styles.fact}>
          <Text style={[tileText.label, { color: colors.textMuted }]}>{t('chart.trend.high')}</Text>
          <Text style={[tileText.rowNumber, { color: colors.textHeading }]} numberOfLines={1}>{money(high.value)}</Text>
          <Text style={[styles.date, { color: colors.textMuted }]}>{shortDate(high.date)}</Text>
        </View>
        <View style={styles.fact}>
          <Text style={[tileText.label, { color: colors.textMuted }]}>{t('chart.trend.low')}</Text>
          <Text style={[tileText.rowNumber, { color: colors.textHeading }]} numberOfLines={1}>{money(low.value)}</Text>
          <Text style={[styles.date, { color: colors.textMuted }]}>{shortDate(low.date)}</Text>
        </View>
        <View style={styles.fact}>
          <Text style={[tileText.label, { color: colors.textMuted }]}>{t('chart.trend.bigMove')}</Text>
          <Text style={[tileText.rowNumber, { color: move ? moveColor : colors.textMuted }]} numberOfLines={1}>
            {move ? formatChangeText(move.pct, 1) : '—'}
          </Text>
          <Text style={[styles.date, { color: colors.textMuted }]}>{move ? shortDate(move.date) : ''}</Text>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { marginBottom: 16 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4, gap: 8 },
  row: { height: HEIGHT, width: '100%' },
  tag: { position: 'absolute', width: 80, textAlign: 'center', fontVariant: ['tabular-nums'] as const, fontSize: 10, fontWeight: '600' },
  lineLabel: { position: 'absolute', right: 0, width: LABEL_W - 4, textAlign: 'right', fontVariant: ['tabular-nums'] as const, fontSize: 10 },
  dates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  date: { fontVariant: ['tabular-nums'] as const, fontSize: 10 },
  facts: { flexDirection: 'row', gap: 12, marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  fact: { flex: 1, minWidth: 0, gap: 1 },
});
