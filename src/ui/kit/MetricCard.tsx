import React, { memo, useCallback, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import {
  cardShadow,
  hairlineColor,
  METRIC_GAP,
  METRIC_RADIUS,
  metricA11yLabel,
  metricColumns,
  metricColumnWidth,
  metricToneColor,
  metricValueSize,
  type MetricSize,
  type MetricTone,
} from './styles';
import { createThemedStyles, useUITheme } from './theme';
import { useIsTablet, useKitViewport } from './viewport';

export interface MetricCardProps {
  label: string;
  value: string;
  /** positive / negative add a direction arrow, so colour is never the only signal. */
  tone?: MetricTone;
  size?: MetricSize;
  /** Secondary line under the value, in muted text. */
  subLabel?: string;
  /** Let label and value wrap at large text sizes instead of truncating. */
  allowValueWrap?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const platform = Platform.OS === 'android' ? 'android' : 'ios';

const useMetricStyles = createThemedStyles(({ colors, isDark }) => ({
  card: {
    borderRadius: METRIC_RADIUS, borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10, paddingHorizontal: 10, alignItems: 'flex-start', justifyContent: 'center',
    backgroundColor: colors.card, borderColor: hairlineColor(colors, isDark),
    ...cardShadow(isDark, platform),
  },
  cardTablet: { paddingVertical: 16, paddingHorizontal: 16 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 3, color: colors.textMuted },
  labelTablet: { fontSize: 13 },
  valueRow: { flexDirection: 'row', alignItems: 'center' },
  arrow: { marginRight: 3 },
  subLabel: { fontSize: 12, marginTop: 2, color: colors.textMuted },
  subLabelTablet: { fontSize: 14 },
  value: { fontWeight: '700', letterSpacing: 0, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: METRIC_GAP },
}) as const);

function MetricCardImpl({ label, value, tone = 'neutral', size = 'md', subLabel, allowValueWrap = false, style, testID }: MetricCardProps) {
  const theme = useUITheme();
  const s = useMetricStyles(theme);
  const isTablet = useIsTablet();
  const color = metricToneColor(tone, theme.colors);
  const fontSize = metricValueSize(size, isTablet);
  const arrow = tone === 'positive' ? 'caret-up' : tone === 'negative' ? 'caret-down' : null;
  const direction = tone === 'positive' ? theme.t('a11y.metricPositive') : tone === 'negative' ? theme.t('a11y.metricNegative') : '';
  return (
    <View
      testID={testID}
      style={[s.card, isTablet && s.cardTablet, style]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={metricA11yLabel(label, value, direction) + (subLabel != null ? `, ${subLabel}` : '')}
    >
      <Text style={[s.label, isTablet && s.labelTablet]} numberOfLines={allowValueWrap ? undefined : 2}>{label}</Text>
      <View style={s.valueRow}>
        {arrow != null ? <View style={s.arrow}>{theme.icon({ name: arrow, size: Math.max(12, fontSize - 2), color })}</View> : null}
        <Text style={[s.value, { color, fontSize }]} numberOfLines={allowValueWrap ? undefined : 1}>{value}</Text>
      </View>
      {subLabel != null ? (
        <Text style={[s.subLabel, isTablet && s.subLabelTablet]} numberOfLines={allowValueWrap ? undefined : 2}>{subLabel}</Text>
      ) : null}
    </View>
  );
}

/** A labelled number with an optional up/down tone. */
export const MetricCard = memo(MetricCardImpl);

export interface MetricGridProps {
  children: ReactNode;
  /** Columns wanted; fewer are used when the pane or text size needs it. */
  columns?: 2 | 3 | 4;
  style?: StyleProp<ViewStyle>;
}

/** Wrapping grid for MetricCards that never squeezes a card below 116 pt. */
export function MetricGrid({ children, columns = 2, style }: MetricGridProps) {
  const s = useMetricStyles(useUITheme());
  const viewport = useKitViewport();
  const [measured, setMeasured] = useState<number | null>(null);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (Number.isFinite(w) && w > 0) setMeasured(w);
  }, []);
  const fit = metricColumns(columns, Math.min(viewport.width, measured ?? viewport.width), viewport.fontScale);
  const width = metricColumnWidth(fit);
  return (
    <View style={[s.grid, style]} onLayout={onLayout}>
      {React.Children.toArray(children).map((child, i) => (
        <View key={i} style={{ width }}>{child}</View>
      ))}
    </View>
  );
}
