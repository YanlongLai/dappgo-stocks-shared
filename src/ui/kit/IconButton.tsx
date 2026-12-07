import React, { memo } from 'react';
import { I18nManager, Platform, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { ICON_BUTTON_SIZE, iconButtonColors, type IconButtonVariant } from './styles';
import { useUITheme } from './theme';
import { useReduceTransparency } from './useReduceTransparency';

export interface IconButtonProps {
  /** Icon name for the app's icon renderer. */
  icon: string;
  accessibilityLabel: string;
  onPress: () => void;
  variant?: IconButtonVariant;
  /** Glyph size; the circle is always 44 pt. Default 20. */
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** One round 44 pt icon button for back, close and similar single actions. */
export const IconButton = memo(function IconButton({
  icon, accessibilityLabel, onPress, variant = 'surface', iconSize = 20, style, testID,
}: IconButtonProps) {
  const theme = useUITheme();
  const c = iconButtonColors(theme.colors, theme.isDark, variant);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      testID={testID}
      style={({ pressed }) => [styles.circle, { backgroundColor: c.fill }, c.border ? { borderColor: c.border, borderWidth: StyleSheet.hairlineWidth } : null, variant === 'accent' && styles.lifted, pressed && styles.pressed, style]}
    >
      {theme.icon({ name: icon, size: iconSize, color: c.icon })}
    </Pressable>
  );
});

export interface BackButtonProps {
  accessibilityLabel: string;
  onPress: () => void;
  /**
   * Set false where Liquid Glass cannot draw (inside a fading layer it shows
   * the chevron with no circle): the solid `surface` circle is used instead.
   */
  glass?: boolean;
  testID?: string;
}

/**
 * Round back button: Liquid Glass when the app provides it on iOS and Reduce
 * Transparency is off, otherwise the `surface` icon button. Mirrors for RTL.
 */
export const BackButton = memo(function BackButton({ accessibilityLabel, onPress, glass = true, testID = 'nav-back-button' }: BackButtonProps) {
  const theme = useUITheme();
  const reduceTransparency = useReduceTransparency();
  const chevron = I18nManager.isRTL ? 'chevron-forward' : 'chevron-back';
  if (!glass || theme.glass == null || Platform.OS !== 'ios' || reduceTransparency) {
    return <IconButton icon={chevron} iconSize={24} accessibilityLabel={accessibilityLabel} onPress={onPress} testID={testID} />;
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      testID={testID}
      style={({ pressed }) => [styles.circle, pressed && styles.pressed]}
    >
      {theme.glass({
        isDark: theme.isDark,
        style: styles.circle,
        // The glyph goes straight into the glass view, as the apps' own back
        // button did: a flex wrapper inside GlassView is laid out at zero size
        // on iOS and the chevron disappeared (2026-12-03 simulator check).
        children: theme.icon({ name: chevron, size: 24, color: theme.colors.textHeading }),
      })}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  circle: { width: ICON_BUTTON_SIZE, height: ICON_BUTTON_SIZE, borderRadius: ICON_BUTTON_SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  lifted: { shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6 },
  pressed: { opacity: 0.65 },
});
