import React, { memo } from 'react';
import { Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { staleDotColor, type StaleTone } from './styles';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

const useNoteStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  pill: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%',
    paddingHorizontal: 8, paddingVertical: 4, marginVertical: 6, borderRadius: 999,
    borderWidth: 0.5, borderColor: colors.border, backgroundColor: colors.backgroundAlt,
  },
  icon: { marginRight: 4 },
  disclaimer: { flexShrink: 1, fontSize: scaleSize(10, r), lineHeight: scaleSize(13, r), color: colors.textMuted },
  stale: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  staleText: { fontSize: scaleSize(12, r), fontWeight: '500', fontVariant: ['tabular-nums'], color: colors.textMuted },
}) as const);

export interface DisclaimerNoteProps {
  /** The app's translated disclaimer sentence. */
  text: string;
  /** Lines before truncation. Default 3. */
  lines?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Small, low-contrast "not investment advice" pill that never competes with content. */
export const DisclaimerNote = memo(function DisclaimerNote({ text, lines = 3, style, testID }: DisclaimerNoteProps) {
  const theme = useUITheme();
  const s = useNoteStyles(theme);
  return (
    <View style={[s.pill, style]} accessible accessibilityRole="text" accessibilityLabel={text} testID={testID}>
      <View style={s.icon}>{theme.icon({ name: 'information-circle-outline', size: scaleSize(12, theme.readingScale), color: theme.colors.textMuted })}</View>
      <Text style={s.disclaimer} numberOfLines={lines}>{text}</Text>
    </View>
  );
});

export interface StaleNoteProps {
  /** amber = one day old, red = two or more. */
  tone: StaleTone;
  /** Visible text, e.g. "Data from 12/1". */
  label: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** When set, the note is a refresh button with a refresh icon. */
  onRefresh?: () => void;
  testID?: string;
}

/** Quiet one-line "data is from an earlier day" note: age dot, date, optional refresh. */
export const StaleNote = memo(function StaleNote({
  tone, label, accessibilityLabel, accessibilityHint, onRefresh, testID = 'stale-data-note',
}: StaleNoteProps) {
  const theme = useUITheme();
  const s = useNoteStyles(theme);
  return (
    <TouchableOpacity
      style={s.stale}
      onPress={onRefresh}
      activeOpacity={onRefresh ? 0.6 : 1}
      disabled={!onRefresh}
      hitSlop={10}
      accessibilityRole={onRefresh ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={onRefresh ? accessibilityHint : undefined}
      testID={testID}
    >
      <View style={[s.dot, { backgroundColor: staleDotColor(tone, theme.isDark) }]} />
      <Text style={s.staleText} numberOfLines={1}>{label}</Text>
      {onRefresh ? theme.icon({ name: 'refresh', size: 13, color: theme.colors.textMuted }) : null}
    </TouchableOpacity>
  );
});
