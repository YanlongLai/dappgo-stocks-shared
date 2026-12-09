import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { GaugeReading, GaugeTrend } from '../../mobile/gauge/gauge';
import { Gauge } from './Gauge';
import { TILE_RADIUS } from './styles';
import { useTileText } from './Tiles';
import { useUITheme } from './theme';

export type GlanceDirection = 'up' | 'down' | 'flat';

/** A soft tint of a palette colour (#rrggbb) for a background. */
const tint = (color: string) => `${color}22`;

// ── Turn badge ──────────────────────────────────────────────────────────────

export interface TurnBadgeProps {
  /** e.g. 「3 天前轉強」. */
  label: string;
  direction: 'up' | 'down';
  testID?: string;
}

/** A pill for something that has turned: tinted with the app's up or down colour. Shown only when there is a turn. */
export function TurnBadge({ label, direction, testID = 'turn-badge' }: TurnBadgeProps) {
  const { colors } = useUITheme();
  const text = useTileText();
  const color = direction === 'up' ? colors.positive : colors.negative;
  return (
    <View style={[styles.badge, { backgroundColor: tint(color) }]} testID={testID}>
      <Text style={[text.label, { color, fontWeight: '700' }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

// ── Period strip ────────────────────────────────────────────────────────────

export interface PeriodCell {
  key: string;
  /** e.g. 「1 週」. */
  label: string;
  /** Formatted change, e.g. 「+2.6%」; null shows a dash. */
  value: string | null;
  direction?: GlanceDirection | null;
}

export interface PeriodStripProps {
  cells: readonly PeriodCell[];
  testID?: string;
}

/**
 * The longer view in one row: one cell per period, tinted by direction. A
 * cell with no value stays plain and shows a dash, so a missing period is
 * never read as "unchanged".
 */
export function PeriodStrip({ cells, testID = 'period-strip' }: PeriodStripProps) {
  const { colors } = useUITheme();
  const text = useTileText();
  return (
    <View style={styles.strip} testID={testID}>
      {cells.map((cell) => {
        const color = cell.value == null ? null : cell.direction === 'up' ? colors.positive : cell.direction === 'down' ? colors.negative : null;
        return (
          <View
            key={cell.key}
            style={[styles.cell, { backgroundColor: color ? tint(color) : tint(colors.textMuted) }]}
            accessible
            accessibilityLabel={`${cell.label} ${cell.value ?? '—'}`}
            testID={`${testID}-${cell.key}`}
          >
            <Text style={[text.label, { color: colors.textMuted }]} numberOfLines={1}>{cell.label}</Text>
            <Text style={[text.sub, { color: color ?? colors.textHeading, fontWeight: '700' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {cell.value ?? '—'}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

// ── Signal glance ───────────────────────────────────────────────────────────

export interface SignalGlanceProps {
  /** e.g. 「訊號」. */
  label: string;
  /** The word for the reading, e.g. 「溫和偏多」. */
  word: string;
  reading: GaugeReading | null;
  trend?: GaugeTrend | null;
  ends?: { low: string; high: string } | null;
  /** A recent turn: a badge beside the word. Tapping it shows or hides `detail`. Null draws no badge. */
  turn?: { label: string; direction: 'up' | 'down'; detail?: string | null; accessibilityHint?: string } | null;
  testID?: string;
}

/**
 * The first thing under a stock's price: its signal as a word and a gauge,
 * and a badge when something recently turned. Short on purpose, so the price
 * chart stays on the first screen; the badge's explanation opens on tap.
 */
export function SignalGlance({ label, word, reading, trend, ends, turn, testID = 'signal-glance' }: SignalGlanceProps) {
  const { colors } = useUITheme();
  const text = useTileText();
  const [open, setOpen] = useState(false);
  const canExplain = !!turn?.detail;
  return (
    <View style={[styles.card, { backgroundColor: colors.card }]} testID={testID}>
      <View style={styles.head}>
        <View style={styles.flex} accessible accessibilityLabel={`${label}, ${word}`}>
          <Text style={[text.label, { color: colors.textMuted }]} numberOfLines={1}>{label}</Text>
          <Text style={[text.value, { color: colors.textHeading }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{word}</Text>
        </View>
        {turn ? (
          <Pressable
            onPress={canExplain ? () => setOpen((value) => !value) : undefined}
            disabled={!canExplain}
            hitSlop={10}
            accessibilityRole={canExplain ? 'button' : 'text'}
            accessibilityLabel={turn.label}
            accessibilityHint={canExplain ? turn.accessibilityHint : undefined}
            accessibilityState={canExplain ? { expanded: open } : undefined}
            testID={`${testID}-turn`}
          >
            <TurnBadge label={turn.label} direction={turn.direction} testID={`${testID}-badge`} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.gauge}><Gauge reading={reading} trend={trend} size="lg" ends={ends} testID={`${testID}-gauge`} /></View>
      {open && turn?.detail ? (
        <Text style={[text.sub, styles.detail, { color: colors.textMuted }]} testID={`${testID}-detail`}>{turn.detail}</Text>
      ) : null}
    </View>
  );
}

// ── Gauge rows ──────────────────────────────────────────────────────────────

export interface GaugeRow {
  key: string;
  /** e.g. 「一年區間」. */
  label: string;
  /** The word for the position, e.g. 「接近高點」; shown before the gauge. */
  word: string;
  /** Null draws the empty scale (no data). */
  reading: GaugeReading | null;
  /** True for a direction scale (weak to strong) that should take colour; places stay plain. */
  coloured?: boolean;
  onPress?: () => void;
  accessibilityHint?: string;
}

/** Where things sit, one per row: a label, a word and a small gauge. Places (ranges) are drawn without colour. */
export function GaugeRows({ rows, testID = 'gauge-rows' }: { rows: readonly GaugeRow[]; testID?: string }) {
  const { colors } = useUITheme();
  const text = useTileText();
  return (
    <View style={[styles.card, styles.rows, { backgroundColor: colors.card }]} testID={testID}>
      {rows.map((row, index) => {
        const body = (
          <>
            <Text style={[text.sub, styles.flex, { color: colors.textMuted }]} numberOfLines={1}>{row.label}</Text>
            <Text style={[text.sub, { color: colors.textHeading }]} numberOfLines={1}>{row.word}</Text>
            <Gauge reading={row.reading} size="sm" plain={!row.coloured} testID={`${testID}-${row.key}-gauge`} />
          </>
        );
        const style = [styles.gaugeRow, index > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border } : null];
        const label = `${row.label}, ${row.word}`;
        return row.onPress ? (
          <Pressable
            key={row.key} style={({ pressed }) => [style, pressed ? styles.pressed : null]} onPress={row.onPress}
            accessibilityRole="button" accessibilityLabel={label} accessibilityHint={row.accessibilityHint} testID={`${testID}-${row.key}`}
          >
            {body}
          </Pressable>
        ) : (
          <View key={row.key} style={style} accessible accessibilityLabel={label} testID={`${testID}-${row.key}`}>{body}</View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  strip: { flexDirection: 'row', gap: 6, marginTop: 6 },
  cell: { flex: 1, minWidth: 0, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 4, alignItems: 'center', gap: 1 },
  card: { borderRadius: TILE_RADIUS, paddingHorizontal: 12, paddingVertical: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gauge: { marginTop: 8 },
  detail: { marginTop: 8 },
  flex: { flex: 1, minWidth: 0 },
  rows: { paddingVertical: 2 },
  gaugeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  pressed: { opacity: 0.6 },
});
