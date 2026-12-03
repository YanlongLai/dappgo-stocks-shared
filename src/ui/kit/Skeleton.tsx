import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import {
  SKELETON_ENTER_MS,
  SKELETON_PULSE_MS,
  SKELETON_PULSE_RANGE,
  SKELETON_SHEEN_MS,
  skeletonColors,
  type SkeletonTone,
} from './styles';
import { useUITheme } from './theme';
import { useReduceMotion } from './useReduceMotion';

export interface SkeletonProps {
  width: number | `${number}%`;
  height: number;
  /** Corner radius, default 8. */
  borderRadius?: number;
  /** `base` = neutral fill, `surface` = a whole card. Default `base`. */
  tone?: SkeletonTone;
  /** Milliseconds before the sweep starts, to stagger a screen of placeholders. */
  delay?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Loading placeholder: fades in, then a soft band in the app's own colour
 * sweeps across it. With Reduce Motion on, nothing moves; the fill only
 * breathes in opacity. All animation runs on the native driver.
 */
export const Skeleton = memo(function Skeleton({
  width,
  height,
  borderRadius = 8,
  tone = 'base',
  delay = 0,
  style,
  testID,
}: SkeletonProps) {
  const { colors, isDark } = useUITheme();
  const reduceMotion = useReduceMotion();
  const enter = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(SKELETON_PULSE_RANGE[1])).current;
  const [measured, setMeasured] = useState(0);

  useEffect(() => {
    const fade = Animated.timing(enter, {
      toValue: 1, duration: SKELETON_ENTER_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    const ease = Easing.inOut(Easing.quad);
    const loop = reduceMotion
      ? Animated.loop(Animated.sequence([
          Animated.timing(pulse, { toValue: SKELETON_PULSE_RANGE[0], duration: SKELETON_PULSE_MS, easing: ease, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: SKELETON_PULSE_RANGE[1], duration: SKELETON_PULSE_MS, easing: ease, useNativeDriver: true }),
        ]))
      : Animated.loop(Animated.timing(sweep, { toValue: 1, duration: SKELETON_SHEEN_MS, easing: ease, useNativeDriver: true }));
    fade.start();
    const timer = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(timer);
      fade.stop();
      loop.stop();
      sweep.setValue(0);
      pulse.setValue(SKELETON_PULSE_RANGE[1]);
    };
  }, [reduceMotion, delay, enter, sweep, pulse]);

  const tint = skeletonColors(colors, isDark, tone);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== measured) setMeasured(w);
  };

  return (
    <Animated.View
      testID={testID}
      onLayout={reduceMotion ? undefined : onLayout}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.box,
        { width, height, borderRadius, backgroundColor: tint.fill, opacity: reduceMotion ? Animated.multiply(enter, pulse) : enter },
        style,
      ]}
    >
      {!reduceMotion && measured > 0 && (
        <Animated.View
          testID={testID ? `${testID}-sheen` : undefined}
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.sheenRow,
            { transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-measured, measured] }) }] },
          ]}
        >
          <View style={styles.edge} />
          <View style={[styles.core, { backgroundColor: tint.sheen, opacity: tint.sheenOpacity }]} />
          <View style={styles.edge} />
        </Animated.View>
      )}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  sheenRow: { flexDirection: 'row' },
  edge: { flex: 1 },
  core: { flex: 1 },
});
