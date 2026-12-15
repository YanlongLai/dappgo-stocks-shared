import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Polyline, Rect, Stop } from 'react-native-svg';

export interface SparkLineProps {
  /** Values to draw, oldest first. Fewer than two draws nothing. */
  prices: number[];
  /** Line colour (also the fill tint). */
  color: string;
  width?: number;
  height?: number;
  strokeWidth?: number;
  /** A dot on the last value, so the line reads as "up to now". */
  endpoint?: boolean;
  /** `bars`: one bar per value, the last one in full colour. For values that jump from day to day. */
  mode?: 'line' | 'bars';
  /** The soft gradient under the line. Default true. */
  fill?: boolean;
  /** Grouped summary when the sparkline stands alone (otherwise it is decorative). */
  accessibilityLabel?: string;
  /** Values at the bottom and top edge. Default: the lowest and highest price. Wider makes room for lines drawn over the chart (`sparkY`). */
  domain?: readonly [number, number];
}

const PADDING = 2;

/** The y of a value in a sparkline of this height. */
export function sparkY(value: number, height: number, [min, max]: readonly [number, number], padding = PADDING): number {
  return padding + (1 - (value - min) / (max - min || 1)) * (height - padding * 2);
}

/** Points for a sparkline that fills width × height, less the padding. */
export function sparkPoints(prices: readonly number[], width: number, height: number, padding = PADDING, domain?: readonly [number, number]): { points: string; fill: string; endX: number; endY: number } {
  if (prices.length < 2) return { points: '', fill: '', endX: 0, endY: 0 };
  const range = domain ?? ([Math.min(...prices), Math.max(...prices)] as const);
  const innerW = width - padding * 2;
  let endY = 0;
  const points = prices.map((v, i) => {
    const x = padding + (i / (prices.length - 1)) * innerW;
    const y = sparkY(v, height, range, padding);
    if (i === prices.length - 1) endY = y;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const endX = padding + innerW;
  return { points, fill: `${points} ${endX.toFixed(1)},${height} ${padding.toFixed(1)},${height}`, endX, endY };
}

function SparkBars({ values, color, width, height }: { values: readonly number[]; color: string; width: number; height: number }) {
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const slot = width / values.length;
  return (
    <Svg accessible={false} width={width} height={height}>
      {values.map((v, i) => {
        // The lowest value still shows as a short bar.
        const h = 3 + ((v - min) / range) * (height - 3);
        return <Rect key={i} x={slot * (i + 0.17)} y={height - h} width={slot * 0.66} height={h} rx={1} fill={color} opacity={i === values.length - 1 ? 1 : 0.35} />;
      })}
    </Svg>
  );
}

/** Minimal SVG sparkline with a soft gradient under the line. */
export const SparkLine = React.memo(function SparkLine({
  prices, color, width = 80, height = 32, strokeWidth = 1.5, endpoint = false, mode = 'line', fill: filled = true, accessibilityLabel, domain,
}: SparkLineProps) {
  // Room for the whole dot. With a domain the caller leaves the room, and draws over the chart with `sparkY`.
  const padding = endpoint && !domain ? Math.max(PADDING, strokeWidth + 0.5) : PADDING;
  const { points, fill, endX, endY } = useMemo(() => sparkPoints(prices, width, height, padding, domain), [prices, width, height, padding, domain]);
  if (prices.length < 2) return null;
  const gradientId = `spark-${color.replace(/[^a-zA-Z0-9]/g, '')}`;
  const chart = mode === 'bars' ? <SparkBars values={prices} color={color} width={width} height={height} /> : (
    <Svg accessible={false} width={width} height={height}>
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity="0.25" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      {filled ? <Polyline points={fill} fill={`url(#${gradientId})`} stroke="none" /> : null}
      <Polyline points={points} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
      {endpoint ? <Circle cx={endX} cy={endY} r={strokeWidth + 0.5} fill={color} /> : null}
    </Svg>
  );
  if (accessibilityLabel == null) return chart;
  return <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>{chart}</View>;
});
