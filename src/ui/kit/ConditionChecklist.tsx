import React, { memo, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ConditionVerdict } from '../../mobile/signals/condition-board';
import { Card } from './Card';
import { DisclaimerNote } from './QuietNotes';
import { hairlineColor, tileTextStyles } from './styles';
import { createThemedStyles, scaleSize, useUITheme, type UIColors } from './theme';

/**
 * 條件清單 card: which conditions hold today and how each one did in the
 * engine's backtest. One look for US, TW and Options; each app passes its
 * own translated rows. It shows conditions and levels only, never buy/sell.
 *
 *   <ConditionChecklistCard title="3 of 6 conditions met" asOf="2026-12-07"
 *     rows={rows} labels={{ met: 'Met', notMet: 'Not met' }}
 *     invalidation={{ label: 'Picture changes below', value: '$276.40 (-3.9%)', note: 'Based on …' }}
 *     footnote="Tags show …" disclaimer="Not investment advice.">
 *     <ConditionBlock><ConditionMetricRow items={…} /></ConditionBlock>   // optional app extras
 *   </ConditionChecklistCard>
 */

export interface ConditionChecklistRow {
  key: string;
  /** Translated condition, e.g. "Above 20- and 50-day averages". */
  label: string;
  met: boolean;
  verdict: ConditionVerdict;
  /** Translated verdict tag, e.g. "Has edge". */
  verdictLabel: string;
  /** Optional second line, e.g. what the backtest found ("Lower 5-day return followed"). */
  hint?: string;
  /**
   * The condition holds but points down (「不利條件」): drawn with a neutral
   * warning mark and `labels.adverse`, never the check. Not the palette's
   * positive/negative (price up/down, swapped in Taiwan).
   * Pass `ConditionItem.adverse`. Keep `met` false for such a row.
   */
  adverse?: boolean;
}

export interface ConditionChecklistCardProps {
  /** Translated headline, e.g. "3 of 6 conditions met". */
  title: string;
  /** Data date shown at the right of the headline. */
  asOf?: string | null;
  rows: readonly ConditionChecklistRow[];
  /** Spoken state of a row; `adverse` is also shown under an adverse row. */
  labels: { met: string; notMet: string; adverse?: string };
  /**
   * Market-wide conditions, the same for every stock that day (e.g. VIX),
   * shown as their own titled group above the stock's rows. They are not
   * part of the "N of M" headline, which counts the stock's own conditions.
   */
  market?: { title: string; rows: readonly ConditionChecklistRow[] } | null;
  /** App-specific blocks (metrics, levels) between the headline and the list. */
  children?: ReactNode;
  /** The level at which the current picture stops holding. */
  invalidation?: { label: string; value: string; note?: string } | null;
  /** How to read the verdict tags. */
  footnote?: string;
  /** The app's "not investment advice" sentence. */
  disclaimer?: string;
  /** Prefix for the card's test ids. Default "signal-board". */
  testID?: string;
}

/**
 * Tag colour. Never the palette's positive / negative: those mean price up /
 * down and are swapped between markets (red is up in Taiwan), so a red or
 * green tag would read as a price direction. An edge takes the accent, a
 * reverse the heading colour (both in bold); the rest stay quiet.
 */
export function conditionVerdictColor(
  verdict: ConditionVerdict,
  colors: Pick<UIColors, 'accent' | 'textHeading' | 'text' | 'textMuted'>,
): string {
  if (verdict === 'edge') return colors.accent;
  if (verdict === 'reverse') return colors.textHeading;
  if (verdict === 'weak') return colors.text;
  return colors.textMuted;
}

const useChecklistStyles = createThemedStyles(({ colors, isDark, readingScale: r }) => {
  const tile = tileTextStyles(r);
  return {
    headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
    adverse: { fontWeight: '600', color: colors.textHeading },
    title: { flexShrink: 1, fontSize: scaleSize(17, r), fontWeight: '700', color: colors.textHeading },
    asOf: { fontSize: scaleSize(12, r), fontVariant: ['tabular-nums'], color: colors.textMuted },
    block: {
      marginTop: 12, paddingTop: 12, gap: 6,
      borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: hairlineColor(colors, isDark),
    },
    metricRow: { flexDirection: 'row', gap: 12 },
    metric: { flex: 1, minWidth: 0 },
    metricLabel: { ...tile.label, color: colors.textMuted },
    metricValue: { marginTop: 2, fontSize: scaleSize(14, r), fontWeight: '600', fontVariant: ['tabular-nums'], color: colors.textHeading },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: scaleSize(24, r) },
    rowText: { flex: 1, minWidth: 0 },
    rowLabel: { fontSize: scaleSize(14, r), lineHeight: scaleSize(19, r) },
    tag: { fontSize: scaleSize(12, r), fontWeight: '500' },
    tagStrong: { fontWeight: '700' },
    invRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
    invLabel: { flexShrink: 1, fontSize: scaleSize(14, r), color: colors.textMuted },
    invValue: { fontSize: scaleSize(14, r), fontWeight: '600', fontVariant: ['tabular-nums'], color: colors.textHeading },
    small: { fontSize: scaleSize(12, r), lineHeight: scaleSize(16, r), color: colors.textMuted },
    foot: { marginTop: 10 },
    disclaimer: { marginTop: 8, marginBottom: 0 },
  } as const;
});

/** A hairline-separated block inside the card. */
export const ConditionBlock = memo(function ConditionBlock({ children, testID }: { children: ReactNode; testID?: string }) {
  const s = useChecklistStyles(useUITheme());
  return <View style={s.block} testID={testID}>{children}</View>;
});

/** Up to three label / number pairs in one row. */
export const ConditionMetricRow = memo(function ConditionMetricRow({
  items,
}: { items: readonly { label: string; value: string }[] }) {
  const s = useChecklistStyles(useUITheme());
  if (items.length === 0) return null;
  return (
    <View style={s.metricRow}>
      {items.map((m) => (
        <View key={m.label} style={s.metric} accessible accessibilityLabel={`${m.label}, ${m.value}`}>
          <Text style={s.metricLabel} numberOfLines={1}>{m.label}</Text>
          <Text style={s.metricValue} numberOfLines={1} adjustsFontSizeToFit>{m.value}</Text>
        </View>
      ))}
    </View>
  );
});

function ConditionChecklistCardImpl({
  title, asOf, rows, labels, market, children, invalidation, footnote, disclaimer, testID = 'signal-board',
}: ConditionChecklistCardProps) {
  const theme = useUITheme();
  const s = useChecklistStyles(theme);
  const { colors } = theme;
  const renderRow = (c: ConditionChecklistRow) => (
    <View
      key={c.key}
      style={s.row}
      testID={`${testID}-cond-${c.key}`}
      accessible
      accessibilityLabel={[
        c.label,
        c.adverse ? labels.adverse ?? labels.notMet : c.met ? labels.met : labels.notMet,
        c.verdictLabel,
        c.hint,
      ].filter(Boolean).join(', ')}
    >
      {theme.icon({
        name: c.adverse ? 'alert-circle-outline' : c.met ? 'checkmark-circle' : 'ellipse-outline',
        size: scaleSize(16, theme.readingScale),
        color: c.adverse ? colors.textHeading : c.met ? colors.accent : colors.textMuted,
      })}
      <View style={s.rowText}>
        <Text style={[s.rowLabel, { color: c.met || c.adverse ? colors.textHeading : colors.textMuted }]}>{c.label}</Text>
        {c.adverse && labels.adverse ? (
          <Text style={[s.small, s.adverse]} testID={`${testID}-adverse-${c.key}`}>{labels.adverse}</Text>
        ) : null}
        {c.hint ? <Text style={s.small}>{c.hint}</Text> : null}
      </View>
      <Text style={[s.tag, (c.verdict === 'edge' || c.verdict === 'reverse') && s.tagStrong, { color: conditionVerdictColor(c.verdict, colors) }]}>{c.verdictLabel}</Text>
    </View>
  );

  return (
    <Card testID={`${testID}-card`}>
      <View style={s.headRow}>
        <Text style={s.title} accessibilityRole="header" testID={`${testID}-count`}>{title}</Text>
        {asOf ? <Text style={s.asOf}>{asOf}</Text> : null}
      </View>

      {children}

      {market && market.rows.length > 0 ? (
        <View style={s.block} testID={`${testID}-market`}>
          <Text style={s.metricLabel}>{market.title}</Text>
          {market.rows.map(renderRow)}
        </View>
      ) : null}

      {rows.length > 0 ? <View style={s.block}>{rows.map(renderRow)}</View> : null}

      {invalidation ? (
        <View style={s.block} testID={`${testID}-invalidation`}>
          <View style={s.invRow}>
            <Text style={s.invLabel}>{invalidation.label}</Text>
            <Text style={s.invValue}>{invalidation.value}</Text>
          </View>
          {invalidation.note ? <Text style={s.small}>{invalidation.note}</Text> : null}
        </View>
      ) : null}

      {footnote ? <Text style={[s.small, s.foot]}>{footnote}</Text> : null}
      {disclaimer ? <DisclaimerNote text={disclaimer} style={s.disclaimer} /> : null}
    </Card>
  );
}

/** The one conditions card for every DappGo app. */
export const ConditionChecklistCard = memo(ConditionChecklistCardImpl);
