import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GAUGE_SEGMENTS, type GaugeReading, type GaugeTrend } from '../../mobile/gauge/gauge';
import { useTileText } from './Tiles';
import { useUITheme, type UIColors } from './theme';

export type GaugeSize = 'lg' | 'md' | 'sm';

export interface GaugeProps {
  /** Where the marker sits; null draws the empty scale (no data). */
  reading: GaugeReading | null | undefined;
  /**
   * Where the reading was. Large and medium gauges draw a hollow dot there and a line to the marker, so
   * direction and distance (speed) show without a word; small gauges leave it to arrows beside their label.
   */
  trend?: GaugeTrend | null;
  /** lg: the verdict; md: a tile; sm: a list row (fixed 64-pt width). */
  size?: GaugeSize;
  /**
   * No colour at all: for a scale that is a place, not good or bad (where the price sits in its
   * valuation range or its one-year range). The marker still shows the position.
   */
  plain?: boolean;
  /** Words under the two ends, e.g. 「弱」「強」. Large gauges only need them once per screen. */
  ends?: { low: string; high: string } | null;
  /** Read by screen readers. Leave out when the word is already in the parent's label. */
  accessibilityLabel?: string;
  testID?: string;
}

const DIMENSIONS: Record<GaugeSize, { track: number; marker: number; width?: number }> = {
  lg: { track: 10, marker: 18 },
  md: { track: 6, marker: 14 },
  sm: { track: 4, marker: 10, width: 64 },
};

/** A 0–1 position as a CSS percentage, rounded so float noise never reaches a style. */
const pct = (position: number): `${number}%` => `${Math.round(position * 10000) / 100}%`;

/**
 * Colour of the marker's segment. The middle is never coloured, so colour on
 * a gauge always means "not ordinary". Uses the app's price colours: in the
 * TW app (red = up) the strong end is red.
 */
export function gaugeSegmentColor(reading: GaugeReading, colors: UIColors): { color: string; opacity: number } | null {
  if (reading.tone === 'neutral') return null;
  const strong = reading.tone === 'positive' || reading.tone === 'mild_positive';
  const mild = reading.tone === 'mild_positive' || reading.tone === 'mild_negative';
  return { color: strong ? colors.positive : colors.negative, opacity: mild ? 0.55 : 1 };
}

/**
 * The shared indicator: five segments, one marker. Left is always weak, few
 * or bearish and right is strong, many or bullish; only the segment under
 * the marker takes colour. The word that goes with it belongs to the parent
 * (a tile's value, a row's meta), so the gauge itself has no text but the
 * optional end labels.
 */
export const Gauge = memo(function Gauge({ reading, trend, size = 'md', plain, ends, accessibilityLabel, testID = 'gauge' }: GaugeProps) {
  const { colors } = useUITheme();
  const text = useTileText();
  const d = DIMENSIONS[size];
  const fill = reading && !plain ? gaugeSegmentColor(reading, colors) : null;
  const trail = reading && trend && trend.pace > 0 && size !== 'sm' ? trend : null;
  const ghost = Math.max(8, d.marker - 4);
  return (
    <View
      style={d.width ? { width: d.width } : styles.stretch}
      accessible={!!accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={!accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
      testID={testID}
    >
      <View style={[styles.scale, { height: d.marker, paddingHorizontal: d.marker / 2 }]}>
        <View style={styles.track}>
          {Array.from({ length: GAUGE_SEGMENTS }, (_, index) => {
            const lit = !!reading && reading.segment === index && !!fill;
            return (
              <View
                key={index}
                style={[
                  styles.segment,
                  { height: d.track, borderRadius: d.track / 2 },
                  lit ? { backgroundColor: fill!.color, opacity: fill!.opacity } : { backgroundColor: colors.textMuted, opacity: 0.22 },
                ]}
                testID={lit ? `${testID}-lit` : undefined}
              />
            );
          })}
        </View>
        {reading ? (
          <View style={[styles.rail, { left: d.marker / 2, right: d.marker / 2 }]} pointerEvents="none">
            {trail ? (
              <>
                <View
                  style={[
                    styles.trail,
                    {
                      left: pct(Math.min(trail.from, reading.position)),
                      width: pct(Math.abs(reading.position - trail.from)),
                      top: (d.marker - 2) / 2, backgroundColor: colors.textMuted,
                    },
                  ]}
                  testID={`${testID}-trail`}
                />
                <View
                  style={[
                    styles.marker,
                    {
                      left: pct(trail.from), marginLeft: -ghost / 2, top: (d.marker - ghost) / 2,
                      width: ghost, height: ghost, borderRadius: ghost / 2, borderWidth: 1.5,
                      backgroundColor: colors.card, borderColor: colors.textMuted,
                    },
                  ]}
                  testID={`${testID}-ghost`}
                />
              </>
            ) : null}
            <View
              style={[
                styles.marker,
                {
                  left: pct(reading.position), marginLeft: -d.marker / 2,
                  width: d.marker, height: d.marker, borderRadius: d.marker / 2,
                  // Small gauges: the marker covers its whole segment, so the marker carries the colour.
                  backgroundColor: size === 'sm' && fill ? fill.color : colors.textHeading, borderColor: colors.card,
                },
              ]}
              testID={`${testID}-marker`}
            />
          </View>
        ) : null}
      </View>
      {ends ? (
        <View style={styles.ends}>
          <Text style={[text.label, { color: colors.textMuted }]} numberOfLines={1}>{ends.low}</Text>
          <Text style={[text.label, { color: colors.textMuted }]} numberOfLines={1}>{ends.high}</Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  stretch: { alignSelf: 'stretch' },
  scale: { justifyContent: 'center' },
  track: { flexDirection: 'row', gap: 2 },
  segment: { flex: 1 },
  rail: { position: 'absolute', top: 0, bottom: 0 },
  marker: { position: 'absolute', top: 0, borderWidth: 2 },
  trail: { position: 'absolute', height: 2, borderRadius: 1 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
});
