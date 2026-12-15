import React, { memo, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { CardGlow } from './CardGlow';
import { readableInk } from './contrast';
import { FlipFaceContext } from './flip-context';
import type { CardRank } from './info-card-style';
import { invertedTheme } from './inverted-theme';
import { SectionBodyContext } from './section-context';
import { SECTION_GAP } from './styles';
import { createThemedStyles, scaleSize, UIThemeScope, useUITheme } from './theme';
import { useReduceMotionSetting } from './useReduceMotion';

export const FLIP_MS = 700;
/** Cross-fade used instead of the turn when Reduce Motion is on. */
export const FLIP_FADE_MS = 200;

const FLIP_EASING = Easing.bezier(0.3, 0.7, 0.2, 1);

export interface FlipCardProps {
  /** Usually an InfoCard each. Both fill the card, so the two sides have the same height. */
  front: ReactNode;
  /** Mounted on the first flip, and drawn in the inverted palette (through the theme, no special props). */
  back: ReactNode;
  /** Spoken name of the flip action on each side, e.g. 「翻面看原因」 / 「翻回正面」. */
  labels: { showBack: string; showFront: string };
  /** Glow and icon style of both sides; see InfoCard. */
  rank?: CardRank;
  glowColor?: string;
  /** Controlled side. Without it the card keeps its own state. */
  flipped?: boolean;
  defaultFlipped?: boolean;
  onFlippedChange?: (flipped: boolean) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * A card with two sides. A tap anywhere that is not itself pressable turns it.
 *
 * - The sides sit in one row, the back pulled over the front, so flexbox keeps
 *   them equally tall. If the back turns out taller on its first flip, the card
 *   grows while it turns instead of jumping.
 * - The hidden side is switched off with opacity at the edge-on moment, takes
 *   no touches and is hidden from screen readers. `backfaceVisibility` is not
 *   used: on Android it fights with animated opacity and never blocks touches.
 */
function FlipCardImpl({
  front, back, labels, rank = 4, glowColor, flipped, defaultFlipped = false, onFlippedChange, style, testID,
}: FlipCardProps) {
  const theme = useUITheme();
  const inSection = useContext(SectionBodyContext);
  const reduceMotion = useReduceMotionSetting();
  const [own, setOwn] = useState(defaultFlipped);
  const isFlipped = flipped ?? own;
  const [backMounted, setBackMounted] = useState(isFlipped);
  // 'measure': back just mounted, card still held at the front's height. 'grow': on its way to the back's height.
  const [hold, setHold] = useState<'none' | 'measure' | 'grow'>('none');
  const cardHeight = useRef(0);
  const height = useRef(new Animated.Value(0)).current;
  const turn = useRef(new Animated.Value(isFlipped ? 1 : 0)).current;
  const shown = useRef(isFlipped);

  const toggle = useCallback(() => {
    if (flipped === undefined) setOwn(!isFlipped);
    onFlippedChange?.(!isFlipped);
  }, [flipped, isFlipped, onFlippedChange]);

  useLayoutEffect(() => {
    if (!isFlipped || backMounted) return;
    setBackMounted(true);
    if (reduceMotion === false && cardHeight.current > 0) {
      height.setValue(cardHeight.current);
      setHold('measure');
    }
  }, [isFlipped, backMounted, reduceMotion, height]);

  const onBackLayout = (e: LayoutChangeEvent) => {
    if (hold !== 'measure') return;
    const needed = e.nativeEvent.layout.height;
    if (needed <= cardHeight.current + 0.5) { setHold('none'); return; }
    setHold('grow');
    // Height cannot use the native driver; it has its own value, so a quick second flip does not interrupt it.
    // Twice as fast as the turn: the room is there by the time the back faces the reader.
    Animated.timing(height, { toValue: needed, duration: FLIP_MS / 2, easing: FLIP_EASING, useNativeDriver: false }).start(() => setHold('none'));
  };
  useEffect(() => () => height.stopAnimation(), [height]);

  // Turn once the back is there to be seen.
  const ready = isFlipped === shown.current || (backMounted && hold !== 'measure');
  useEffect(() => {
    if (shown.current === isFlipped || !ready) return;
    shown.current = isFlipped;
    const toValue = isFlipped ? 1 : 0;
    if (reduceMotion == null) { turn.stopAnimation(); turn.setValue(toValue); return; }
    Animated.timing(turn, reduceMotion
      ? { toValue, duration: FLIP_FADE_MS, useNativeDriver: true }
      : { toValue, duration: FLIP_MS, easing: FLIP_EASING, useNativeDriver: true }).start();
  }, [isFlipped, ready, reduceMotion, turn]);
  useEffect(() => () => turn.stopAnimation(), [turn]);

  const face = (side: 'front' | 'back') => {
    const isFront = side === 'front';
    const visible = isFront !== isFlipped;
    const motion = reduceMotion
      ? { opacity: turn.interpolate({ inputRange: [0, 1], outputRange: isFront ? [1, 0] : [0, 1] }) }
      : {
        opacity: turn.interpolate({ inputRange: [0, 0.499, 0.501, 1], outputRange: isFront ? [1, 1, 0, 0] : [0, 0, 1, 1] }),
        transform: [
          { perspective: 1200 },
          { rotateY: turn.interpolate({ inputRange: [0, 1], outputRange: isFront ? ['0deg', '180deg'] : ['-180deg', '0deg'] }) },
        ],
      };
    return (
      <Animated.View
        key={side}
        testID={testID ? `${testID}-${side}` : undefined}
        pointerEvents={visible ? 'auto' : 'none'}
        accessibilityElementsHidden={!visible}
        importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
        aria-hidden={!visible}
        style={[s.face, !isFront && s.over, motion]}
      >
        {/* Grows to the card's height but never shrinks below its content: its layout is the height this side needs. */}
        <View style={s.content} onLayout={isFront ? undefined : onBackLayout} testID={testID ? `${testID}-${side}-content` : undefined}>
          <FlipFaceContext.Provider value={{ face: side, rank }}>
            {isFront ? front : <UIThemeScope theme={invertedTheme(theme)}>{back}</UIThemeScope>}
          </FlipFaceContext.Provider>
        </View>
      </Animated.View>
    );
  };

  return (
    <View style={[!inSection && s.gap, style]} testID={testID}>
      {rank < 4 ? <CardGlow rank={rank} color={glowColor ?? theme.colors.accent} testID={testID ? `${testID}-glow` : undefined} /> : null}
      {/* Screen readers: one button the size of the card, before its content and behind it, so every text stays reachable. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={toggle}
        onAccessibilityTap={toggle}
        accessibilityRole="button"
        accessibilityLabel={isFlipped ? labels.showFront : labels.showBack}
        testID={testID ? `${testID}-flip` : undefined}
      />
      {/* Touch: pressables inside a side win over this one. */}
      <Pressable accessible={false} focusable={false} onPress={toggle} testID={testID ? `${testID}-surface` : undefined}>
        {/* Its own layer: a turning view would otherwise cut through its neighbours on iOS. */}
        <Animated.View
          collapsable={false}
          style={[s.sides, hold !== 'none' && { height }]}
          onLayout={(e) => { if (hold === 'none') cardHeight.current = e.nativeEvent.layout.height; }}
          testID={testID ? `${testID}-sides` : undefined}
        >
          {face('front')}
          {backMounted ? face('back') : null}
        </Animated.View>
      </Pressable>
    </View>
  );
}

export const FlipCard = memo(FlipCardImpl);

const s = StyleSheet.create({
  gap: { marginBottom: SECTION_GAP },
  sides: { flexDirection: 'row', alignItems: 'stretch' },
  face: { width: '100%', flexShrink: 0 },
  over: { marginLeft: '-100%' },
  content: { flexGrow: 1, flexShrink: 0 },
});

const useHintStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  hint: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  text: { flexShrink: 1, fontSize: scaleSize(12, r), fontWeight: '600', color: readableInk(colors.accent, colors.card) },
}) as const);

/** 「⟲ 說明」: shows that the card turns. A picture of the action only; the FlipCard has the real button. */
export const FlipHint = memo(function FlipHint({ label }: { label: string }) {
  const theme = useUITheme();
  const h = useHintStyles(theme);
  const { fontScale } = useWindowDimensions();
  return (
    <View style={h.hint} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {theme.icon({ name: 'sync-outline', size: Math.round(14 * Math.max(1, fontScale)), color: readableInk(theme.colors.accent, theme.colors.card) })}
      <Text style={h.text}>{label}</Text>
    </View>
  );
});
