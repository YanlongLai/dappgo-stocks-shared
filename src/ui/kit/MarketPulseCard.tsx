import React, { memo, useEffect, useRef, useState } from 'react';
import { Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import {
  resolvePulseText, type MarketPulseModel, type PulseText, type PulseThen, type PulseTile, type PulseTranslate,
} from '../../mobile/market/market-pulse';
import { keepLineEnd } from '../../mobile/i18n/card-text';
import { FLIP_MS, FlipCard, FlipHint } from './FlipCard';
import { InfoCard } from './InfoCard';
import { pulseColors } from './market-pulse-style';
import { SparkLine } from './SparkLine';
import { rowLabel } from './TapRow';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { TrendLine } from './TrendLine';
import { useLargeText } from './useLargeText';
import { estimateTextWidth } from './zone-meter';

export interface MarketPulseCardProps {
  /** `marketPulseModel(readMarketPulse(data.market_pulse))`. The card is hidden for null or without tiles. Any tiles will do. */
  model: MarketPulseModel | null;
  /** Session date and state, from the app: 「12/14 收盤」. On both sides. */
  sessionText: string;
  /** The app's translator for the keys in the model and `MARKET_PULSE_KEYS`. */
  t: PulseTranslate;
  /** Indicator shown first on the back. Default: the first tile. */
  defaultTileId?: string;
  defaultFlipped?: boolean;
  onFlippedChange?: (flipped: boolean) => void;
  /** An indicator was opened from its tile, or chosen in the segmented control. */
  onSelectTile?: (id: string, from: 'tile' | 'segment') => void;
  testID?: string;
}

const SPARK_HEIGHT = 28;
const GROOVE = 4;
const SEGMENT_PAD = 4;

const useStyles = createThemedStyles(({ colors, isDark, readingScale: r }) => {
  const c = pulseColors(colors, isDark);
  return {
    head: { fontSize: scaleSize(16, r), lineHeight: scaleSize(22, r), fontWeight: '700', color: colors.textHeading, marginBottom: 12 },
    grid: { gap: 10 },
    row: { flexDirection: 'row', gap: 10 },
    tile: { flex: 1, minWidth: 0, minHeight: 44, padding: 12, borderRadius: 12, backgroundColor: c.well },
    tileAlone: { flex: 0, flexBasis: 'auto' },
    name: { fontSize: scaleSize(12, r), color: c.muted },
    value: { fontSize: scaleSize(17, r), fontWeight: '700', color: c.text, fontVariant: ['tabular-nums'], marginTop: 2 },
    spark: { height: SPARK_HEIGHT, marginTop: 6, marginBottom: 4 },
    word: { fontSize: scaleSize(12, r), fontWeight: '600', color: c.text },
    delta: { fontSize: scaleSize(12, r), color: c.muted, fontVariant: ['tabular-nums'] },
    foot: { marginTop: 'auto', paddingTop: 12, alignItems: 'flex-end' },
    segments: { flexDirection: 'row', flexWrap: 'wrap', padding: GROOVE, borderRadius: 12, backgroundColor: c.well, marginBottom: 12 },
    segment: { minHeight: 44, paddingHorizontal: SEGMENT_PAD, paddingVertical: 6, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
    segmentOn: { backgroundColor: c.accent },
    segmentText: { fontSize: scaleSize(13, r), fontWeight: '600', color: c.muted, textAlign: 'center' },
    segmentTextOn: { color: c.onAccent },
    then: { flexDirection: 'row', gap: 8, marginTop: 10 },
    thenLarge: { flexDirection: 'column' },
    cell: { flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5, borderColor: c.well, backgroundColor: c.well },
    cellLarge: { flex: 0, flexBasis: 'auto' },
    cellNow: { borderColor: c.accent },
    cellHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    cellLabel: { flexShrink: 1, fontSize: scaleSize(12, r), color: c.muted },
    cellValue: { fontSize: scaleSize(16, r), fontWeight: '700', color: c.text, fontVariant: ['tabular-nums'] },
    dot: { width: 9, height: 9, borderRadius: 4.5, borderWidth: 2, borderColor: c.accent },
    dotSolid: { backgroundColor: c.accent },
    // No lineHeight: with one, iOS cut the second line (「…」) when the turned card rounded the text's height to pixels.
    say: { fontSize: scaleSize(14, r), color: colors.text, marginTop: 10 },
  } as const;
});

type Resolve = (text: PulseText) => string;

const Tile = memo(function Tile({ tile, text, hint, alone, onOpen, testID }: {
  tile: PulseTile; text: Resolve; hint: string; alone: boolean; onOpen: (id: string) => void; testID: string;
}) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const c = pulseColors(theme.colors, theme.isDark);
  const [width, setWidth] = useState(0);
  const [name, value, word, delta] = [tile.name, tile.value, tile.word, tile.delta].map(text);
  return (
    <TouchableOpacity
      activeOpacity={0.7} onPress={() => onOpen(tile.id)} style={[s.tile, alone && s.tileAlone]} testID={`${testID}-tile-${tile.id}`}
      accessibilityRole="button" accessibilityLabel={rowLabel([name, value, word, delta])} accessibilityHint={hint}
    >
      <Text style={s.name}>{name}</Text>
      <Text style={s.value}>{value}</Text>
      <View style={s.spark} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? <SparkLine prices={[...tile.spark]} mode={tile.chart.kind} color={c.accent} width={width} height={SPARK_HEIGHT} strokeWidth={2} fill={false} endpoint /> : null}
      </View>
      <Text style={s.word}>{word}</Text>
      <Text style={[s.delta, tile.deltaTone && { color: c[tile.deltaTone] }]}>{delta}</Text>
    </TouchableOpacity>
  );
});

/** One line of equal segments; two per line when a label would not fit, one when not even its longest word would. */
function Segments({ tiles, selected, text, onSelect, testID }: { tiles: readonly PulseTile[]; selected: string; text: Resolve; onSelect: (id: string) => void; testID: string }) {
  const s = useStyles(useUITheme());
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(300);
  const labels = tiles.map((x) => text(x.tab));
  const fits = (words: readonly string[], perLine: number) =>
    Math.max(...words.map((x) => estimateTextWidth(x, s.segmentText.fontSize * fontScale))) + SEGMENT_PAD * 2 <= (width - GROOVE * 2) / perLine;
  const perLine = fits(labels, tiles.length) ? tiles.length : fits(labels.flatMap((x) => x.split(/\s+/)), 2) ? 2 : 1;
  return (
    // Takes the touches that land between two segments, so a near miss never turns the card.
    <View style={s.segments} accessibilityRole="tablist" onStartShouldSetResponder={() => true} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} testID={`${testID}-segments`}>
      {tiles.map((x) => {
        const on = x.id === selected;
        return (
          <TouchableOpacity
            key={x.id} activeOpacity={0.7} onPress={() => onSelect(x.id)} style={[s.segment, { width: `${100 / perLine}%` }, on && s.segmentOn]}
            accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={text(x.tab)} testID={`${testID}-segment-${x.id}`}
          >
            <Text style={[s.segmentText, on && s.segmentTextOn]}>{text(x.tab)}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Then({ cells, text, large }: { cells: readonly PulseThen[]; text: Resolve; large: boolean }) {
  const s = useStyles(useUITheme());
  return (
    <View style={[s.then, large && s.thenLarge]}>
      {cells.map((cell) => (
        <View key={cell.key} accessible accessibilityLabel={rowLabel([text(cell.label), text(cell.value)])} style={[s.cell, large && s.cellLarge, cell.now && s.cellNow]}>
          <View style={s.cellHead}>
            {cell.dot ? <View style={[s.dot, cell.dot === 'solid' && s.dotSolid]} /> : null}
            <Text style={s.cellLabel}>{text(cell.label)}</Text>
          </View>
          <Text style={s.cellValue}>{text(cell.value)}</Text>
        </View>
      ))}
    </View>
  );
}

function Back({ tile, tiles, text, sessionText, large, draw, drawDelayMs, onSelect, testID }: {
  tile: PulseTile; tiles: readonly PulseTile[]; text: Resolve; sessionText: string; large: boolean;
  draw: boolean; drawDelayMs: number; onSelect: (id: string) => void; testID: string;
}) {
  const s = useStyles(useUITheme());
  const { chart, today } = tile;
  return (
    <InfoCard kind="chart" title={text(tile.name)} subtitle={[sessionText, today != null && text(today)].filter(Boolean).join(' · ')} right={<FlipHint label={text({ key: 'marketPulse.showFront' })} />}>
      {tiles.length > 1 ? <Segments tiles={tiles} selected={tile.id} text={text} onSelect={onSelect} testID={testID} /> : null}
      <TrendLine
        key={tile.id} mode={chart.kind} values={chart.values} endLabel={text(chart.endLabel)} name={chart.name != null ? text(chart.name) : undefined}
        second={chart.second && { values: chart.second.values, name: text(chart.second.name), endLabel: text(chart.second.endLabel) }}
        reference={chart.reference && { value: chart.reference.value, label: text(chart.reference.label) }}
        band={chart.band && { from: chart.band.from, label: text(chart.band.label), lowLabel: chart.band.lowLabel != null ? text(chart.band.lowLabel) : undefined }}
        domain={chart.domain} markers={chart.markers} firstLabel={text(chart.firstLabel)} lastLabel={text(chart.lastLabel)}
        accessibilityLabel={text(chart.summary)} draw={draw} drawDelayMs={drawDelayMs} testID={`${testID}-chart`}
      />
      <Then cells={tile.then} text={text} large={large} />
      <Text style={s.say}>{text(tile.say)}</Text>
    </InfoCard>
  );
}

/**
 * Market indicators. Front: one sentence and a tile per indicator (now,
 * a month's sparkline, the change). A tile turns the card to that
 * indicator's trend; the tabs there switch without turning; a tap anywhere
 * else turns it back.
 */
function MarketPulseCardImpl({
  model, sessionText, t, defaultTileId, defaultFlipped = false, onFlippedChange, onSelectTile, testID = 'market-pulse',
}: MarketPulseCardProps) {
  const s = useStyles(useUITheme());
  const large = useLargeText();
  const [flipped, setFlipped] = useState(defaultFlipped);
  const [selected, setSelected] = useState(defaultTileId);
  const [turning, setTurning] = useState(false);
  const drawn = useRef(new Set<string>());
  const tiles = model?.tiles ?? [];
  const tile = tiles.find((x) => x.id === selected) ?? tiles[0];
  const id = tile?.id;
  // Each trend draws itself the first time it is seen only.
  useEffect(() => { if (flipped && id != null) drawn.current.add(id); }, [flipped, id]);
  if (model == null || tile == null) return null;

  const text: Resolve = (x) => resolvePulseText(x, t);
  const flip = (next: boolean) => { setTurning(next); setFlipped(next); onFlippedChange?.(next); };
  const open = (next: string) => { setSelected(next); onSelectTile?.(next, 'tile'); flip(true); };
  const select = (next: string) => { if (next === tile.id) return; setTurning(false); setSelected(next); onSelectTile?.(next, 'segment'); };
  const hint = text({ key: 'marketPulse.showTrend' });
  const perRow = large ? 1 : 2;
  const rows = Array.from({ length: Math.ceil(tiles.length / perRow) }, (_, i) => tiles.slice(i * perRow, (i + 1) * perRow));

  return (
    <FlipCard
      rank={4} flipped={flipped} onFlippedChange={flip} labels={{ showBack: hint, showFront: text({ key: 'marketPulse.showFront' }) }} testID={testID}
      front={(
        <InfoCard kind="market" title={text({ key: 'marketPulse.title' })} subtitle={`${sessionText} · ${text(model.subtitle)}`}>
          <Text style={s.head} accessibilityLabel={text(model.head)}>{keepLineEnd(text(model.head))}</Text>
          <View style={s.grid}>
            {rows.map((row) => (
              <View key={row[0].id} style={large ? null : s.row}>
                {row.map((x) => <Tile key={x.id} tile={x} text={text} hint={hint} alone={large} onOpen={open} testID={testID} />)}
              </View>
            ))}
          </View>
          <View style={s.foot}><FlipHint label={hint} /></View>
        </InfoCard>
      )}
      back={(
        <Back
          tile={tile} tiles={tiles} text={text} sessionText={sessionText} large={large} onSelect={select} testID={testID}
          draw={!drawn.current.has(tile.id)} drawDelayMs={turning ? FLIP_MS / 2 : 0}
        />
      )}
    />
  );
}

export const MarketPulseCard = memo(MarketPulseCardImpl);
