import React, { useEffect, useRef, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { CARD_ENTER_MS } from './styles';
import { useReduceMotion } from './useReduceMotion';

export interface FadeInProps {
  children: ReactNode;
  /** Kept at or under 200 ms by default. */
  duration?: number;
  delay?: number;
  /** Starting offset in points; the content rises into place. */
  translateY?: number;
  style?: StyleProp<ViewStyle>;
}

/** Fade + small rise on first mount; instant when Reduce Motion is on. */
export function FadeIn({ children, duration = CARD_ENTER_MS, delay = 0, translateY: startY = 4, style }: FadeInProps) {
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(startY)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration, delay, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration, delay, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
    // Runs once per mount (and when Reduce Motion changes), not per prop change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion]);

  return <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>{children}</Animated.View>;
}
