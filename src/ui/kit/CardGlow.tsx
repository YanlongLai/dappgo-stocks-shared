import React, { memo, useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { GLOW_SPREAD, GLOW_SPREAD_TOP, glowGeometry, type CardRank } from './info-card-style';

/** Drawn this much smaller and scaled up: a gradient loses nothing and the bitmap is 16 times smaller. */
const SHRINK = 4;

/** An id usable in `url(#…)`, unique per instance (web shares one id space). */
export function useSvgId(prefix: string): string {
  return prefix + useId().replace(/[^a-zA-Z0-9]/g, '');
}

/**
 * The soft light behind an important card. First child of the card's outer
 * view; it measures that view and draws an SVG gradient outside its edges (no
 * live blur). Rank 4 must not render it at all. A parent with
 * `overflow: 'hidden'` cuts it off.
 */
export const CardGlow = memo(function CardGlow({ rank, color, testID }: { rank: CardRank; color: string; testID?: string }) {
  const id = useSvgId('glow');
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const box = size ? glowGeometry(size.w, size.h, rank) : null;
  const w = box ? box.width / SHRINK : 0;
  const h = box ? box.height / SHRINK : 0;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout } }) => {
        setSize((cur) => (cur && cur.w === layout.width && cur.h === layout.height ? cur : { w: layout.width, h: layout.height }));
      }}
      testID={testID}
    >
      {box ? (
        <View pointerEvents="none" style={[s.box, { width: box.width, height: box.height }]}>
          <Svg width={w} height={h} style={s.scaled} pointerEvents="none">
            <Defs>
              <RadialGradient id={id} cx="50%" cy="50%" r="50%">
                {box.stops.map((stop) => <Stop key={stop.offset} offset={stop.offset} stopColor={color} stopOpacity={stop.opacity} />)}
              </RadialGradient>
            </Defs>
            <Ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={`url(#${id})`} />
          </Svg>
        </View>
      ) : null}
    </View>
  );
});

const s = StyleSheet.create({
  box: { position: 'absolute', left: -GLOW_SPREAD, top: -GLOW_SPREAD_TOP, alignItems: 'center', justifyContent: 'center' },
  scaled: { transform: [{ scale: SHRINK }] },
});
