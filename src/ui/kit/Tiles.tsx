import React, { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { CardFooter, PressableCard, TapHint, type CardKind } from '../tiles/PressableCard';
import type { ActionCardTheme } from '../tiles/ActionCard';
import { tileGridColumns, tileWidth, type TileSize } from '../../utils/tile-grid';
import { packTiles, spanWidth } from '../../utils/tile-pack';
import { TILE_GAP, TILE_RADIUS, tileRowHeight, tileTextStyles, type TileText } from './styles';
import { scaleSize, useUITheme } from './theme';

/** Tile text styles at the current app's reading scale. */
export function useTileText(): TileText {
  const { readingScale } = useUITheme();
  return useMemo(() => tileTextStyles(readingScale), [readingScale]);
}

/** This app's colours for the shared ActionCard. */
export function useActionCardTheme(): ActionCardTheme {
  const { colors } = useUITheme();
  const text = useTileText();
  return useMemo(() => ({
    card: colors.card,
    cardPressed: colors.cardElevated,
    border: colors.border,
    textHeading: colors.textHeading,
    textMuted: colors.textMuted,
    accent: colors.accent,
    text: { label: text.label, rowTitle: text.rowTitle, sub: text.sub, value: text.value },
  }), [colors, text]);
}

// ── Tile ────────────────────────────────────────────────────────────────────

export interface TileProps {
  /** Small label at the top, e.g. "Median IV". */
  label: string;
  /** Main value, e.g. "42.3%". */
  value: string;
  /** One status line under the value. */
  sub?: string | null;
  valueColor?: string;
  subColor?: string;
  /** Pixel width from TileGrid. */
  width: number;
  /** Lines the status line may use (wide tiles use 2). */
  subLines?: number;
  onPress?: () => void;
  /** Where a tap goes, read by screen readers. Give one with every onPress. */
  /** Replaces the spoken label, value and sub (e.g. to add what the children show). */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** 'list' or 'detail' show 「›」 and the footer; 'static' is not tappable. Defaults to 'detail' with onPress. */
  kind?: CardKind;
  /** Footer line: 「還有 N 筆 ›」 (list) or 「查看今日報告 ›」 (detail). */
  footer?: string | null;
  /** 3-pt colour bar on the left edge (e.g. the valuation zone). */
  accentColor?: string | null;
  testID?: string;
  children?: React.ReactNode;
}

/** One dashboard tile: label → main value → one status line. The tile is the only frame. */
export const Tile = memo(function Tile({
  label, value, sub, valueColor, subColor, width, subLines = 1, onPress, accessibilityLabel, accessibilityHint, kind, footer, accentColor, testID, children,
}: TileProps) {
  const { colors, readingScale: r } = useUITheme();
  const text = useTileText();
  // Large text: labels and status lines wrap; the value shrinks to fit rather than truncating.
  const big = useWindowDimensions().fontScale >= 1.5;
  const tappable = !!onPress && kind !== 'static';
  const body = (
    <>
      <View style={styles.labelRow}>
        <Text style={[text.label, { fontSize: scaleSize(12, r) }, styles.flex, { color: colors.textMuted }]} numberOfLines={big ? 3 : 1}>{label}</Text>
        {tappable ? <TapHint /> : null}
      </View>
      <View style={styles.bottom}>
        <Text
          style={[text.value, { color: valueColor ?? colors.textHeading }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={big ? 0.45 : 0.7}
        >
          {value}
        </Text>
        {sub ? (
          <Text style={[text.sub, { color: subColor ?? colors.textMuted }]} numberOfLines={big ? subLines + 2 : subLines}>{sub}</Text>
        ) : null}
        {children}
        {tappable && footer ? <CardFooter text={footer} color={colors.accent} borderColor={colors.border} /> : null}
      </View>
    </>
  );
  const a11y = accessibilityLabel ?? [label, value, sub].filter(Boolean).join(', ');
  const style = [styles.tile, { width, minHeight: scaleSize(84, r), backgroundColor: colors.card }];
  if (!tappable) {
    return <View style={style} accessible accessibilityLabel={a11y} testID={testID}>{body}</View>;
  }
  // The whole tile is the target; PressableCard adds the press spring, the haptic and the button role.
  return (
    <PressableCard
      style={style}
      onPress={onPress!}
      pressedColor={colors.cardElevated}
      accessibilityLabel={footer ? `${a11y}, ${footer.replace(/\s*›$/, '')}` : a11y}
      accessibilityHint={accessibilityHint ?? label}
      accentColor={accentColor}
      testID={testID}
    >
      {body}
    </PressableCard>
  );
});

// ── TileGrid ────────────────────────────────────────────────────────────────

export interface TileGridItem {
  key: string;
  size: TileSize;
  /** Render the tile at the width it gets after row packing. */
  render: (width: number) => React.ReactNode;
}

export interface TileGridProps {
  /** Packed tiles: rows are always full (the last tile of a short row widens). Preferred. */
  items?: TileGridItem[];
  /** Legacy render prop: each tile takes its natural width. */
  children?: (widthFor: (size: TileSize) => number) => React.ReactNode;
  testID?: string;
}

/** Lays tiles out in 2, 3 or 4 columns by width, so tiles reflow on phone, foldable and iPad. */
export function TileGrid({ items, children, testID }: TileGridProps) {
  const [width, setWidth] = useState(0);
  // Large text: half as many columns (one on a phone) so numbers never break mid-value.
  const big = useWindowDimensions().fontScale >= 1.5;
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const next = Math.floor(event.nativeEvent.layout.width);
    setWidth((prev) => (prev === next ? prev : next));
  }, []);
  const widthFor = useCallback((size: TileSize) => tileWidth(size, width, { gap: TILE_GAP }), [width]);
  let content: React.ReactNode = null;
  if (width > 0) {
    if (items) {
      const columns = big ? Math.max(1, Math.floor(tileGridColumns(width) / 2)) : tileGridColumns(width);
      const packed = packTiles(items.map((item) => item.size), columns);
      content = items.map((item, index) => (
        <React.Fragment key={item.key}>{item.render(spanWidth(packed[index].span, columns, width, TILE_GAP))}</React.Fragment>
      ));
    } else if (children) {
      content = children(widthFor);
    }
  }
  return <View style={styles.grid} onLayout={onLayout} testID={testID}>{content}</View>;
}

// ── TileSection ─────────────────────────────────────────────────────────────

export interface TileSectionProps {
  /** Small label at the top ("Watchlist", "News"). Omit for a frame without a header. */
  label?: string;
  /** Short action at the right of the label ("See all"). */
  actionLabel?: string;
  onAction?: () => void;
  /** Element at the right of the label (counts, toggles). */
  right?: React.ReactNode;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** The one frame a list block gets: tile background and radius, a small label, rows split by hairlines. */
export function TileSection({ label, actionLabel, onAction, right, children, style, testID }: TileSectionProps) {
  const { colors } = useUITheme();
  const text = useTileText();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.frame, { backgroundColor: colors.card }, style]} testID={testID}>
      {label || right || actionLabel ? (
        <View style={styles.header}>
          {label ? (
            <Text style={[text.label, styles.flex, { color: colors.textMuted }]} numberOfLines={1} accessibilityRole="header">{label}</Text>
          ) : <View style={styles.flex} />}
          {right}
          {actionLabel && onAction ? (
            <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button" accessibilityLabel={actionLabel}>
              <Text style={[text.sub, { color: colors.accent }]}>{actionLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {items.map((child, index) => (
        <View
          key={(child as { key?: React.Key }).key ?? index}
          style={index > 0 ? [styles.divider, { borderTopColor: colors.border }] : undefined}
        >
          {child}
        </View>
      ))}
    </View>
  );
}

// ── TileRow ─────────────────────────────────────────────────────────────────

export interface TileRowProps {
  /** Main text: symbol, sector or headline. */
  title: string;
  /** One quiet line under the title: name, source · time. */
  meta?: string | null;
  /** Lines the title may use (headlines use 2–3). */
  titleLines?: number;
  /** Right column: main number (price, value). */
  value?: string | null;
  /** Right column: line under the value (change). */
  valueSub?: string | null;
  valueSubColor?: string;
  /** Colour for the main number (defaults to the heading colour). */
  valueColor?: string;
  titleColor?: string;
  /** Element before the title (star, rank). */
  leading?: React.ReactNode;
  /** Element between the title and the numbers (sparkline). */
  middle?: React.ReactNode;
  /** Fixed width for the numbers column so every row in a list lines up. */
  valueWidth?: number;
  /** Element after the numbers (verdict badge, chevron). */
  trailing?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

/** One row in a tile list: title/meta on the left, tabular numbers on the right. */
export const TileRow = memo(function TileRow({
  title, meta, titleLines = 1, value, valueSub, valueSubColor, valueColor, titleColor, leading, middle, trailing, valueWidth,
  onPress, onLongPress, accessibilityLabel, accessibilityHint, testID,
}: TileRowProps) {
  const { colors, readingScale } = useUITheme();
  const text = useTileText();
  // Large text: title on its own line, numbers and badges on the next; no sparkline.
  const big = useWindowDimensions().fontScale >= 1.5;
  const body = big ? (
    <View style={styles.stack}>
      <View style={styles.stackLine}>
        {leading}
        <View style={styles.text}>
          <Text style={[text.rowTitle, { color: titleColor ?? colors.textHeading }]} numberOfLines={titleLines + 1}>{title}</Text>
          {meta ? <Text style={[text.rowMeta, styles.meta, { color: colors.textMuted }]} numberOfLines={2}>{meta}</Text> : null}
        </View>
      </View>
      {value != null || valueSub != null || trailing ? (
        <View style={[styles.stackLine, styles.stackNumbers]}>
          {value != null ? <Text style={[text.rowNumber, { color: valueColor ?? colors.textHeading }]}>{value}</Text> : null}
          {valueSub != null ? <Text style={[text.sub, { color: valueSubColor ?? colors.textMuted }]}>{valueSub}</Text> : null}
          {trailing}
        </View>
      ) : null}
    </View>
  ) : (
    <>
      {leading}
      <View style={styles.text}>
        <Text style={[text.rowTitle, { color: titleColor ?? colors.textHeading }]} numberOfLines={titleLines}>{title}</Text>
        {meta ? <Text style={[text.rowMeta, styles.meta, { color: colors.textMuted }]} numberOfLines={1}>{meta}</Text> : null}
      </View>
      {middle}
      {value != null || valueSub != null ? (
        <View style={[styles.numbers, valueWidth ? { width: valueWidth } : null]}>
          {value != null ? <Text style={[text.rowNumber, { color: valueColor ?? colors.textHeading }]} numberOfLines={1}>{value}</Text> : null}
          {valueSub != null ? <Text style={[text.sub, { color: valueSubColor ?? colors.textMuted }]} numberOfLines={1}>{valueSub}</Text> : null}
        </View>
      ) : null}
      {trailing}
    </>
  );
  const label = accessibilityLabel ?? [title, meta, value, valueSub].filter(Boolean).join(', ');
  const rowStyle = [styles.row, { minHeight: tileRowHeight(readingScale) }];
  if (!onPress && !onLongPress) {
    return <View style={rowStyle} accessible accessibilityLabel={label} testID={testID}>{body}</View>;
  }
  return (
    <Pressable
      style={({ pressed }) => [rowStyle, pressed && { opacity: 0.6 }]}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={500}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      testID={testID}
    >
      {body}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  tile: { borderRadius: TILE_RADIUS, paddingHorizontal: 12, paddingVertical: 12, justifyContent: 'space-between' },
  labelRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1, minWidth: 0 },
  bottom: { marginTop: 8, gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: TILE_GAP, rowGap: TILE_GAP },
  frame: { borderRadius: TILE_RADIUS, paddingHorizontal: 12, paddingVertical: 4, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, paddingBottom: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  text: { flex: 1, minWidth: 0 },
  meta: { marginTop: 2 },
  numbers: { alignItems: 'flex-end', flexShrink: 0, minWidth: 72 },
  stack: { flex: 1, minWidth: 0, gap: 4 },
  stackLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stackNumbers: { flexWrap: 'wrap' },
});
