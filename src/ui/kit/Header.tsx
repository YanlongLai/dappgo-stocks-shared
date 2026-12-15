import React, { memo, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { HEADER_CONTROL_INSET, HEADER_ROW_HEIGHT } from './header-scroll';
import { BackButton } from './IconButton';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { estimateTextWidth } from './zone-meter';

const SUBTITLE_LINE = 16;

const useHeaderStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  // Text taller than the row would stay on screen after the row has slid away.
  row: { height: HEADER_ROW_HEIGHT, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  side: { width: 68, minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' },
  right: { marginLeft: 'auto', minWidth: 68, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  titleFlow: { flex: 1, minWidth: 0 },
  start: { textAlign: 'left' },
  titleStart: { flex: 1, minWidth: 0, paddingLeft: 4 },
  titleCentred: {
    position: 'absolute', top: 0, bottom: 0, left: HEADER_CONTROL_INSET, right: HEADER_CONTROL_INSET,
    alignItems: 'center', justifyContent: 'center',
  },
  large: { fontSize: scaleSize(30, r), lineHeight: scaleSize(36, r), fontWeight: '700', letterSpacing: -0.5, textAlign: 'center', color: colors.textHeading },
  title: { fontSize: scaleSize(17, r), lineHeight: scaleSize(22, r), fontWeight: '600', textAlign: 'center', color: colors.textHeading },
  subtitle: { fontSize: scaleSize(12, r), marginTop: 1, textAlign: 'center', color: colors.textMuted },
  bar: { backgroundColor: colors.background, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50, elevation: 50 },
  viewport: { position: 'absolute', left: 0, right: 0, height: HEADER_ROW_HEIGHT, overflow: 'hidden' },
}) as const);

export interface HeaderBarProps {
  title: string;
  subtitle?: string;
  /** Page title size (tab roots); otherwise the detail-page size. */
  large?: boolean;
  /** Centre the title on the whole bar. Default true. */
  centerTitle?: boolean;
  /** `start`: title and subtitle at the left edge (a tab root with a greeting); `right` takes the room it needs. Default `center`. */
  align?: 'center' | 'start';
  /** Shows the round back button when set. */
  onBack?: () => void;
  /** Screen-reader label for the back button. Default t('common.back'). */
  backLabel?: string;
  /** Trailing actions. */
  right?: ReactNode;
  testID?: string;
}

/** The 56pt title row: back button, centred title and subtitle, trailing actions. */
function HeaderRow({ title, subtitle, large = false, centerTitle = true, align = 'center', onBack, backLabel, right }: HeaderBarProps) {
  const theme = useUITheme();
  const s = useHeaderStyles(theme);
  // The row is a fixed height, so text grows only as far as its lines still fit. Scaled here and not with
  // maxFontSizeMultiplier: on Android that caps the letters but not the line height, which pushed the subtitle out.
  const { fontScale, width } = useWindowDimensions();
  const [size, line] = !large ? [17, 22] : align === 'start' ? [24, 29] : [30, 36];
  const r = theme.readingScale;
  const fit = (HEADER_ROW_HEIGHT - 3) / scaleSize(line + (subtitle != null ? SUBTITLE_LINE : 0), r);
  const k = Math.min(fontScale, 1.4, Math.max(1, fit));
  const full = scaleSize(size, r) * k;
  // A page title that is too wide at large text gets smaller, to 0.6 at most, before it is cut. Not with
  // adjustsFontSizeToFit: iOS drew the title as two dots when the page was first laid out with a subtitle.
  const narrow = large && align === 'center' ? Math.max(0.6, Math.min(1, (width - 2 * HEADER_CONTROL_INSET) / estimateTextWidth(title, full))) : 1;
  const titleSize = { fontSize: full * narrow, lineHeight: scaleSize(line, r) * k };
  const subtitleSize = { fontSize: scaleSize(12, r) * k, lineHeight: scaleSize(SUBTITLE_LINE, r) * k, marginTop: 0 };
  if (align === 'start') {
    return (
      <>
        {onBack ? <View style={[s.side, { width: 52 }]}><BackButton onPress={onBack} accessibilityLabel={backLabel ?? theme.t('common.back')} /></View> : null}
        <View style={s.titleStart}>
          <Text style={[large ? s.large : s.title, titleSize, s.start]} numberOfLines={1} allowFontScaling={false} accessibilityRole="header">{title}</Text>
          {subtitle != null ? <Text style={[s.subtitle, subtitleSize, s.start]} numberOfLines={1} allowFontScaling={false}>{subtitle}</Text> : null}
        </View>
        {right != null ? <View style={[s.right, { minWidth: 0, marginLeft: 8 }]}>{right}</View> : null}
      </>
    );
  }
  return (
    <>
      <View style={s.side}>
        {onBack ? <BackButton onPress={onBack} accessibilityLabel={backLabel ?? theme.t('common.back')} /> : null}
      </View>
      <View style={centerTitle ? s.titleCentred : s.titleFlow} pointerEvents="box-none">
        <Text style={[large ? s.large : s.title, titleSize]} numberOfLines={1} allowFontScaling={false} accessibilityRole="header">
          {title}
        </Text>
        {subtitle != null ? (
          <Text style={[s.subtitle, subtitleSize]} numberOfLines={1} allowFontScaling={false}>{subtitle}</Text>
        ) : null}
      </View>
      <View style={s.right}>{right ?? null}</View>
    </>
  );
}

export interface ScreenHeaderProps extends HeaderBarProps {
  /** Safe-area top; the bar fills it with the page background. */
  topInset: number;
  style?: StyleProp<ViewStyle>;
}

/** Fixed top bar for inner pages: sits in the layout above the content. */
export const ScreenHeader = memo(function ScreenHeader({ topInset, style, testID, ...row }: ScreenHeaderProps) {
  const theme = useUITheme();
  const s = useHeaderStyles(theme);
  return (
    <View style={[s.bar, { paddingTop: topInset }, style]} testID={testID}>
      <View style={s.row}>
        <HeaderRow {...row} />
      </View>
    </View>
  );
});

export interface CollapsibleHeaderProps extends HeaderBarProps {
  topInset: number;
  /** Row offset: 0 shown, -HEADER_ROW_HEIGHT hidden (see advanceHeaderScrollState). */
  translateY: Animated.Value;
}

/**
 * Header that floats over scrolling content. The title row slides up out of
 * view while the status-bar strip stays filled, so the status bar never shows
 * the page scrolling beneath it. Content needs headerContentTopPadding.
 */
export const CollapsibleHeader = memo(function CollapsibleHeader({ topInset, translateY, testID, ...row }: CollapsibleHeaderProps) {
  const theme = useUITheme();
  const s = useHeaderStyles(theme);
  return (
    <View pointerEvents="box-none" style={[s.overlay, { height: topInset + HEADER_ROW_HEIGHT }]} testID={testID}>
      {/* The status-bar strip never moves. */}
      <View pointerEvents="box-none" style={{ height: topInset, backgroundColor: theme.colors.background }}>
        <View pointerEvents="box-none" style={[s.viewport, { top: topInset }]}>
          <Animated.View style={[s.row, s.bar, { transform: [{ translateY }] }]}>
            <HeaderRow {...row} />
          </Animated.View>
        </View>
      </View>
    </View>
  );
});
