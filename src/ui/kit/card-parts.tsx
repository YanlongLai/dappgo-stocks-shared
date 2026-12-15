/** Small pieces the 2.1.0 content cards share: tag, headline, marks, buttons, the text under a card. */
import React, { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { headlineText, type HeadlinePart, type HeadlineTone } from '../../mobile/market/headline';
import { mixColors, readableInk } from './contrast';
import { FlipHint } from './FlipCard';
import { noticeColors, readableOn } from './styles';
import { createThemedStyles, scaleSize, useUITheme, type UITheme } from './theme';
import { useLargeText } from './useLargeText';
import { meterColors } from './zone-meter';

export const MIN_TOUCH = 44;
const DONE = { light: '#1f9d6b', dark: '#34d399' };

/** A block inside a card: slightly darker than the card in both palettes. */
export function wellColor({ colors, isDark }: Pick<UITheme, 'colors' | 'isDark'>): string {
  return mixColors(colors.card, isDark ? '#ffffff' : colors.accent, isDark ? 0.05 : 0.06);
}

/** "Done" green, apart from the rise / fall colours (red means up in Taiwan). */
export function doneColor(isDark: boolean): string {
  return isDark ? DONE.dark : DONE.light;
}

/** The accent as a fill with text on it. White on an accent just short of 4.5:1 (the dark indigo) gets a slightly deeper fill. */
export function accentFill(accent: string): { fill: string; label: string } {
  const label = readableOn(accent);
  return { fill: readableInk(accent, label), label };
}

export const usePartStyles = createThemedStyles((theme) => {
  const { colors, readingScale: r } = theme;
  const button = accentFill(colors.accent);
  return {
    tag: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: button.fill },
    tagText: { fontSize: scaleSize(11, r), fontWeight: '700', color: button.label },
    headline: { fontSize: scaleSize(19, r), lineHeight: scaleSize(27, r), fontWeight: '700', color: colors.textHeading },
    headlineLink: { minHeight: MIN_TOUCH, justifyContent: 'center', marginVertical: -6 },
    underline: { textDecorationLine: 'underline', textDecorationColor: colors.accent },
    lead: { fontSize: scaleSize(14, r), lineHeight: scaleSize(21, r), color: colors.text },
    small: { fontSize: scaleSize(12, r), lineHeight: scaleSize(17, r), color: colors.textMuted },
    strong: { fontWeight: '700', color: colors.textHeading },
    foot: { marginTop: 'auto', paddingTop: 14, alignItems: 'flex-end' },
    mark: { alignItems: 'center', justifyContent: 'center' },
    markText: { fontWeight: '700', textAlign: 'center' },
    line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    lineText: { flex: 1, minWidth: 0 },
    primary: {
      minHeight: 48, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', gap: 6,
      alignItems: 'center', justifyContent: 'center', backgroundColor: button.fill,
    },
    primaryText: { flexShrink: 1, fontSize: scaleSize(15, r), fontWeight: '700', textAlign: 'center', color: button.label },
    quiet: { minHeight: MIN_TOUCH, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
    quietText: { fontSize: scaleSize(14, r), fontWeight: '600', textAlign: 'center', color: readableInk(colors.accent, colors.card) },
    pressed: { opacity: 0.6 },
  } as const;
});

/** 「先看」, in the `right` slot of the one card to read first. */
export const CardTag = memo(function CardTag({ label }: { label: string }) {
  const s = usePartStyles(useUITheme());
  return <View style={s.tag}><Text style={s.tagText}>{label}</Text></View>;
});

export function headlineColor(tone: HeadlineTone, { colors }: Pick<UITheme, 'colors'>): string {
  if (tone === 'neutral') return colors.textHeading;
  if (tone === 'up' || tone === 'down') return readableInk(tone === 'up' ? colors.positive : colors.negative, colors.card);
  return meterColors('valuation', tone, colors).ink;
}

/**
 * The sentence of a card. With `onPressLink` the whole line opens what the
 * underlined word names: a word alone would be far under 44 pt, and a screen
 * reader gets one link that reads as a sentence.
 */
export const CardHeadline = memo(function CardHeadline({ headline, onPressLink, linkHint, testID }: {
  headline: string | readonly HeadlinePart[]; onPressLink?: () => void; linkHint?: string; testID?: string;
}) {
  const theme = useUITheme();
  const s = usePartStyles(theme);
  const parts: readonly HeadlinePart[] = typeof headline === 'string' ? [{ text: headline }] : headline;
  const linked = onPressLink != null && parts.some((p) => p.link);
  const sentence = (
    <Text style={s.headline} accessibilityRole={linked ? undefined : 'header'} testID={testID}>
      {parts.map((p, i) => (
        <Text key={i} style={[p.tone && { color: headlineColor(p.tone, theme) }, linked && p.link && s.underline]}>{p.text}</Text>
      ))}
    </Text>
  );
  if (!linked) return sentence;
  return (
    <Pressable
      onPress={onPressLink}
      accessibilityRole="link"
      accessibilityLabel={headlineText(parts)}
      accessibilityHint={linkHint}
      style={({ pressed }) => [s.headlineLink, pressed && s.pressed]}
      testID={testID ? `${testID}-link` : undefined}
    >
      {sentence}
    </Pressable>
  );
});

export type MarkTone = 'up' | 'down' | 'warning' | 'accent' | 'muted' | 'done';

/** Ink and soft fill of a mark. Only up / down use the app's price colours. */
export function markColors(tone: MarkTone, theme: Pick<UITheme, 'colors' | 'isDark'>): { ink: string; fill: string } {
  const { colors, isDark } = theme;
  const base = tone === 'up' ? colors.positive : tone === 'down' ? colors.negative
    : tone === 'warning' ? noticeColors('warning', colors, isDark).icon
    : tone === 'done' ? doneColor(isDark) : tone === 'accent' ? colors.accent : colors.textMuted;
  const fill = mixColors(colors.card, base, isDark ? 0.18 : 0.12);
  return { fill, ink: readableInk(base, fill) };
}

/** A small tile with an icon or a number in front of a line. Not read out. */
export const Mark = memo(function Mark({ tone, icon, text, round = false }: { tone: MarkTone; icon?: string; text?: string; round?: boolean }) {
  const theme = useUITheme();
  const s = usePartStyles(theme);
  const { fontScale } = useWindowDimensions();
  const { ink, fill } = markColors(tone, theme);
  const r = theme.readingScale;
  const size = text ? Math.max(scaleSize(20, r), scaleSize(12, r) * fontScale * 1.6) : scaleSize(20, r);
  return (
    <View
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
      style={[s.mark, { width: size, height: size, borderRadius: round ? size / 2 : 6, backgroundColor: fill }]}
    >
      {icon ? theme.icon({ name: icon, size: scaleSize(13, r), color: ink }) : <Text style={[s.markText, { fontSize: scaleSize(12, r), color: ink }]}>{text}</Text>}
    </View>
  );
});

/** Mark + text, read as one element. */
export function MarkedLine({ mark, label, children, divider = false, right, testID }: {
  mark: ReactNode; label: string; children: ReactNode; divider?: boolean; right?: ReactNode; testID?: string;
}) {
  const theme = useUITheme();
  const s = usePartStyles(theme);
  const large = useLargeText();
  return (
    <View
      accessible accessibilityLabel={label} testID={testID}
      style={[s.line, { paddingVertical: 10 }, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border }]}
    >
      {mark}
      <View style={s.lineText}>{children}{large ? right : null}</View>
      {large ? null : right}
    </View>
  );
}

/** Bottom right of a front side: 「⟲ 翻面看關鍵價位」. */
export function FlipFoot({ label }: { label: string }) {
  const s = usePartStyles(useUITheme());
  return <View style={s.foot}><FlipHint label={label} /></View>;
}

interface CardButtonProps { label: string; onPress: () => void; icon?: string; disabled?: boolean; accessibilityHint?: string; style?: StyleProp<ViewStyle>; testID?: string }

/** The filled main button of a card or sheet. */
export const CardButton = memo(function CardButton({ label, onPress, icon, disabled = false, accessibilityHint, style, testID }: CardButtonProps) {
  const theme = useUITheme();
  const s = usePartStyles(theme);
  return (
    <Pressable
      onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }} style={({ pressed }) => [s.primary, (pressed || disabled) && s.pressed, style]} testID={testID}
    >
      {icon ? theme.icon({ name: icon, size: 18, color: s.primaryText.color }) : null}
      <Text style={s.primaryText}>{label}</Text>
    </Pressable>
  );
});

/** The quiet second choice under it. */
export const QuietButton = memo(function QuietButton({ label, onPress, accessibilityHint, style, testID }: CardButtonProps) {
  const s = usePartStyles(useUITheme());
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={accessibilityHint}
      style={({ pressed }) => [s.quiet, pressed && s.pressed, style]} testID={testID}
    >
      <Text style={s.quietText}>{label}</Text>
    </Pressable>
  );
});
