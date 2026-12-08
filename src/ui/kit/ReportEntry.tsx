import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tile } from './Tiles';
import { scaleSize, useUITheme, type UIColors } from './theme';

/** Tone of a market regime, as `regimeDisplay()` returns it. */
export type ReportEntryTone = 'positive' | 'mild_positive' | 'neutral' | 'mild_negative' | 'negative';

/** Colour of the regime word. Uses the app's price colours, so TW (red = up) follows its own palette. */
export function reportEntryToneColor(tone: ReportEntryTone | null | undefined, colors: UIColors): string {
  if (tone === 'positive' || tone === 'mild_positive') return colors.positive;
  if (tone === 'negative') return colors.negative;
  if (tone === 'mild_negative') return colors.gold;
  return colors.textHeading;
}

export interface ReportEntryLabels {
  /** Tile label, e.g. 「市場狀態」. */
  title: string;
  /** Value when there is no regime yet. */
  noData: string;
  /** Footer when today's report can open, e.g. 「查看今日報告 ›」. */
  reportFooter: string;
  reportHint: string;
  /** Footer when it cannot (stale data, no report date), e.g. 「打開 ›」. */
  fallbackFooter: string;
  fallbackHint: string;
}

export interface ReportEntryTileProps {
  /** Pixel width from TileGrid. */
  width: number;
  /** Translated regime word, e.g. 「風險規避」. */
  regime?: string | null;
  tone?: ReportEntryTone | null;
  /** One or two lines under the regime: today's one-line summary. */
  line?: string | null;
  /** Opens today's report. Leave out when there is no report to open. */
  onOpenReport?: () => void;
  /** Where the tile goes without a report (the app's Signals tab). */
  onFallback: () => void;
  labels: ReportEntryLabels;
  testID?: string;
}

/**
 * The dashboard's way into today's report: market regime, one summary line,
 * and a footer that says where the tap goes. With no report to open the tile
 * goes to `onFallback` and its footer says so, so the footer never promises a
 * report it will not show.
 */
export const ReportEntryTile = memo(function ReportEntryTile({
  width, regime, tone, line, onOpenReport, onFallback, labels, testID = 'tile-regime',
}: ReportEntryTileProps) {
  const { colors } = useUITheme();
  const canOpen = !!onOpenReport;
  return (
    <Tile
      width={width}
      label={labels.title}
      value={regime || labels.noData}
      valueColor={regime ? reportEntryToneColor(tone, colors) : colors.textHeading}
      sub={line || null}
      subLines={2}
      onPress={onOpenReport ?? onFallback}
      kind="detail"
      footer={canOpen ? labels.reportFooter : labels.fallbackFooter}
      accessibilityHint={canOpen ? labels.reportHint : labels.fallbackHint}
      testID={testID}
    />
  );
});

export interface CollapsibleListHeaderProps {
  title: string;
  /** Number of rows in the list, shown as 「title (N)」. */
  count?: number;
  expanded: boolean;
  onToggle: () => void;
  testID?: string;
}

/** One 44-pt row that opens and closes a long list (a report's per-stock details). */
export const CollapsibleListHeader = memo(function CollapsibleListHeader({
  title, count, expanded, onToggle, testID,
}: CollapsibleListHeaderProps) {
  const { colors, readingScale: r, icon } = useUITheme();
  const text = count != null ? `${title} (${count})` : title;
  return (
    <Pressable
      onPress={onToggle}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ expanded }}
      testID={testID}
    >
      <Text style={[styles.title, { fontSize: scaleSize(16, r), color: colors.textHeading }]} numberOfLines={1}>{text}</Text>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {icon({ name: expanded ? 'chevron-up' : 'chevron-down', size: 14, color: colors.textMuted })}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pressed: { opacity: 0.6 },
  title: { flex: 1, fontWeight: '700', letterSpacing: 0.3, paddingHorizontal: 4 },
});
