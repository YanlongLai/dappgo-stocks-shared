import React, { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { ACCENT_BAR_WIDTH } from '../../mobile/tiles/valuation-accent';
import { useUITheme } from '../kit/theme';

/**
 * Card tap rule for all three apps (1.12.0 plan §3.2). A card declares what a
 * tap opens and the look follows:
 * - 'list'   (opens a list):   the tap dot (TapHint) by the title, 3 preview rows inside, footer 「還有 N 筆 ›」;
 * - 'detail' (opens one page): the tap dot by the title, footer such as 「查看完整報告 ›」;
 * - 'static' (not tappable):   nothing added.
 * Pressing brightens the background and springs the card to 0.97 with one light
 * haptic (iOS selection, Android context click); the page changes on release.
 * The whole card is the target, role button, with a hint naming the destination.
 * No shadow, lift or flashing hint.
 */
export type CardKind = 'list' | 'detail' | 'static';

export const PRESSED_SCALE = 0.97;

/** True while the enclosing PressableCard is pressed (TapHint nudges its chevron). */
const CardPressedContext = createContext(false);

/** One light haptic for a card tap. expo-haptics is the app's dependency, loaded lazily. */
export function tapHaptic(): void {
  if (Platform.OS === 'web') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Haptics = require('expo-haptics');
    if (Platform.OS === 'android' && typeof Haptics.performAndroidHapticsAsync === 'function' && Haptics.AndroidHaptics) {
      void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click).catch(() => {});
    } else {
      void Haptics.selectionAsync().catch(() => {});
    }
  } catch {
    // No haptics module (tests, web).
  }
}

/** Spring scale for press in/out; shared by every tappable card. */
export function usePressSpring() {
  const scale = useRef(new Animated.Value(1)).current;
  const to = useCallback((v: number) => {
    Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 4 }).start();
  }, [scale]);
  return { scale, pressIn: useCallback(() => to(PRESSED_SCALE), [to]), pressOut: useCallback(() => to(1), [to]) };
}

export interface PressableCardProps {
  onPress: () => void;
  /** Where the tap goes, e.g. 「打開估值清單」. */
  accessibilityHint: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  /** Background while pressed (a slightly lighter card colour). */
  pressedColor?: string;
  /** Colour of a 3-pt bar on the left edge; nothing is drawn when absent. */
  accentColor?: string | null;
  testID?: string;
  children: ReactNode;
}

export function PressableCard({ onPress, accessibilityHint, accessibilityLabel, style, pressedColor, accentColor, testID, children }: PressableCardProps) {
  const { scale, pressIn, pressOut } = usePressSpring();
  const [pressed, setPressed] = useState(false);
  const handlePressIn = useCallback(() => { tapHaptic(); pressIn(); setPressed(true); }, [pressIn]);
  const handlePressOut = useCallback(() => { pressOut(); setPressed(false); }, [pressOut]);
  // Layout keys size the card inside its row/grid, so they belong on the
  // outer (scaling) view; otherwise the wrapper shrinks to its content and a
  // flexBasis/width on the card does nothing.
  const { outer, inner } = splitLayoutStyle(style);
  return (
    <Animated.View style={[outer, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [inner, accentColor ? styles.clip : null, pressed && pressedColor ? { backgroundColor: pressedColor } : null]}
        testID={testID}
      >
        <CardPressedContext.Provider value={pressed}>
          {accentColor ? <AccentBar color={accentColor} /> : null}
          {children}
        </CardPressedContext.Provider>
      </Pressable>
    </Animated.View>
  );
}

const OUTER_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'width', 'minWidth', 'maxWidth', 'alignSelf',
  'margin', 'marginHorizontal', 'marginVertical', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginStart', 'marginEnd',
]);

/** Exported for tests: layout keys go to the wrapper, the rest stays on the card. */
export function splitLayoutStyle(style: StyleProp<ViewStyle>): { outer: ViewStyle | null; inner: ViewStyle } {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER_KEYS.has(k) ? outer : inner)[k] = v;
  if (Object.keys(outer).length === 0) return { outer: null, inner: inner as ViewStyle };
  // The card fills the wrapper (equal-height tiles in a row stretch together).
  return { outer: outer as ViewStyle, inner: { flexGrow: 1, ...inner } as ViewStyle };
}

/** A 3-pt colour strip flush with the card's left edge; the card's own radius rounds it. */
export function AccentBar({ color, testID = 'card-accent-bar' }: { color: string; testID?: string }) {
  return <View pointerEvents="none" accessible={false} style={[styles.bar, { backgroundColor: color }]} testID={testID} />;
}

/** Diameter of the tap dot. It overhangs its row by 3 pt top and bottom, so rows keep their height. */
export const TAP_HINT_SIZE = 22;
/** How far the chevron moves right while the card is pressed. */
export const TAP_HINT_NUDGE = 1.5;

/** Dot fill: the accent at 14 % on dark cards, 10 % on light ones. */
export function tapHintFill(accent: string, isDark: boolean): string {
  const alpha = isDark ? 0.14 : 0.1;
  const hex = accent.trim().replace(/^#/, '');
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return accent;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * The tap affordance next to a tappable card's title: a small dot tinted with
 * the app's accent and an accent chevron that nudges right while the card is
 * pressed. Decorative only; the whole card is the target. `color` overrides
 * the accent (default: the kit theme's accent).
 */
export function TapHint({ color, style, testID = 'card-tap-hint' }: { color?: string; style?: StyleProp<ViewStyle>; testID?: string }) {
  const { colors, isDark } = useUITheme();
  const pressed = useContext(CardPressedContext);
  const accent = color ?? colors.accent;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.dot, { backgroundColor: tapHintFill(accent, isDark) }, style]}
      testID={testID}
    >
      <View
        style={[styles.chevron, { borderColor: accent, transform: [{ translateX: pressed ? TAP_HINT_NUDGE : 0 }, { rotate: '45deg' }] }]}
        testID={`${testID}-chevron`}
      />
    </View>
  );
}

/** Bottom action row of a 'list' or 'detail' card, e.g. 「還有 1,833 筆 ›」 or 「查看完整報告 ›」. */
export function CardFooter({ text, color, borderColor, style, testID = 'card-footer' }: { text: string; color: string; borderColor?: string; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <View style={[styles.footer, borderColor ? { borderTopColor: borderColor, borderTopWidth: StyleSheet.hairlineWidth } : null, style]} testID={testID}>
      <Text accessible={false} style={[styles.footerText, { color }]} numberOfLines={1}>{text}</Text>
    </View>
  );
}

/** @deprecated 1.11.1 name; use CardFooter. */
export function CardLink({ text, color, style, testID = 'card-link' }: { text: string; color: string; style?: StyleProp<TextStyle>; testID?: string }) {
  return <Text accessible={false} style={[styles.footerText, styles.link, { color }, style]} numberOfLines={1} testID={testID}>{text}</Text>;
}

/** What a card of each kind shows: the 「›」 and a footer for list/detail, nothing for static. */
export function cardAffordance(kind: CardKind): { hint: boolean; footer: boolean; tappable: boolean } {
  return kind === 'static' ? { hint: false, footer: false, tappable: false } : { hint: true, footer: true, tappable: true };
}

/** Rows a 'list' card previews before its 「還有 N 筆」 footer. */
export const LIST_PREVIEW_ROWS = 3;

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: ACCENT_BAR_WIDTH },
  dot: {
    width: TAP_HINT_SIZE, height: TAP_HINT_SIZE, borderRadius: TAP_HINT_SIZE / 2, marginLeft: 6, marginVertical: -3,
    alignItems: 'center', justifyContent: 'center',
  },
  // Two strokes of a rotated square make the chevron; -2 pt centres it optically.
  chevron: { width: 7, height: 7, borderTopWidth: 1.75, borderRightWidth: 1.75, marginLeft: -2 },
  footer: { marginTop: 8, paddingTop: 8, minHeight: 28, justifyContent: 'center' },
  footerText: { fontSize: 13, fontWeight: '700' },
  link: { marginTop: 8 },
});
