import React, { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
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

/** Long enough to read the line and reach the button. */
export const TOAST_ACTION_HOLD_MS = 5000;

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
  // With an action: a wide bar in the opposite colour, at the bottom, in reach.
  actionToast: {
    position: 'absolute', left: 16, right: 16, zIndex: 1000, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingLeft: 16, paddingRight: 4, paddingVertical: 2, borderRadius: 14, backgroundColor: colors.textHeading,
  },
  actionLabel: { flex: 1, minWidth: 0, paddingVertical: 10, fontSize: scaleSize(14, r), fontWeight: '600', color: colors.background },
  action: { minHeight: 44, minWidth: 44, maxWidth: '50%', paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  actionText: { fontSize: scaleSize(14, r), fontWeight: '700', textDecorationLine: 'underline', color: colors.background },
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
  /**
   * 「復原」: one thing to do about it. The toast becomes a bar at the bottom of
   * its parent, takes touches and stays 5 s (longer where the system asks for
   * it). Pressing it hides the toast.
   */
  action?: { label: string; onPress: () => void };
  /** Distance from the bottom, with `action` (clear the tab bar and the banner). Default 96. */
  bottom?: number;
  /** The toast is gone: faded out, or its action was pressed. */
  onHide?: () => void;
  testID?: string;
}

/**
 * Short confirmation ("Data updated") that fades in, holds and fades out, then
 * unmounts. With Reduce Motion on it appears and disappears without fading.
 * Takes no touches unless it has an `action`.
 */
export const Toast = memo(function Toast({
  visible, label, icon = 'checkmark-circle', tone = 'positive', top = 100, action, bottom = 96, onHide, testID = 'kit-toast',
}: ToastProps) {
  const theme = useUITheme();
  const s = useNoticeStyles(theme);
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const [present, setPresent] = useState(visible);

  const hasAction = action != null;
  const onHideRef = useRef(onHide);
  onHideRef.current = onHide;

  useEffect(() => {
    if (!visible || !hasAction) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setPresent(true);
    if (reduceMotion) opacity.setValue(1);
    // JS driver: a native fade started while the view mounts can be lost (seen with FavoriteToastHost), and this bar must be there.
    else { opacity.setValue(0); Animated.timing(opacity, { toValue: 1, duration: TOAST_FADE_IN_MS, useNativeDriver: false }).start(); }
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(label); // Android reads the live region
    const hide = () => { if (alive) { setPresent(false); onHideRef.current?.(); } };
    timer = setTimeout(hide, TOAST_ACTION_HOLD_MS);
    // Android: "time to take action" in the accessibility settings. iOS gives the same number back.
    void Promise.resolve(AccessibilityInfo.getRecommendedTimeoutMillis?.(TOAST_ACTION_HOLD_MS)).then((ms) => {
      if (!alive || typeof ms !== 'number' || ms <= TOAST_ACTION_HOLD_MS) return;
      clearTimeout(timer);
      timer = setTimeout(hide, ms);
    }).catch(() => undefined);
    return () => { alive = false; clearTimeout(timer); };
  }, [visible, hasAction, label, reduceMotion, opacity]);

  useEffect(() => {
    if (!visible || hasAction) return;
    setPresent(true);
    const hide = () => { setPresent(false); onHideRef.current?.(); };
    if (reduceMotion) {
      opacity.setValue(1);
      const timer = setTimeout(hide, TOAST_FADE_IN_MS + TOAST_HOLD_MS + TOAST_FADE_OUT_MS);
      return () => clearTimeout(timer);
    }
    opacity.setValue(0);
    const run = Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: TOAST_FADE_IN_MS, useNativeDriver: NATIVE }),
      Animated.delay(TOAST_HOLD_MS),
      Animated.timing(opacity, { toValue: 0, duration: TOAST_FADE_OUT_MS, useNativeDriver: NATIVE }),
    ]);
    run.start(({ finished }) => { if (finished) hide(); });
    return () => run.stop();
  }, [visible, hasAction, reduceMotion, opacity]);

  if (!visible || !present) return null;
  const c = noticeColors(tone, theme.colors, theme.isDark);
  const shadow = cardShadow(theme.isDark, Platform.OS as ShadowPlatform);

  if (action) {
    return (
      <Animated.View style={[s.actionToast, shadow, { bottom, opacity }]} testID={testID}>
        <Text style={s.actionLabel} accessibilityLiveRegion="polite">{label}</Text>
        <Pressable
          onPress={() => { setPresent(false); action.onPress(); onHide?.(); }}
          accessibilityRole="button" accessibilityLabel={action.label}
          style={({ pressed }) => [s.action, pressed && { opacity: 0.6 }]} testID={`${testID}-action`}
        >
          <Text style={s.actionText}>{action.label}</Text>
        </Pressable>
      </Animated.View>
    );
  }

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
