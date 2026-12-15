import React, { memo, type ReactNode } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { readableInk } from './contrast';
import { createThemedStyles, scaleSize, useUITheme, type UITheme } from './theme';
import { useLargeText } from './useLargeText';

export type TapRowValueTone = 'default' | 'muted' | 'positive' | 'negative';

export interface TapRowProps {
  title: string;
  /** Second line: the reason, e.g. 「站上 50 日線」. */
  subtitle?: string | null;
  /** Text on the right; under the title at large text sizes. */
  value?: string | null;
  valueTone?: TapRowValueTone;
  /** A second, smaller line under the value, e.g. the day's change. */
  valueSub?: string | null;
  valueSubTone?: TapRowValueTone;
  /** Anything else on the right (a badge, a small chart). Never a button: the row is one target. */
  right?: ReactNode;
  /** What `right` says, for screen readers. */
  rightLabel?: string;
  /** In front of the texts (a step number, a logo). Not read out. */
  leading?: ReactNode;
  /** Without it the row is plain content: no chevron, not a button. */
  onPress?: () => void;
  /** Greyed, no chevron, still read out as unavailable. */
  disabled?: boolean;
  /** `destructive`: fixed red (never the fall colour, which is green in Taiwan) and no chevron. */
  tone?: 'default' | 'destructive';
  /** Hairline above the row; leave it off on the first row. */
  divider?: boolean;
  /** Horizontal padding, for rows that touch the edges of their card. */
  inset?: number;
  /** Replaces the label built from title, subtitle, values and `rightLabel`. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

export const TAP_ROW_MIN_HEIGHT = 52;

/** One spoken sentence out of the parts a row shows. */
export function rowLabel(parts: readonly (string | null | undefined)[]): string {
  return parts.filter((p): p is string => p != null && p !== '').join(', ');
}

export function destructiveColor(isDark: boolean): string {
  return isDark ? '#ff7a7a' : '#d62828';
}

export const useRowStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TAP_ROW_MIN_HEIGHT, paddingVertical: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  texts: { flex: 1, minWidth: 0 },
  title: { fontSize: scaleSize(15, r), fontWeight: '600', color: colors.textHeading },
  subtitle: { fontSize: scaleSize(12, r), lineHeight: scaleSize(17, r), marginTop: 2, color: colors.textMuted },
  // Beside the title: gives way before the title does. Below it: full width.
  values: { flexShrink: 1, maxWidth: '50%', alignItems: 'flex-end' },
  valuesBelow: { alignItems: 'flex-start', marginTop: 4 },
  value: { fontSize: scaleSize(14, r), fontWeight: '600', fontVariant: ['tabular-nums'] },
  valueSub: { fontSize: scaleSize(12, r), fontWeight: '500', marginTop: 1, fontVariant: ['tabular-nums'] },
  end: { textAlign: 'right' },
}) as const);

function toneColor(tone: TapRowValueTone, { colors }: UITheme): string {
  if (tone === 'muted') return colors.textMuted;
  if (tone === 'default') return colors.textHeading;
  return readableInk(tone === 'positive' ? colors.positive : colors.negative, colors.card);
}

function TapRowImpl({
  title, subtitle, value, valueTone = 'default', valueSub, valueSubTone = 'muted', right, rightLabel, leading, onPress, disabled = false,
  tone = 'default', divider = false, inset = 0, accessibilityLabel, accessibilityHint, testID,
}: TapRowProps) {
  const theme = useUITheme();
  const s = useRowStyles(theme);
  const large = useLargeText();
  const { colors } = theme;
  const label = accessibilityLabel ?? rowLabel([title, subtitle, value, valueSub, rightLabel]);
  const titleColor = disabled ? colors.textMuted : tone === 'destructive' ? destructiveColor(theme.isDark) : colors.textHeading;
  const colorOf = (t: TapRowValueTone) => (disabled ? colors.textMuted : toneColor(t, theme));
  const end = large ? null : s.end;

  const values = value || valueSub || right != null ? (
    <View style={large ? s.valuesBelow : s.values}>
      {value ? <Text style={[s.value, end, { color: colorOf(valueTone) }]}>{value}</Text> : null}
      {valueSub ? <Text style={[s.valueSub, end, { color: colorOf(valueSubTone) }]}>{valueSub}</Text> : null}
      {right}
    </View>
  ) : null;
  const body = (
    <>
      {leading}
      <View style={s.texts}>
        <Text style={[s.title, { color: titleColor }]}>{title}</Text>
        {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
        {large ? values : null}
      </View>
      {large ? null : values}
      {onPress && !disabled && tone !== 'destructive' ? theme.icon({ name: 'chevron-forward', size: 16, color: colors.textMuted }) : null}
    </>
  );
  const style = [s.row, divider && s.divider, inset > 0 && { paddingHorizontal: inset }];

  if (!onPress) {
    return <View accessible accessibilityLabel={label} style={style} testID={testID}>{body}</View>;
  }
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={style}
      testID={testID}
    >
      {body}
    </TouchableOpacity>
  );
}

/** A row that opens something: the whole row is the target, with a › at the end. */
export const TapRow = memo(TapRowImpl);
