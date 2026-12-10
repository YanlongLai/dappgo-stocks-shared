import React, { memo } from 'react';
import { Text, View } from 'react-native';
import {
  RANGE_BAR_HIGH_AT, RANGE_BAR_LOW_AT, priceBand, rangePosition, valuationBandColor, valuationBandTint,
} from '../../mobile/valuation/zone-palette';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

export interface RangePositionBarProps {
  low: number;
  median: number;
  high: number;
  /** Current price (the marker). */
  price: number;
  /** End labels: 「偏低」 / 「偏高」. */
  labels: { low: string; high: string };
  /** Number format for the values under the bar (US `$`, TW none). */
  formatValue?: (value: number) => string;
  /** Spoken summary, e.g. 「價格 2,120，估值區間 1,511 到 2,434，中位數 2,036」. Default: the numbers. */
  accessibilityLabel?: string;
  testID?: string;
}

const MARKER = 14;

const useStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  endText: { fontSize: scaleSize(12, r), fontWeight: '600' },
  track: { height: MARKER, justifyContent: 'center' },
  bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden' },
  median: { position: 'absolute', width: 2, height: MARKER, marginLeft: -1, backgroundColor: colors.textMuted },
  marker: {
    position: 'absolute', width: MARKER, height: MARKER, borderRadius: MARKER / 2, marginLeft: -MARKER / 2,
    borderWidth: 2, borderColor: colors.card,
  },
  values: { height: scaleSize(18, r) + 4, marginTop: 4 },
  value: { position: 'absolute', width: 80, marginLeft: -40, textAlign: 'center', fontSize: scaleSize(12, r), color: colors.textMuted, fontVariant: ['tabular-nums'] },
}) as const);

/** The median's number is left out when it would sit on a range end's number (it stays in the spoken label). */
export function medianLabelFits(medianAt: number): boolean {
  return Math.abs(medianAt - RANGE_BAR_LOW_AT) >= 0.15 && Math.abs(medianAt - RANGE_BAR_HIGH_AT) >= 0.15;
}

const pct = (t: number) => `${(t * 100).toFixed(2)}%` as `${number}%`;

/**
 * 「位置條」: where the price sits against the valuation range. Three tinted
 * zones (偏低 blue, range grey, 偏高 orange), a tick at the median and a
 * marker for the price in its zone's colour; values under the range ends
 * and the median. Renders nothing for an unusable range.
 */
function RangePositionBarImpl({ low, median, high, price, labels, formatValue = String, accessibilityLabel, testID = 'range-bar' }: RangePositionBarProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const at = rangePosition(price, low, high);
  if (at == null) return null;
  const medianAt = rangePosition(median, low, high);
  const dark = theme.isDark;
  const band = priceBand(price, low, high);
  const spoken = accessibilityLabel ?? `${formatValue(price)}: ${formatValue(low)} – ${formatValue(high)}, ${formatValue(median)}`;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken} testID={testID}>
      <View style={s.ends}>
        <Text style={[s.endText, { color: valuationBandColor('below', dark) }]}>{labels.low}</Text>
        <Text style={[s.endText, { color: valuationBandColor('above', dark) }]}>{labels.high}</Text>
      </View>
      <View style={s.track}>
        <View style={s.bar}>
          <View style={{ flex: RANGE_BAR_LOW_AT, backgroundColor: valuationBandTint('below', dark) }} testID={`${testID}-below`} />
          <View style={{ flex: RANGE_BAR_HIGH_AT - RANGE_BAR_LOW_AT, backgroundColor: valuationBandTint('within', dark) }} testID={`${testID}-within`} />
          <View style={{ flex: 1 - RANGE_BAR_HIGH_AT, backgroundColor: valuationBandTint('above', dark) }} testID={`${testID}-above`} />
        </View>
        {medianAt != null ? <View style={[s.median, { left: pct(medianAt) }]} testID={`${testID}-median`} /> : null}
        <View style={[s.marker, { left: pct(at), backgroundColor: valuationBandColor(band, dark) }]} testID={`${testID}-marker`} />
      </View>
      <View style={s.values}>
        <Text style={[s.value, { left: pct(RANGE_BAR_LOW_AT) }]}>{formatValue(low)}</Text>
        {medianAt != null && medianLabelFits(medianAt) ? <Text style={[s.value, { left: pct(medianAt) }]} testID={`${testID}-median-value`}>{formatValue(median)}</Text> : null}
        <Text style={[s.value, { left: pct(RANGE_BAR_HIGH_AT) }]}>{formatValue(high)}</Text>
      </View>
    </View>
  );
}

export const RangePositionBar = memo(RangePositionBarImpl);
