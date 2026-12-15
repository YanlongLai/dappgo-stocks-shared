import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Polyline, Stop } from 'react-native-svg';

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
  /** Grouped summary when the sparkline stands alone (otherwise it is decorative). */
  accessibilityLabel?: string;
  /** Values at the bottom and top edge. Default: the lowest and highest price. Wider makes room for lines drawn over the chart (`sparkY`). */
  domain?: readonly [number, number];
}

const PADDING = 2;

/** The y of a value in a sparkline of this height. */
export function sparkY(value: number, height: number, [min, max]: readonly [number, number]): number {
  return PADDING + (1 - (value - min) / (max - min || 1)) * (height - PADDING * 2);
}

/** Points for a sparkline that fills width × height with 2 pt padding. */
export function sparkPoints(prices: readonly number[], width: number, height: number, domain?: readonly [number, number]): { points: string; fill: string; endX: number; endY: number } {
  if (prices.length < 2) return { points: '', fill: '', endX: 0, endY: 0 };
  const range = domain ?? ([Math.min(...prices), Math.max(...prices)] as const);
  const padding = PADDING;
  const innerW = width - padding * 2;
  let endY = 0;
  const points = prices.map((v, i) => {
    const x = padding + (i / (prices.length - 1)) * innerW;
    const y = sparkY(v, height, range);
    if (i === prices.length - 1) endY = y;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const endX = padding + innerW;
  return { points, fill: `${points} ${endX.toFixed(1)},${height} ${padding.toFixed(1)},${height}`, endX, endY };
}

/** Minimal SVG sparkline with a soft gradient under the line. */
export const SparkLine = React.memo(function SparkLine({
  prices, color, width = 80, height = 32, strokeWidth = 1.5, endpoint = false, accessibilityLabel, domain,
}: SparkLineProps) {
  const { points, fill, endX, endY } = useMemo(() => sparkPoints(prices, width, height, domain), [prices, width, height, domain]);
  if (prices.length < 2) return null;
  const gradientId = `spark-${color.replace(/[^a-zA-Z0-9]/g, '')}`;
  const chart = (
    <Svg accessible={false} width={width} height={height}>
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity="0.25" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Polyline points={fill} fill={`url(#${gradientId})`} stroke="none" />
      <Polyline points={points} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
      {endpoint ? <Circle cx={endX} cy={endY} r={strokeWidth + 0.5} fill={color} /> : null}
    </Svg>
  );
  if (accessibilityLabel == null) return chart;
  return <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>{chart}</View>;
});
