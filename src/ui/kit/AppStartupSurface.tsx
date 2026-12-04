import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Image, StatusBar, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { useReduceMotion } from './useReduceMotion';

export const STARTUP_REVEAL_MS = 200;

export interface AppStartupSurfaceProps {
  /** True once the app may mount its content (fonts, stores, consent are ready). */
  ready: boolean;
  /** Screen-reader label of the spinner. */
  loadingLabel: string;
  /** Changes when the root route changes, so a new layout can be revealed. */
  contentKey?: string;
  /** The native splash colour (app.json expo.splash.backgroundColor). */
  backgroundColor: string;
  /** App icon shown on the cover. */
  icon: ImageSourcePropType;
  /** App name shown under the icon. */
  appName: string;
  /** Hides the native splash (expo-splash-screen hideAsync). Kept out of the kit's dependencies. */
  hideSplash: () => Promise<unknown>;
  /** The cover has painted and the native splash is gone (e.g. an app-open ad may now show). */
  onSurfaceReady?: () => void;
  /** The cover has faded and the content is interactive. */
  onContentReady?: () => void;
  children?: ReactNode;
}

/**
 * The launch surface: a painted copy of the native splash stays over the app
 * (and under a native app-open ad) until the content has laid out, then fades
 * out. Content mounts only once `ready`, and stays hidden from touch and screen
 * readers while covered. Works outside DappGoUIProvider (root of the app).
 */
export function AppStartupSurface({
  ready, loadingLabel, contentKey, backgroundColor, icon, appName, hideSplash, onSurfaceReady, onContentReady, children,
}: AppStartupSurfaceProps) {
  const [surfaceLaidOut, setSurfaceLaidOut] = useState(false);
  const [contentLaidOut, setContentLaidOut] = useState(false);
  const [covered, setCovered] = useState(true);
  const admitted = useRef(false);
  const surfaceReady = useRef(false);
  const contentReady = useRef(false);
  const opacity = useRef(new Animated.Value(1)).current;
  const reduceMotion = useReduceMotion();
  const hide = useRef(hideSplash);
  hide.current = hideSplash;
  if (ready) admitted.current = true;

  useEffect(() => {
    if (!surfaceLaidOut || surfaceReady.current) return;
    let active = true;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        // Never uncover an empty root, even if the platform removes its splash
        // while preparing the native full-screen presentation.
        void Promise.resolve().then(() => hide.current()).catch(() => {}).then(() => {
          if (!active) return;
          frame = requestAnimationFrame(() => {
            if (!active) return;
            surfaceReady.current = true;
            onSurfaceReady?.();
          });
        });
      });
    });
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [surfaceLaidOut, onSurfaceReady]);

  useEffect(() => {
    if (!ready || !contentLaidOut || !covered) return;
    let active = true;
    let animation: Animated.CompositeAnimation | undefined;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (!active) return;
        animation = Animated.timing(opacity, { toValue: 0, duration: reduceMotion ? 0 : STARTUP_REVEAL_MS, useNativeDriver: true });
        animation.start(({ finished }) => { if (active && finished) setCovered(false); });
      });
    });
    return () => { active = false; cancelAnimationFrame(frame); animation?.stop(); };
  }, [ready, contentLaidOut, contentKey, covered, opacity, reduceMotion]);

  useEffect(() => {
    if (covered || contentReady.current) return;
    contentReady.current = true;
    onContentReady?.();
  }, [covered, onContentReady]);

  return (
    <View testID="app-startup-root" style={[styles.root, { backgroundColor }]}>
      {admitted.current && (
        <View testID="app-startup-content" style={styles.root} onLayout={() => setContentLaidOut(true)}
          pointerEvents={covered ? 'none' : 'auto'} accessibilityElementsHidden={covered}
          importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>
          {children}
        </View>
      )}
      {covered && (
        <Animated.View testID="app-startup-cover" onLayout={() => setSurfaceLaidOut(true)}
          style={[styles.cover, { backgroundColor, opacity }]}>
          <StatusBar barStyle="light-content" />
          <Image source={icon} style={styles.icon} accessibilityIgnoresInvertColors />
          <Text style={styles.name}>{appName}</Text>
          <ActivityIndicator color="#FFFFFF" accessibilityLabel={loadingLabel} style={styles.spinner} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  cover: { ...StyleSheet.absoluteFillObject, zIndex: 1000, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 88, height: 88, borderRadius: 20 },
  name: { color: '#FFFFFF', fontSize: 20, fontWeight: '600', textAlign: 'center', marginTop: 20, paddingHorizontal: 24 },
  spinner: { marginTop: 28 },
});
