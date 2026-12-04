/**
 * Who adds the safe areas to a full-screen scroll view.
 *
 * On iOS (RN 0.81 Fabric, iOS 27) `contentInsetAdjustmentBehavior="never"` is not
 * always honoured: on some cold launches iOS still adds the top safe area, on top of
 * the screen's own safe-area padding, leaving a 62-pt blank band under the header.
 * So on iOS the system adds the safe areas ("automatic") and the screen's padding
 * must leave them out. Android keeps "never" and the screen's own padding.
 *
 * Screens describe their padding as if they owned the safe areas (header height
 * including the status bar, bottom room including the home indicator and tab bar);
 * `systemSafeAreaPlan` takes those parts out on iOS.
 */
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

export interface SystemSafeArea {
  /** Top safe area (status bar / Dynamic Island), e.g. useSafeAreaInsets().top. */
  top: number;
  /** Bottom safe area (home indicator). */
  bottom: number;
  /** Tab bar height iOS also adds at the bottom on tab screens. Default 0. */
  tabBar?: number;
}

export interface SystemSafeAreaPlan {
  contentInsetAdjustmentBehavior: 'automatic' | 'never';
  /** Resting top offset is y = -topInset (see useScrollChrome). */
  topInset: number;
  contentContainerStyle: StyleProp<ViewStyle>;
  /** Pull-to-refresh spinner offset, or undefined when the screen set none. */
  progressViewOffset: number | undefined;
}

type Padding = { padding?: unknown; paddingVertical?: unknown; paddingTop?: unknown; paddingBottom?: unknown };

function num(...values: unknown[]): number {
  for (const v of values) if (typeof v === 'number') return v;
  return 0;
}

export function systemSafeAreaPlan(
  os: string,
  safeArea: SystemSafeArea,
  contentContainerStyle: StyleProp<ViewStyle>,
  progressViewOffset?: number,
): SystemSafeAreaPlan {
  if (os !== 'ios') {
    return { contentInsetAdjustmentBehavior: 'never', topInset: 0, contentContainerStyle, progressViewOffset };
  }
  const flat = (StyleSheet.flatten(contentContainerStyle) ?? {}) as Padding;
  const paddingTop = Math.max(0, num(flat.paddingTop, flat.paddingVertical, flat.padding) - safeArea.top);
  const paddingBottom = Math.max(0, num(flat.paddingBottom, flat.paddingVertical, flat.padding) - safeArea.bottom - (safeArea.tabBar ?? 0));
  return {
    contentInsetAdjustmentBehavior: 'automatic',
    topInset: safeArea.top,
    contentContainerStyle: [contentContainerStyle, { paddingTop, paddingBottom }],
    progressViewOffset: progressViewOffset === undefined ? undefined : Math.max(0, progressViewOffset - safeArea.top),
  };
}
