import React, { memo, useMemo, useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { layoutBandChart, nearestPointIndex, xTickDateParts } from '../../mobile/valuation/band-chart';
import type { ValuationHistoryPoint, ValuationZone } from '../../mobile/valuation/valuation-v2';
import { ZONE_LABEL_KEY } from '../../mobile/valuation/zone-keys';
import { scaleSize, type UIStringKey } from './styles';
import { useUITheme } from './theme';

export type BandChartNumberFormat = (value: number, options: Intl.NumberFormatOptions) => string;

export interface ValuationBandChartProps {
  history: readonly ValuationHistoryPoint[];
  height?: number;
  /** Earnings filing dates, drawn as markers on the time axis. */
  earningsDates?: readonly string[];
  /** The app's price format (US `$12.30`, TW `12.30`). */
  formatPrice: (value: number) => string;
  /** The app's zone colour (TW draws below-range green with its own palette key). */
  zoneColor: (zone: ValuationZone | null | undefined) => string;
  /** Locale number format; default `toLocaleString`. */
  formatNumber?: BandChartNumberFormat;
  /** Locale date format; payload dates are calendar days, so the kit adds `timeZone: 'UTC'`. */
  formatDate?: (iso: string, options: Intl.DateTimeFormatOptions) => string;
  testID?: string;
}

const defaultNumber: BandChartNumberFormat = (value, options) => value.toLocaleString(undefined, options);
const defaultDate = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString(undefined, options);
const fill = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce((text, [key, value]) => text.split(`{${key}}`).join(value), template);

/** Price line over the fair-value band. Touch and drag reads one week's values. */
export const ValuationBandChart = memo(function ValuationBandChart({
  history,
  height = 220,
  earningsDates = [],
  formatPrice,
  zoneColor,
  formatNumber = defaultNumber,
  formatDate = defaultDate,
  testID,
}: ValuationBandChartProps) {
  const { colors, t, readingScale } = useUITheme();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const layout = useMemo(() => layoutBandChart(history, { width, height }), [history, width, height]);
  const tickDateParts = useMemo(() => xTickDateParts(history), [history]);
  const day = (iso: string, options: Intl.DateTimeFormatOptions) => formatDate(iso, { ...options, timeZone: 'UTC' });
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const onTouch = (event: GestureResponderEvent) => {
    if (layout) setActive(nearestPointIndex(layout, event.nativeEvent.locationX));
  };

  const shown = layout ? layout.points[Math.min(active ?? layout.points.length - 1, layout.points.length - 1)] : null;
  const earningsX = useMemo(() => {
    if (!layout) return [];
    const first = layout.points[0].point.date;
    const last = layout.points[layout.points.length - 1].point.date;
    return earningsDates.filter((date) => date >= first && date <= last).map((date) => {
      const index = layout.points.findIndex((item) => item.point.date >= date);
      return layout.points[index < 0 ? layout.points.length - 1 : index].x;
    });
  }, [layout, earningsDates]);

  const caption = { fontSize: scaleSize(12, readingScale), fontWeight: '600' as const, letterSpacing: 0.4, color: colors.textMuted };
  const body = { fontSize: scaleSize(14, readingScale), lineHeight: scaleSize(21, readingScale), color: colors.text };
  const gap = shown ? (shown.point.price / shown.point.base - 1) * 100 : 0;
  const signedPct = `${gap > 0 ? '+' : ''}${formatNumber(gap, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

  return (
    <View testID={testID}>
      {shown ? (
        <View style={styles.readout} accessibilityLiveRegion="polite">
          <Text style={caption}>{day(shown.point.date, { year: 'numeric', month: 'short', day: 'numeric' })}</Text>
          <Text style={body}>
            {fill(t('valuationPro.chart.readout'), {
              price: formatPrice(shown.point.price),
              low: formatPrice(shown.point.low),
              high: formatPrice(shown.point.high),
            })}
          </Text>
          <Text style={[caption, { color: zoneColor(shown.point.zone) }]}>
            {t(ZONE_LABEL_KEY[shown.point.zone] as UIStringKey)}
            {' · '}
            {fill(t('valuationPro.gapVsMedian'), { value: signedPct })}
          </Text>
        </View>
      ) : null}
      <View
        onLayout={onLayout}
        style={{ height }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={onTouch}
        onResponderMove={onTouch}
        onResponderRelease={() => setActive(null)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('valuationPro.chart.a11y')}
      >
        {layout ? (
          <Svg width={width} height={height}>
            {layout.yTicks.map((tick) => (
              <React.Fragment key={tick.value}>
                <Line x1={layout.plot.left} x2={layout.plot.right} y1={tick.y} y2={tick.y} stroke={colors.border} strokeWidth={StyleSheet.hairlineWidth} />
                <SvgText x={layout.plot.right + 4} y={tick.y + 4} fontSize={10} fill={colors.textMuted}>
                  {formatNumber(tick.value, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                </SvgText>
              </React.Fragment>
            ))}
            <Path d={layout.bandPath} fill={colors.accent} fillOpacity={0.16} />
            <Path d={layout.medianPath} stroke={colors.accent} strokeWidth={1} strokeDasharray="4 3" fill="none" />
            <Path d={layout.pricePath} stroke={colors.text} strokeWidth={1.8} fill="none" strokeLinejoin="round" />
            {earningsX.map((x, index) => (
              <Circle key={`${x}-${index}`} cx={x} cy={layout.plot.bottom} r={3} fill={colors.textMuted} />
            ))}
            {layout.xTicks.map((tick, index) => (
              <SvgText
                key={tick.date}
                x={tick.x}
                y={layout.plot.bottom + 14}
                fontSize={10}
                fill={colors.textMuted}
                textAnchor={index === 0 ? 'start' : index === layout.xTicks.length - 1 ? 'end' : 'middle'}
              >
                {day(tick.date, tickDateParts)}
              </SvgText>
            ))}
            {shown ? (
              <>
                <Line x1={shown.x} x2={shown.x} y1={layout.plot.top} y2={layout.plot.bottom} stroke={colors.textMuted} strokeWidth={StyleSheet.hairlineWidth} />
                <Circle cx={shown.x} cy={shown.yPrice} r={4} fill={zoneColor(shown.point.zone)} stroke={colors.card} strokeWidth={1.5} />
              </>
            ) : null}
          </Svg>
        ) : null}
      </View>
      <View style={styles.legend}>
        <LegendItem color={colors.text} label={t('valuationPro.chart.price')} textStyle={caption} />
        <LegendItem color={colors.accent} label={t('valuationPro.chart.range')} textStyle={caption} band />
        <LegendItem color={colors.textMuted} label={t('valuationPro.chart.earnings')} textStyle={caption} dot />
      </View>
    </View>
  );
});

function LegendItem({ color, label, textStyle, band, dot }: { color: string; label: string; textStyle: object; band?: boolean; dot?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[dot ? styles.legendDot : styles.legendSwatch, { backgroundColor: color, opacity: band ? 0.35 : 1 }]} />
      <Text style={textStyle}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  readout: { marginBottom: 8, gap: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 14, height: 4, borderRadius: 2 },
  legendDot: { width: 6, height: 6, borderRadius: 3 },
});
