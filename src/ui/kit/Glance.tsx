import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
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

// ── Glance card ─────────────────────────────────────────────────────────────

export interface GlanceCardProps {
  /** Question 1: where it is now. */
  now: {
    label: string;
    /** The word for the reading, e.g. 「溫和偏多」. */
    word: string;
    reading: GaugeReading | null;
    trend?: GaugeTrend | null;
    ends?: { low: string; high: string } | null;
  };
  /** Question 2: what just happened. `turn` null shows `quiet` in plain text. */
  recent: {
    label: string;
    turn: { label: string; direction: 'up' | 'down'; detail?: string | null } | null;
    quiet: string;
  };
  /** Question 3: the longer view. */
  periods: { label: string; cells: readonly PeriodCell[] };
  /** App-specific rows after the three questions (e.g. TW monthly revenue). */
  extra?: readonly { key: string; label: string; node: React.ReactNode }[];
  testID?: string;
}

/**
 * A stock in three questions, always in the same order: where it is now (a
 * gauge), what just happened (a turn badge, or a quiet line when nothing
 * did), and the longer view (a period strip). Same card in every app.
 */
export function GlanceCard({ now, recent, periods, extra, testID = 'glance-card' }: GlanceCardProps) {
  const { colors } = useUITheme();
  const text = useTileText();
  const rule = { borderTopColor: colors.border };
  return (
    <View style={[styles.card, { backgroundColor: colors.card }]} testID={testID}>
      <View
        accessible
        accessibilityLabel={`${now.label}, ${now.word}`}
        testID={`${testID}-now`}
      >
        <Text style={[text.label, { color: colors.textMuted }]} numberOfLines={1}>{now.label}</Text>
        <Text style={[text.value, { color: colors.textHeading }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{now.word}</Text>
        <View style={styles.gauge}><Gauge reading={now.reading} trend={now.trend} size="lg" ends={now.ends} testID={`${testID}-gauge`} /></View>
      </View>

      <View style={[styles.row, rule]} testID={`${testID}-recent`}>
        <Text style={[text.label, { color: colors.textMuted }]} numberOfLines={1}>{recent.label}</Text>
        {recent.turn ? (
          <View style={styles.turnLine}>
            <TurnBadge label={recent.turn.label} direction={recent.turn.direction} testID={`${testID}-turn`} />
            {recent.turn.detail ? <Text style={[text.sub, styles.flex, { color: colors.textMuted }]} numberOfLines={2}>{recent.turn.detail}</Text> : null}
          </View>
        ) : (
          <Text style={[text.sub, styles.quiet, { color: colors.textMuted }]} numberOfLines={2} testID={`${testID}-quiet`}>{recent.quiet}</Text>
        )}
      </View>

      <View style={[styles.row, rule]}>
        <Text style={[text.label, { color: colors.textMuted }]} numberOfLines={1}>{periods.label}</Text>
        <PeriodStrip cells={periods.cells} testID={`${testID}-periods`} />
      </View>

      {(extra ?? []).map((item) => (
        <View key={item.key} style={[styles.row, rule]} testID={`${testID}-extra-${item.key}`}>
          <Text style={[text.label, { color: colors.textMuted }]} numberOfLines={1}>{item.label}</Text>
          <View style={styles.extra}>{item.node}</View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  strip: { flexDirection: 'row', gap: 6, marginTop: 6 },
  cell: { flex: 1, minWidth: 0, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 4, alignItems: 'center', gap: 1 },
  card: { borderRadius: TILE_RADIUS, paddingHorizontal: 12, paddingVertical: 12 },
  gauge: { marginTop: 8 },
  row: { marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  turnLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  flex: { flex: 1, minWidth: 0 },
  quiet: { marginTop: 4 },
  extra: { marginTop: 4 },
});
