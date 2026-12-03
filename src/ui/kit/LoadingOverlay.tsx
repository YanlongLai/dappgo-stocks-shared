import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { scaleSize, useUITheme } from './theme';
import { useReduceMotion } from './useReduceMotion';

const NATIVE = Platform.OS !== 'web';
export const LOADING_FADE_OUT_MS = 320;
const PULSE_MS = 1100;
const SWEEP_MS = 1600;

export interface LoadingOverlayProps {
  /** When false, the overlay fades out and then unmounts. */
  visible: boolean;
  /** Line under the mark ("Loading market data…"). */
  tagline: string;
  /** Brand word. Default "DappGo". */
  wordmark?: string;
  /** Width the mark scales against (pass the viewport width on foldables). Default: window width. */
  viewportWidth?: number;
  testID?: string;
}

/** How much the mark grows on wider screens: 1 on a phone, at most 1.25 on a tablet. */
export function overlayScale(width: number): number {
  return Math.min(1.25, Math.max(1, width / 390));
}

/**
 * Cold-start loading layer over the dashboard skeleton, painted in the page
 * background so the native splash → JS handoff shows no flash. The wordmark
 * breathes and a gold underline sweeps; with Reduce Motion both stay still.
 * Fades out over 320 ms once `visible` turns false, then unmounts.
 */
export function LoadingOverlay({ visible, tagline, wordmark = 'DappGo', viewportWidth, testID = 'loading-overlay' }: LoadingOverlayProps) {
  const { colors, readingScale: r } = useUITheme();
  const reduceMotion = useReduceMotion();
  const window = useWindowDimensions();
  const width = viewportWidth ?? window.width;
  const scale = overlayScale(width);
  const [mounted, setMounted] = useState(visible);
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const sweep = useRef(new Animated.Value(reduceMotion ? 1 : 0.4)).current;

  useEffect(() => {
    if (reduceMotion) { pulse.setValue(1); sweep.setValue(1); return undefined; }
    const loops = Animated.parallel([
      Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 0.55, duration: PULSE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
        Animated.timing(pulse, { toValue: 1, duration: PULSE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      ])),
      Animated.loop(Animated.sequence([
        Animated.timing(sweep, { toValue: 1, duration: SWEEP_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: NATIVE }),
        Animated.timing(sweep, { toValue: 0.4, duration: SWEEP_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: NATIVE }),
      ])),
    ]);
    loops.start();
    return () => loops.stop();
  }, [reduceMotion, pulse, sweep]);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      const fadeIn = Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: NATIVE });
      fadeIn.start();
      return () => fadeIn.stop();
    }
    const fadeOut = Animated.timing(opacity, { toValue: 0, duration: LOADING_FADE_OUT_MS, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE });
    fadeOut.start(({ finished }) => { if (finished) setMounted(false); });
    return () => fadeOut.stop();
  }, [visible, opacity]);

  if (!mounted) return null;
  const trackWidth = 96 * scale;
  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[StyleSheet.absoluteFillObject, styles.container, { backgroundColor: colors.background, opacity }]}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'yes' : 'no-hide-descendants'}
      accessible={visible}
      accessibilityRole="progressbar"
      accessibilityLiveRegion="polite"
      accessibilityLabel={tagline}
      testID={testID}
    >
      <View style={styles.stack}>
        <Animated.Text style={[styles.wordmark, { color: colors.textHeading, fontSize: scaleSize(34, r) * scale, opacity: pulse }]}>
          {wordmark}
        </Animated.Text>
        <View style={[styles.track, { width: trackWidth }]}>
          {/* Anchored left: translate by half the lost width so the bar grows from the left edge. */}
          <Animated.View
            style={[styles.fill, {
              backgroundColor: colors.gold,
              transform: [
                { translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-trackWidth / 2, 0] }) },
                { scaleX: sweep },
              ],
            }]}
          />
        </View>
        <Text
          style={[styles.tagline, {
            color: colors.textMuted,
            maxWidth: Math.min(520, Math.max(280, width * 0.72)),
            fontSize: scaleSize(14, r) * Math.min(1.15, scale),
            lineHeight: scaleSize(20, r) * Math.min(1.15, scale),
          }]}
        >
          {tagline}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Above the skeleton, below modals and the offline strip.
  container: { alignItems: 'center', justifyContent: 'center', zIndex: 50 },
  stack: { alignItems: 'center', gap: 14 },
  wordmark: { fontWeight: '700', letterSpacing: -0.8, marginBottom: -2 },
  track: { height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(127,127,127,0.12)' },
  fill: { flex: 1 },
  tagline: { fontVariant: ['tabular-nums'], marginTop: 4, textAlign: 'center' },
});
