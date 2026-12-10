import React, { memo, useContext, useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
  type AccessibilityState,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { createThemedStyles, useUITheme } from './theme';
import { useReduceMotion } from './useReduceMotion';
import { SectionBodyContext } from './section-context';
import {
  CARD_ENTER_MS,
  CARD_GAP_BELOW,
  CARD_INNER_HIGHLIGHT,
  CARD_PADDING,
  CARD_PRESSED_OPACITY,
  CARD_RADIUS,
  cardSurface,
  showsInnerHighlight,
  type CardPadding,
  type CardVariant,
  type ShadowPlatform,
} from './styles';

export interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Makes the whole card one button. */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  variant?: CardVariant;
  padding?: CardPadding;
  /** Fade + 4 pt rise on mount (200 ms; skipped when Reduce Motion is on). */
  animated?: boolean;
}

const VARIANTS: CardVariant[] = ['default', 'elevated', 'outlined', 'highlight'];
const PADDINGS = Object.keys(CARD_PADDING) as CardPadding[];
const platform: ShadowPlatform = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web';

const useCardStyles = createThemedStyles(({ colors, isDark }) => {
  const sheet: Record<string, ViewStyle> = {
    base: { borderRadius: CARD_RADIUS, marginBottom: CARD_GAP_BELOW },
    // Inside a GuideSection body: the body's gap spaces the cards.
    flush: { marginBottom: 0 },
    innerHighlight: {
      position: 'absolute', top: 0, left: 0, right: 0, height: 1,
      backgroundColor: CARD_INNER_HIGHLIGHT,
      borderTopLeftRadius: CARD_RADIUS, borderTopRightRadius: CARD_RADIUS,
    },
  };
  for (const v of VARIANTS) sheet[`v_${v}`] = cardSurface(v, colors, isDark, platform, StyleSheet.hairlineWidth);
  for (const p of PADDINGS) sheet[`p_${p}`] = { padding: CARD_PADDING[p] };
  return sheet;
});

function CardImpl({
  children,
  style,
  testID,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  variant = 'default',
  padding = 'md',
  animated = false,
}: CardProps) {
  const theme = useUITheme();
  const s = useCardStyles(theme);
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(animated ? 0 : 1)).current;
  const translateY = useRef(new Animated.Value(animated ? 4 : 0)).current;

  useEffect(() => {
    if (!animated) return;
    if (reduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: CARD_ENTER_MS, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: CARD_ENTER_MS, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [animated, opacity, translateY, reduceMotion]);

  const inSection = useContext(SectionBodyContext);
  const cardStyle = [s.base, inSection && s.flush, s[`p_${padding}`], s[`v_${variant}`], style];
  const inner = (
    <>
      {showsInnerHighlight(variant, theme.isDark) ? <View pointerEvents="none" style={s.innerHighlight} /> : null}
      {children}
    </>
  );
  // Cards nested inside this card keep their normal spacing.
  const content = inSection ? <SectionBodyContext.Provider value={false}>{inner}</SectionBodyContext.Provider> : inner;
  const motion = animated ? { opacity, transform: [{ translateY }] } : null;

  if (onPress) {
    return (
      <Animated.View style={motion}>
        <TouchableOpacity
          testID={testID}
          style={cardStyle}
          onPress={onPress}
          activeOpacity={CARD_PRESSED_OPACITY}
          accessible
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint}
          accessibilityState={accessibilityState}
        >
          {content}
        </TouchableOpacity>
      </Animated.View>
    );
  }
  if (motion) {
    return <Animated.View testID={testID} style={[cardStyle, motion]}>{content}</Animated.View>;
  }
  return <View testID={testID} style={cardStyle}>{content}</View>;
}

/** The one card surface for every DappGo app. */
export const Card = memo(CardImpl);
