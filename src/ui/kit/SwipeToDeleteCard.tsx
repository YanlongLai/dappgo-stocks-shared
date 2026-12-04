import React, { useRef } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { scaleSize } from './styles';
import { useUITheme } from './theme';
import { useReduceMotion } from './useReduceMotion';
import { useKitViewport } from './viewport';

const DEFAULT_ACTION_WIDTH = 80;
const SWIPE_CONFIRM_DURATION = 360;
const SWIPE_RESET_DURATION = 420;

/** `resetSwipe` is passed in swipe-to-confirm mode: call it when the user cancels. */
export type SwipeDeleteHandler = (resetSwipe?: () => void) => void;

export interface SwipeToDeleteCardProps {
  onDelete: SwipeDeleteHandler;
  children: React.ReactNode;
  /** Localised label in the revealed action (default: kit `common.delete`). */
  actionLabel?: string;
  actionAccessibilityLabel?: string;
  /** Width of the revealed action area. */
  actionWidth?: number;
  /** Destructive surface colour (apps pass their `deleteAction`); default `negative`. */
  actionColor?: string;
  /** Icon and label colour on the action; default white. */
  actionTextColor?: string;
  /** Slide the row away before calling onDelete (button mode only). */
  dismissOnAction?: boolean;
  /** Fill the whole row during the swipe, then call onDelete with a reset function. */
  swipeToConfirm?: boolean;
  /** Disable swipe and delete while another row is being confirmed. */
  disabled?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Swipe left to reveal delete. With `swipeToConfirm` a deliberate swipe fills
 * the row and calls onDelete; the row stays red until the caller resets it
 * (Cancel) or removes the item, so a confirmed delete never flashes back.
 */
export function SwipeToDeleteCard({
  onDelete,
  children,
  actionLabel,
  actionAccessibilityLabel,
  actionWidth = DEFAULT_ACTION_WIDTH,
  actionColor,
  actionTextColor = '#ffffff',
  dismissOnAction = true,
  swipeToConfirm = false,
  disabled = false,
  containerStyle,
  contentStyle,
}: SwipeToDeleteCardProps) {
  const { colors, t, icon, readingScale } = useUITheme();
  const reduceMotion = useReduceMotion();
  const { width: screenWidth } = useKitViewport();
  const translateX = useRef(new Animated.Value(0)).current;
  const actionWidthRef = useRef(actionWidth);
  const reduceMotionRef = useRef(reduceMotion);
  const onDeleteRef = useRef(onDelete);
  const dismissOnActionRef = useRef(dismissOnAction);
  const swipeToConfirmRef = useRef(swipeToConfirm);
  const disabledRef = useRef(disabled);
  const screenWidthRef = useRef(screenWidth);
  const rowWidthRef = useRef(screenWidth);
  const swipeInFlightRef = useRef(false);
  const currentTranslateXRef = useRef(0);
  const gestureStartXRef = useRef(0);
  actionWidthRef.current = actionWidth;
  reduceMotionRef.current = reduceMotion;
  onDeleteRef.current = onDelete;
  dismissOnActionRef.current = dismissOnAction;
  swipeToConfirmRef.current = swipeToConfirm;
  disabledRef.current = disabled;
  screenWidthRef.current = screenWidth;

  const getSwipeDistance = () => (swipeToConfirmRef.current ? rowWidthRef.current : actionWidthRef.current);

  const animateTo = (toValue: number, duration = 180) => {
    translateX.stopAnimation();
    if (reduceMotionRef.current) {
      currentTranslateXRef.current = toValue;
      translateX.setValue(toValue);
      return;
    }
    Animated.timing(translateX, {
      toValue,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) currentTranslateXRef.current = toValue;
    });
  };

  const resetSwipe = () => {
    swipeInFlightRef.current = false;
    animateTo(0, SWIPE_RESET_DURATION);
  };

  const settleSwipe = (gestureState: { dx: number; vx: number }) => {
    const width = actionWidthRef.current;
    // Project a little ahead so a deliberate fast swipe completes naturally.
    const projectedX = gestureStartXRef.current + gestureState.dx + gestureState.vx * 80;
    const shouldConfirm = projectedX < -width / 2;
    if (shouldConfirm && swipeToConfirmRef.current && !swipeInFlightRef.current) {
      swipeInFlightRef.current = true;
      const fullRowDistance = -Math.max(rowWidthRef.current, screenWidthRef.current * 0.9);
      translateX.stopAnimation();
      const finish = (finished: boolean) => {
        if (!finished) {
          swipeInFlightRef.current = false;
          return;
        }
        currentTranslateXRef.current = fullRowDistance;
        onDeleteRef.current(resetSwipe);
      };
      if (reduceMotionRef.current) {
        currentTranslateXRef.current = fullRowDistance;
        translateX.setValue(fullRowDistance);
        finish(true);
      } else {
        Animated.timing(translateX, {
          toValue: fullRowDistance,
          duration: SWIPE_CONFIRM_DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start(({ finished }) => finish(finished));
      }
      return;
    }
    animateTo(shouldConfirm ? -width : 0);
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => {
        if (disabledRef.current || swipeInFlightRef.current) return false;
        return Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy * 1.5);
      },
      onPanResponderGrant: () => {
        gestureStartXRef.current = currentTranslateXRef.current;
        translateX.stopAnimation((value) => {
          currentTranslateXRef.current = value;
          gestureStartXRef.current = value;
        });
      },
      onPanResponderMove: (_, g) => {
        if (disabledRef.current) return;
        const val = Math.max(Math.min(gestureStartXRef.current + g.dx, 0), -getSwipeDistance());
        currentTranslateXRef.current = val;
        translateX.setValue(val);
      },
      onPanResponderRelease: (_, g) => settleSwipe(g),
      onPanResponderTerminate: (_, g) => settleSwipe(g),
    }),
  ).current;

  const handleDelete = () => {
    if (disabledRef.current) return;
    if (swipeToConfirmRef.current) {
      onDeleteRef.current(resetSwipe);
      return;
    }
    if (!dismissOnActionRef.current) {
      onDeleteRef.current();
      return;
    }
    // Finish the slide-out before removing the item so the list does not jump.
    Animated.timing(translateX, {
      toValue: -screenWidth,
      duration: reduceMotionRef.current ? 0 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onDeleteRef.current();
    });
  };

  const label = actionLabel ?? t('common.delete');
  return (
    <View
      onLayout={(event) => {
        const width = event.nativeEvent.layout.width;
        if (width > 0) rowWidthRef.current = width;
      }}
      style={[{ overflow: 'hidden', borderRadius: 14, marginBottom: 10 }, containerStyle]}
    >
      <TouchableOpacity
        onPress={handleDelete}
        disabled={disabled}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={actionAccessibilityLabel ?? label}
        testID="swipe-delete-action"
        style={[
          {
            position: 'absolute',
            top: 0,
            bottom: 0,
            backgroundColor: actionColor ?? colors.negative,
            justifyContent: 'center',
            alignItems: 'center',
          },
          swipeToConfirm
            ? { left: 0, right: 0, borderRadius: 0 }
            : { right: 0, width: actionWidth, borderTopRightRadius: 12, borderBottomRightRadius: 12 },
        ]}
      >
        {icon({ name: 'trash-outline', size: 20, color: actionTextColor })}
        <Text style={{ color: actionTextColor, fontSize: scaleSize(11, readingScale), fontWeight: '600', marginTop: 2 }}>
          {label}
        </Text>
      </TouchableOpacity>
      <Animated.View
        testID="swipe-delete-content"
        pointerEvents={disabled ? 'none' : 'auto'}
        style={[{ transform: [{ translateX }], backgroundColor: colors.card, borderRadius: 14 }, contentStyle]}
        {...panResponder.panHandlers}
      >
        {/* Tapping the card closes a half-open row; VoiceOver reads the card's own text. */}
        <TouchableOpacity disabled={disabled} activeOpacity={0.7} onPress={() => animateTo(0)}>
          {children}
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}
