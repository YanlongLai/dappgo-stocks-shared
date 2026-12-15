import React, { memo, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSvgId } from './CardGlow';
import { readableInk, withAlpha } from './contrast';
import { rowLabel } from './TapRow';
import { createThemedStyles, scaleSize, useUITheme, type UITheme } from './theme';
import {
  clampPosition, estimateTextWidth, labelLeft, meterColors, meterZone, placeMarks, tickLabelsFit, type MeterZone, type ZoneMeterKind,
} from './zone-meter';

export interface ZoneMeterMark {
  key: string;
  label: string;
  /** 0..1 along the bar. */
  position: number;
  /** Filled in the accent colour. */
  highlight?: boolean;
}

interface ZoneMeterBase {
  /**
   * `direction`: fall / neutral / rise in the app's fall and rise colours.
   * `valuation`: low / fair / high in teal / slate / amber, the same in every market.
   */
  kind: ZoneMeterKind;
  /** Under the bar, left / middle / right: 偏空 / 中性 / 偏多, or three prices. */
  labels: { low: string; mid: string; high: string };
  /** Spoken summary. Default: what the meter shows, in the app's own labels. */
  accessibilityLabel?: string;
  testID?: string;
}

export type ZoneMeterProps = ZoneMeterBase & (
  | {
    /** 0..1 along the bar; for a price against its range use `valuationMeterPosition`. */
    position: number;
    /** Value over the knob, e.g. 「現在 $182.40」. */
    bubble?: string;
    /** Which label lights up. Default: the third of the bar the knob is in. */
    zone?: MeterZone;
    marks?: never;
  }
  | { marks: readonly ZoneMeterMark[]; position?: never; bubble?: never; zone?: never }
);

const ZONES: readonly MeterZone[] = ['low', 'mid', 'high'];
const KNOB = 18;
const HALO = 28;
const TRACK = 6;
const FILL_GLOW = 14;
const MARK_PAD = 6;
const STEM = 9;
/** A bubble may stick out this far past the bar, so its arrow still meets the knob at the ends. */
const BUBBLE_OVERHANG = 8;
/** Used until the first layout pass. */
const ASSUMED_WIDTH = 300;

const useStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  bubbleLine: { alignItems: 'flex-start' },
  bubble: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 11 },
  // Text in the card colour on an ink made to read on that card: the same 4.5:1 both ways.
  bubbleText: { fontSize: scaleSize(12, r), fontWeight: '700', color: colors.card, fontVariant: ['tabular-nums'], textAlign: 'center' },
  arrow: {
    width: 0, height: 0, marginLeft: -5, marginBottom: 1, borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 5,
    borderLeftColor: 'transparent', borderRightColor: 'transparent',
  },
  bar: { height: KNOB, justifyContent: 'center' },
  halo: { position: 'absolute', top: (KNOB - HALO) / 2, width: HALO, height: HALO, marginLeft: -HALO / 2, borderRadius: HALO / 2, alignItems: 'center', justifyContent: 'center' },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, borderWidth: 3, backgroundColor: colors.card },
  ticks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 1, marginBottom: 2 },
  tick: { width: 1, height: 4, backgroundColor: withAlpha(colors.textMuted, 0.5) },
  noTick: { height: 6 },
  // The middle label keeps its width, the outer two share the rest: it stays centred under its tick.
  labels: { flexDirection: 'row', gap: 8 },
  outerLabel: { flex: 1, minWidth: 0 },
  shrinkLabel: { flexShrink: 1 },
  labelsApart: { justifyContent: 'space-between' },
  midLabel: { flexShrink: 0 },
  midBelow: { textAlign: 'center', marginTop: 2 },
  label: { fontSize: scaleSize(12, r), color: colors.textMuted, fontVariant: ['tabular-nums'] },
  labelOn: { fontWeight: '700' },
  segments: { flexDirection: 'row', gap: 3, height: TRACK },
  segment: { flex: 1, borderRadius: TRACK / 2 },
  mark: {
    position: 'absolute', paddingHorizontal: MARK_PAD - 1, paddingVertical: 1, borderRadius: 6, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.card,
  },
  markText: { fontSize: scaleSize(11, r), fontWeight: '700', color: colors.textMuted },
  stem: { position: 'absolute', bottom: 0, width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: colors.textMuted },
}) as const);

type Styles = ReturnType<typeof useStyles>;
const pct = (n: number): `${number}%` => `${n * 100}%`;

function DirectionTrack({ theme, position, ink, barWidth }: { theme: UITheme; position: number | null; ink: string; barWidth: number }) {
  const id = useSvgId('zone');
  const { negative, positive, textMuted } = theme.colors;
  const from = position == null ? 0.5 : Math.min(position, 0.5);
  const width = position == null ? 0 : Math.abs(position - 0.5);
  const toRight = position != null && position > 0.5;
  const top = (FILL_GLOW - TRACK) / 2;
  return (
    // On Android the drawing keeps its old size when the bar gets another width (the phone is turned): draw it anew.
    <Svg key={Math.round(barWidth)} width="100%" height={FILL_GLOW}>
      <Defs>
        <LinearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={negative} stopOpacity={0.34} />
          <Stop offset="0.5" stopColor={textMuted} stopOpacity={0.22} />
          <Stop offset="1" stopColor={positive} stopOpacity={0.34} />
        </LinearGradient>
        <LinearGradient id={`${id}f`} x1={toRight ? '0' : '1'} y1="0" x2={toRight ? '1' : '0'} y2="0">
          <Stop offset="0" stopColor={ink} stopOpacity={0.2} />
          <Stop offset="1" stopColor={ink} stopOpacity={1} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y={top} width="100%" height={TRACK} rx={TRACK / 2} fill={`url(#${id}t)`} />
      {width > 0 ? (
        <>
          <Rect x={pct(from)} y="0" width={pct(width)} height={FILL_GLOW} rx={FILL_GLOW / 2} fill={`url(#${id}f)`} fillOpacity={0.14} />
          <Rect x={pct(from)} y={top} width={pct(width)} height={TRACK} rx={TRACK / 2} fill={`url(#${id}f)`} />
        </>
      ) : null}
    </Svg>
  );
}

/** Three zones: one bar with steps under the knob, three separate pieces under marks. */
function ValuationTrack({ theme, s, split }: { theme: UITheme; s: Styles; split: boolean }) {
  return (
    <View style={[s.segments, !split && { gap: 0, borderRadius: TRACK / 2, overflow: 'hidden' }]}>
      {ZONES.map((z) => <View key={z} style={[s.segment, !split && { borderRadius: 0 }, { backgroundColor: withAlpha(meterColors('valuation', z, theme.colors).fill, 0.45) }]} />)}
    </View>
  );
}

/** The three words under the bar; the middle one takes its own line when they would not fit side by side. */
function TickLabels({ labels, zone, ink, width, s }: { labels: ZoneMeterBase['labels']; zone: MeterZone | null; ink: string; width: number; s: Styles }) {
  const { fontScale } = useWindowDimensions();
  const font = s.label.fontSize * fontScale;
  const fits = tickLabelsFit(labels, width, font);
  const outer = fits ? s.outerLabel : s.shrinkLabel;
  const text = (z: MeterZone, style: object) => <Text key={z} style={[s.label, style, z === zone && [s.labelOn, { color: ink }]]}>{labels[z]}</Text>;
  return (
    <>
      <View style={[s.labels, !fits && s.labelsApart]}>
        {text('low', outer)}
        {fits ? text('mid', s.midLabel) : null}
        {text('high', [outer, { textAlign: 'right' }])}
      </View>
      {fits ? null : text('mid', s.midBelow)}
    </>
  );
}

type Size = { w: number; h: number };
const sizeOf = (e: LayoutChangeEvent): Size => ({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
/**
 * The same size but for pixel rounding, which depends on where a label stands. A label placed by its own width has to
 * ignore that: otherwise the new width moves it, the new place changes its width again, and the page redraws for ever.
 */
const near = (a: number, b: number) => Math.abs(a - b) <= 1;

function Marks({ marks, width, theme, s, testID }: { marks: readonly (ZoneMeterMark & { at: number })[]; width: number; theme: UITheme; s: Styles; testID: string }) {
  const { fontScale } = useWindowDimensions();
  const [sizes, setSizes] = useState<Readonly<Record<string, Size>>>({});
  const font = s.markText.fontSize * fontScale;
  // A label's measured size counts only for the text and font it was measured with.
  const idOf = (m: ZoneMeterMark) => `${m.key}|${m.label}|${font}`;
  const size = marks.map((m) => sizes[idOf(m)] ?? { w: Math.min(width, estimateTextWidth(m.label, font) + MARK_PAD * 2), h: font * 1.25 + 4 });
  const { placed, lanes } = placeMarks(marks.map((m, i) => ({ position: m.at, width: size[i].w })), width);
  const laneHeight = Math.max(...size.map((x) => x.h)) + 3;
  const ink = readableInk(theme.colors.accent, theme.colors.card);
  const bottomOf = (lane: number) => STEM + lane * laneHeight;
  return (
    <View style={{ height: bottomOf(lanes) }}>
      {marks.map((m, i) => (
        <View key={m.key} testID={`${testID}-stem-${m.key}`} style={[s.stem, { left: pct(m.at), height: bottomOf(placed[i].lane) + 2 }, m.highlight && { backgroundColor: ink }]} />
      ))}
      {marks.map((m, i) => (
        <View
          key={m.key}
          testID={`${testID}-mark-${m.key}`}
          onLayout={(e) => {
            const next = sizeOf(e);
            const id = idOf(m);
            setSizes((cur) => (cur[id] && near(cur[id].w, next.w) && near(cur[id].h, next.h) ? cur : { ...cur, [id]: next }));
          }}
          style={[s.mark, { maxWidth: width, left: placed[i].left, bottom: bottomOf(placed[i].lane) }, m.highlight && { backgroundColor: ink, borderColor: ink }]}
        >
          <Text style={[s.markText, m.highlight && { color: theme.colors.card }]}>{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

function Bubble({ text, at, width, ink, s, testID }: { text: string; at: number; width: number; ink: string; s: Styles; testID: string }) {
  const { fontScale } = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const w = measured ?? estimateTextWidth(text, s.bubbleText.fontSize * fontScale) + 16;
  return (
    <>
      <View style={s.bubbleLine}>
        <View
          testID={`${testID}-bubble`}
          onLayout={(e) => {
            const next = sizeOf(e).w;
            setMeasured((cur) => (cur != null && near(cur, next) ? cur : next));
          }}
          style={[s.bubble, { maxWidth: width, backgroundColor: ink, left: labelLeft(at, width, Math.min(w, width), BUBBLE_OVERHANG) }]}
        >
          <Text style={s.bubbleText}>{text}</Text>
        </View>
      </View>
      <View style={[s.arrow, { left: pct(at), borderTopColor: ink }]} />
    </>
  );
}

/**
 * One bar for "where does it stand": market direction or valuation, as one
 * knob with a value bubble, or as several labelled marks. Replaces the plain
 * RangePositionBar on 2.1.0 pages. Renders nothing for a missing position.
 */
function ZoneMeterImpl(props: ZoneMeterProps) {
  const { kind, labels, accessibilityLabel, testID = 'zone-meter' } = props;
  const theme = useUITheme();
  const s = useStyles(theme);
  const [barWidth, setBarWidth] = useState(0);
  const width = barWidth || ASSUMED_WIDTH;
  const at = props.marks ? null : clampPosition(props.position);
  const marks = (props.marks ?? []).flatMap((m) => {
    const p = clampPosition(m.position);
    return p == null ? [] : [{ ...m, at: p }];
  });
  if (at == null && marks.length === 0) return null;

  const zone = at == null ? null : (props.zone ?? meterZone(at));
  const { ink, fill } = meterColors(kind, zone ?? 'mid', theme.colors);
  const spoken = accessibilityLabel ?? (zone != null
    ? rowLabel(props.bubble === labels[zone] ? [labels[zone]] : [props.bubble, labels[zone]])
    : marks.map((m) => `${m.label}: ${labels[meterZone(m.at)]}`).join(', '));

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken} testID={testID} onLayout={(e) => setBarWidth(sizeOf(e).w)}>
      {marks.length > 0 ? <Marks marks={marks} width={width} theme={theme} s={s} testID={testID} /> : null}
      {at != null && props.bubble ? <Bubble text={props.bubble} at={at} width={width} ink={ink} s={s} testID={testID} /> : null}
      <View style={at != null && s.bar}>
        {kind === 'direction'
          ? <View style={marks.length > 0 && { marginVertical: (TRACK - FILL_GLOW) / 2 }}><DirectionTrack theme={theme} position={at} ink={fill} barWidth={barWidth} /></View>
          : <ValuationTrack theme={theme} s={s} split={marks.length > 0} />}
        {at != null ? (
          <View style={[s.halo, { left: pct(at), backgroundColor: withAlpha(fill, 0.18) }]} testID={`${testID}-knob`}>
            <View style={[s.knob, { borderColor: ink }]} />
          </View>
        ) : null}
      </View>
      {at != null ? <View style={s.ticks}>{ZONES.map((z) => <View key={z} style={s.tick} />)}</View> : <View style={s.noTick} />}
      <TickLabels labels={labels} zone={zone} ink={ink} width={width} s={s} />
    </View>
  );
}

export const ZoneMeter = memo(ZoneMeterImpl);
