import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  TOAST_FADE_IN_MS,
  TOAST_FADE_OUT_MS,
  TOAST_HOLD_MS,
  cardShadow,
  hairlineColor,
  noticeColors,
  type NoticeTone,
  type ShadowPlatform,
} from './styles';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { useReduceMotion } from './useReduceMotion';

const NATIVE = Platform.OS !== 'web';

const useNoticeStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  topBase: { backgroundColor: colors.background, zIndex: 100 },
  top: { paddingBottom: 8, paddingHorizontal: 16, alignItems: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  topTitle: { fontSize: scaleSize(13, r), fontWeight: '600' },
  inline: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 12, paddingVertical: 8, marginBottom: 12, borderRadius: 12,
  },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: scaleSize(13, r), fontWeight: '600' },
  hint: { fontSize: scaleSize(12, r) },
  toast: {
    position: 'absolute', alignSelf: 'center', zIndex: 1000,
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
    backgroundColor: colors.surfaceCard,
  },
  toastLabel: { fontSize: scaleSize(13, r), fontWeight: '600', color: colors.textHeading },
}) as const);

export interface NoticeBarProps {
  tone: NoticeTone;
  /** Icon name from the app's icon set, e.g. "wifi-outline". */
  icon: string;
  title: string;
  /** Second, muted line (inline only), e.g. "Tap for details". */
  hint?: string;
  /** Makes the notice a button with a chevron (inline only). */
  onPress?: () => void;
  /**
   * `top`: full-width strip under the status bar (pass the safe-area top as `topInset`).
   * `inline`: rounded row inside a screen. Default `inline`.
   */
  placement?: 'top' | 'inline';
  topInset?: number;
  /** Screen-reader urgency. Default `assertive` for negative, `polite` otherwise. */
  live?: 'polite' | 'assertive';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Data-state notice (offline, partial data): soft tint, coloured icon, heading-colour text. */
export const NoticeBar = memo(function NoticeBar({
  tone, icon, title, hint, onPress, placement = 'inline', topInset = 0, live, accessibilityLabel, style, testID,
}: NoticeBarProps) {
  const theme = useUITheme();
  const s = useNoticeStyles(theme);
  const c = noticeColors(tone, theme.colors, theme.isDark);
  const label = accessibilityLabel ?? title;
  const liveRegion = live ?? (tone === 'negative' ? 'assertive' : 'polite');

  if (placement === 'top') {
    return (
      <View style={[s.topBase, style]} testID={testID}>
        <View
          style={[s.top, { paddingTop: topInset + 4, backgroundColor: c.tint }]}
          accessible
          accessibilityRole="alert"
          accessibilityLiveRegion={liveRegion}
          accessibilityLabel={label}
        >
          <View style={s.topRow}>
            {theme.icon({ name: icon, size: scaleSize(14, theme.readingScale), color: c.icon })}
            <Text style={[s.topTitle, { color: c.title }]}>{title}</Text>
          </View>
        </View>
      </View>
    );
  }

  const body = (
    <>
      {theme.icon({ name: icon, size: scaleSize(18, theme.readingScale), color: c.icon })}
      <View style={s.copy}>
        <Text style={[s.title, { color: c.title }]}>{title}</Text>
        {hint ? <Text style={[s.hint, { color: c.hint }]}>{hint}</Text> : null}
      </View>
      {onPress ? theme.icon({ name: 'chevron-forward', size: 16, color: c.hint }) : null}
    </>
  );
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [s.inline, { backgroundColor: c.tint, opacity: pressed ? 0.7 : 1 }, style]}
        accessibilityRole="button"
        accessibilityLabel={label}
        testID={testID}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View
      style={[s.inline, { backgroundColor: c.tint }, style]}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion={liveRegion}
      accessibilityLabel={label}
      testID={testID}
    >
      {body}
    </View>
  );
});

export interface ToastProps {
  /** Each change to true shows the toast once; remount with a new `key` to show it again. */
  visible: boolean;
  label: string;
  icon?: string;
  tone?: NoticeTone;
  /** Distance from the top of the parent. Default 100. */
  top?: number;
  testID?: string;
}

/**
 * Short confirmation ("Data updated") that fades in, holds and fades out, then
 * unmounts. With Reduce Motion on it appears and disappears without fading.
 * Never takes touches.
 */
export const Toast = memo(function Toast({
  visible, label, icon = 'checkmark-circle', tone = 'positive', top = 100, testID = 'kit-toast',
}: ToastProps) {
  const theme = useUITheme();
  const s = useNoticeStyles(theme);
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const [present, setPresent] = useState(visible);

  useEffect(() => {
    if (!visible) return;
    setPresent(true);
    if (reduceMotion) {
      opacity.setValue(1);
      const timer = setTimeout(() => setPresent(false), TOAST_FADE_IN_MS + TOAST_HOLD_MS + TOAST_FADE_OUT_MS);
      return () => clearTimeout(timer);
    }
    opacity.setValue(0);
    const run = Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: TOAST_FADE_IN_MS, useNativeDriver: NATIVE }),
      Animated.delay(TOAST_HOLD_MS),
      Animated.timing(opacity, { toValue: 0, duration: TOAST_FADE_OUT_MS, useNativeDriver: NATIVE }),
    ]);
    run.start(({ finished }) => { if (finished) setPresent(false); });
    return () => run.stop();
  }, [visible, reduceMotion, opacity]);

  if (!visible || !present) return null;
  const c = noticeColors(tone, theme.colors, theme.isDark);
  const shadow = cardShadow(theme.isDark, Platform.OS as ShadowPlatform);

  return (
    <Animated.View
      pointerEvents="none"
      style={[s.toast, shadow, { top, opacity, borderWidth: 0.5, borderColor: hairlineColor(theme.colors, theme.isDark) }]}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={label}
      testID={testID}
    >
      {theme.icon({ name: icon, size: scaleSize(15, theme.readingScale), color: c.icon })}
      <Text style={s.toastLabel}>{label}</Text>
    </Animated.View>
  );
});
