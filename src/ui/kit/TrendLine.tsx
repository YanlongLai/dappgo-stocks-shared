import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { trendColors } from './market-pulse-style';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { useReduceMotionSetting } from './useReduceMotion';
import { estimateTextWidth, tickLabelsFit } from './zone-meter';

export interface TrendLineProps {
  /** Oldest first. A null is bridged by the line and leaves a gap between bars. Fewer than two values draw nothing. */
  values: readonly (number | null)[];
  /** `bars`: one bar per value, the last one in full colour. */
  mode?: 'line' | 'bars';
  /** Beside the last point, e.g. 「71%」. */
  endLabel: string;
  /** Name over the end label; for a chart with two lines. */
  name?: string;
  second?: { values: readonly (number | null)[]; name: string; endLabel: string };
  /** Dashed line. Its meaning stands in the row under the chart, never on the data. */
  reference?: { value: number; label: string };
  /** Fixed axis. Without it the axis follows the data. */
  domain?: readonly [number, number];
  /** Indexes of `values` with a hollow dot (last month, last week). */
  markers?: readonly number[];
  /** Tinted zone from `from` to the top of the axis, named at the left; `lowLabel` names the bottom of the axis. */
  band?: { from: number; label: string; lowLabel?: string };
  /** First and last date. */
  firstLabel: string;
  lastLabel: string;
  /** What the picture shows, in words. */
  accessibilityLabel: string;
  /** Draws the line from left to right when it first appears. Never with Reduce Motion. Default true. */
  draw?: boolean;
  /** Wait before drawing, e.g. until a card has turned. */
  drawDelayMs?: number;
  testID?: string;
}

export const TREND_DRAW_MS = 900;
/** If the Reduce Motion setting cannot be read by then, the chart just appears. */
const SETTING_WAIT_MS = 300;
const PLOT_HEIGHT = 114;
const PAD = 8;
const DOT = 5;
/** The width estimate is an average; bold digits and 「%」 run wider. */
const WIDTH_SLACK = 1.2;
/** Used until the first layout pass. */
const ASSUMED_WIDTH = 300;

const known = (s: readonly (number | null)[]): number[] => s.filter((v): v is number => v != null && Number.isFinite(v));

/** Bottom and top of the axis: the data, and the reference line when there is one, with some air. */
export function trendDomain(series: readonly (readonly (number | null)[])[], reference?: number): [number, number] {
  const all = [...series.flatMap(known), ...(reference == null ? [] : [reference])];
  if (all.length === 0) return [0, 1];
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const pad = (hi - lo) * 0.1 || Math.abs(hi) * 0.01 || 1;
  return [lo - pad, hi + pad];
}

/** Tops of one or two end labels centred on their points: inside the plot, and never over each other. */
export function endLabelTops(points: readonly number[], labelHeight: number, plotHeight: number): number[] {
  const clamp = (top: number) => Math.max(0, Math.min(plotHeight - labelHeight, top));
  const tops = points.map((y) => clamp(y - labelHeight / 2));
  if (tops.length < 2 || Math.abs(tops[0] - tops[1]) >= labelHeight) return tops;
  const upper = points[0] <= points[1] ? 0 : 1;
  const top = Math.max(0, Math.min(plotHeight - labelHeight * 2, (tops[0] + tops[1] - labelHeight) / 2));
  return upper === 0 ? [top, top + labelHeight] : [top + labelHeight, top];
}

const useStyles = createThemedStyles(({ colors, readingScale: r }) => {
  const c = trendColors(colors);
  return {
    end: { fontSize: scaleSize(12, r), lineHeight: scaleSize(15, r), fontWeight: '700', color: c.text, fontVariant: ['tabular-nums'] },
    endPair: { fontWeight: '500' },
    side: { position: 'absolute', left: 0, fontSize: scaleSize(11, r), lineHeight: scaleSize(14, r), fontWeight: '600', color: c.muted },
    caption: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 4 },
    note: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, flexShrink: 1 },
    noteBelow: { marginTop: 2 },
    small: { flexShrink: 1, fontSize: scaleSize(11, r), color: c.muted, fontVariant: ['tabular-nums'] },
  } as const;
});

/** 0 → 1 once. Holds at 0 only while the Reduce Motion setting is being read. */
function useDrawIn(draw: boolean, delay: number): Animated.Value {
  const [wanted] = useState(draw);
  const progress = useRef(new Animated.Value(wanted ? 0 : 1)).current;
  const started = useRef(false);
  const reduceMotion = useReduceMotionSetting();
  useEffect(() => {
    if (!wanted) return undefined;
    if (reduceMotion == null) {
      const timer = setTimeout(() => { started.current = true; progress.setValue(1); }, SETTING_WAIT_MS);
      return () => clearTimeout(timer);
    }
    if (reduceMotion) { started.current = true; progress.stopAnimation(); progress.setValue(1); return undefined; }
    if (!started.current) {
      started.current = true;
      Animated.timing(progress, { toValue: 1, duration: TREND_DRAW_MS, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
    return undefined;
    // The delay belongs to the first appearance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, reduceMotion, progress]);
  useEffect(() => () => progress.stopAnimation(), [progress]);
  return progress;
}

/**
 * The trend of one indicator: a line (or bars) up to now, with its value at
 * the end, an optional second line, dashed reference, panic zone and hollow
 * dots for last month and last week.
 */
function TrendLineImpl({
  values, mode = 'line', endLabel, name, second, reference, domain, markers = [], band,
  firstLabel, lastLabel, accessibilityLabel, draw = true, drawDelayMs = 0, testID = 'trend-line',
}: TrendLineProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const c = trendColors(theme.colors);
  const { fontScale } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const progress = useDrawIn(draw, drawDelayMs);
  if (known(values).length < 2) return null;

  const width = measured || ASSUMED_WIDTH;
  const endFont = s.end.fontSize * fontScale;
  const sideFont = s.side.fontSize * fontScale;
  const endTexts = [endLabel, ...(second ? [name ?? '', second.name, second.endLabel] : [])];
  const right = Math.min(width * 0.4, Math.max(...endTexts.map((x) => estimateTextWidth(x, endFont))) * WIDTH_SLACK + DOT + 6);
  const left = band ? Math.min(width * 0.3, Math.max(...[band.label, band.lowLabel ?? ''].map((x) => estimateTextWidth(x, sideFont))) * WIDTH_SLACK + 6) : 0;
  const endHeight = s.end.lineHeight * fontScale * (second ? 2 : 1);
  const height = Math.max(PLOT_HEIGHT, second ? endHeight * 2 : 0);
  const plotRight = Math.max(left + 1, width - right);

  const [lo, hi] = domain ?? trendDomain(second ? [values, second.values] : [values], reference?.value);
  const y = (v: number) => PAD + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo || 1)) * (height - PAD * 2);
  const floor = mode === 'bars' ? height : height - PAD / 2;
  const slot = (plotRight - left) / values.length;
  const x = (i: number) => (mode === 'bars' ? left + slot * (i + 0.5) : left + 3 + (i / (values.length - 1)) * (plotRight - left - 3));
  const pathOf = (line: readonly (number | null)[]) => line
    .flatMap((v, i) => (v == null || !Number.isFinite(v) ? [] : [`${x(i).toFixed(1)} ${y(v).toFixed(1)}`]))
    .map((p, i) => (i ? 'L' : 'M') + p).join(' ');
  const path = pathOf(values);
  const lines = [
    { values, color: c.line, name, endLabel },
    ...(second ? [{ ...second, color: c.second }] : []),
  ].map((l) => { const at = l.values.reduce<number>((found, v, i) => (v != null ? i : found), 0); return { ...l, at, endY: y(l.values[at] ?? lo) }; });
  const tops = endLabelTops(lines.map((l) => l.endY), endHeight, height);

  const ref = reference ? (
    <Svg key="ref" style={StyleSheet.absoluteFill} width={width} height={height}>
      <Line testID={`${testID}-reference`} x1={left} x2={plotRight} y1={y(reference.value)} y2={y(reference.value)} stroke={c.muted} strokeWidth={1} strokeDasharray="3 4" />
    </Svg>
  ) : null;
  const slide = (from: number) => ({ transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] });
  const noteFits = reference != null && tickLabelsFit({ low: firstLabel, mid: `${reference.label}${'　'.repeat(2)}`, high: lastLabel }, plotRight - left, sideFont);
  const note = reference ? (
    <View style={[s.note, !noteFits && s.noteBelow]}>
      <Svg width={17} height={2} style={st.sample}><Line x1={0} x2={17} y1={1} y2={1} stroke={c.muted} strokeWidth={1} strokeDasharray="3 4" /></Svg>
      <Text style={s.small}>{reference.label}</Text>
    </View>
  ) : null;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} testID={testID} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      <View style={{ height }}>
        {band ? (
          <>
            <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
              <Rect testID={`${testID}-band`} x={left} y={y(hi)} width={plotRight - left} height={y(band.from) - y(hi)} rx={4} fill={c.warn} opacity={0.14} />
            </Svg>
            <Text style={[s.side, { color: c.warn, top: (y(hi) + y(band.from)) / 2 - (s.side.lineHeight * fontScale) / 2 }]}>{band.label}</Text>
            {band.lowLabel ? <Text style={[s.side, { bottom: PAD }]}>{band.lowLabel}</Text> : null}
          </>
        ) : null}
        {mode === 'line' ? ref : null}
        {/* Two layers sliding against each other uncover the line from the left: native driver, no SVG props animated. */}
        <Animated.View style={[st.window, { width, height }, slide(-width)]} testID={`${testID}-draw`}>
          <Animated.View style={slide(width)}>
            <Svg width={width} height={height}>
              {mode === 'bars' ? values.map((v, i) => (v == null ? null : (
                <Rect key={i} x={x(i) - slot * 0.31} y={Math.min(y(v), floor - 2)} width={slot * 0.62} height={Math.max(2, floor - y(v))} rx={1.5} fill={c.line} opacity={i === lines[0].at ? 1 : 0.4} />
              ))) : (
                <>
                  {!second && !band ? <Path d={`${path} L${x(lines[0].at)} ${floor} L${x(0)} ${floor}Z`} fill={c.line} opacity={0.13} /> : null}
                  {lines.map((l) => <Path key={l.color} d={pathOf(l.values)} fill="none" stroke={l.color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />)}
                  {markers.map((i) => {
                    const v = values[i];
                    return v == null ? null : <Circle key={i} testID={`${testID}-marker-${i}`} cx={x(i)} cy={y(v)} r={4.5} fill={c.surface} stroke={c.line} strokeWidth={2} />;
                  })}
                  {lines.map((l) => <Circle key={l.color} cx={x(l.at)} cy={l.endY} r={second ? 4.5 : DOT} fill={l.color} />)}
                </>
              )}
            </Svg>
          </Animated.View>
        </Animated.View>
        {mode === 'bars' ? ref : null}
        {lines.map((l, i) => (
          <View key={l.color} style={[st.end, { left: plotRight + DOT + 4, top: tops[i] }]} testID={`${testID}-end-${i}`}>
            {second ? <Text style={[s.end, { color: l.color }]}>{l.name}</Text> : null}
            <Text style={[s.end, second && s.endPair]}>{l.endLabel}</Text>
          </View>
        ))}
      </View>
      <View style={[s.caption, { marginLeft: left, width: plotRight - left }]}>
        <Text style={s.small}>{firstLabel}</Text>
        {noteFits ? note : null}
        <Text style={[s.small, { textAlign: 'right' }]}>{lastLabel}</Text>
      </View>
      {noteFits ? null : note}
    </View>
  );
}

export const TrendLine = memo(TrendLineImpl);

const st = StyleSheet.create({
  window: { overflow: 'hidden' },
  end: { position: 'absolute', right: 0 },
  sample: { flexShrink: 0 },
});
