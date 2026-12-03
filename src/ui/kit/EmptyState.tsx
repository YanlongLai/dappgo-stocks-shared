import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

export interface EmptyStateProps {
  /** Icon name passed to the app's icon renderer. */
  icon: string;
  /** One sentence saying why there is nothing here. */
  message: string;
  hint?: string;
  /** One next step, e.g. "Retry" or "Add a stock". */
  action?: { label: string; onPress: () => void };
  /** Tighter spacing when more content (e.g. suggestions) follows. */
  compact?: boolean;
  testID?: string;
}

const useEmptyStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32, paddingVertical: 56 },
  compact: { flex: 0, flexBasis: 'auto', paddingBottom: 16 },
  icon: { marginBottom: 14 },
  message: { fontSize: scaleSize(16, r), fontWeight: '600', textAlign: 'center', marginBottom: 6, color: colors.textHeading },
  hint: { fontSize: scaleSize(13, r), lineHeight: scaleSize(19, r), textAlign: 'center', marginBottom: 16, color: colors.textMuted },
  action: {
    minHeight: 44, borderWidth: 1, borderRadius: 999, paddingHorizontal: 20, justifyContent: 'center',
    backgroundColor: colors.accent + '22', borderColor: colors.accent + '55',
  },
  actionText: { fontSize: scaleSize(14, r), fontWeight: '600', color: colors.accent },
}) as const);

function EmptyStateImpl({ icon, message, hint, action, compact = false, testID }: EmptyStateProps) {
  const theme = useUITheme();
  const s = useEmptyStyles(theme);
  return (
    <View style={[s.container, compact && s.compact]} testID={testID}>
      <View style={s.icon}>{theme.icon({ name: icon, size: 44, color: theme.colors.textMuted })}</View>
      <Text style={s.message}>{message}</Text>
      {hint != null ? <Text style={s.hint}>{hint}</Text> : null}
      {action != null ? (
        <TouchableOpacity onPress={action.onPress} activeOpacity={0.75} style={s.action} accessibilityRole="button" accessibilityLabel={action.label}>
          <Text style={s.actionText}>{action.label}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** Nothing to show: one reason, an optional hint and at most one action. */
export const EmptyState = memo(EmptyStateImpl);
