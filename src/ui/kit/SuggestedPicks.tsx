import React, { memo, useCallback, type ReactElement } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { suggestionsToAdd, type SuggestionTone } from './styles';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

export interface Suggestion {
  /** Stable id the app uses to add it (a symbol, or a contract key). */
  id: string;
  /** What is suggested: "NVDA", "AAPL 215P". */
  title: string;
  /** Name or contract detail: "NVIDIA", "12-19 · 17 DTE". */
  subtitle?: string;
  /** Why it is suggested, short: "偏多訊號", "CP 8.4". */
  reason: string;
  reasonTone?: SuggestionTone;
  /** A number to show on the right: "+2.6%", "權利金 2.35". */
  metric?: string;
  metricTone?: SuggestionTone;
}

export interface SuggestedPicksLabels {
  /** "今日推薦" */
  title: string;
  /** One line on where the picks come from: "依今日訊號自動挑選". */
  source?: string;
  /** "加入" */
  add: string;
  /** "已加入" */
  added: string;
  /** "全部加入" */
  addAll: string;
  /** Spoken label for a row's add button; {title} is replaced. */
  addA11y?: string;
}

export interface SuggestedPicksProps<T extends Suggestion = Suggestion> {
  items: T[];
  /** Ids already in the user's list; their buttons read "added". */
  addedIds: ReadonlySet<string>;
  onAdd: (item: T) => void;
  onAddAll?: (items: T[]) => void;
  labels: SuggestedPicksLabels;
  testID?: string;
}

const useStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  wrap: { width: '100%', gap: 10 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: scaleSize(17, r), fontWeight: '700', color: colors.textHeading },
  source: { fontSize: scaleSize(12, r), color: colors.textMuted, flexShrink: 1, textAlign: 'right' },
  list: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  main: { flex: 1, minWidth: 0, gap: 3 },
  titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  metaLine: { flexDirection: 'row', alignItems: 'center' },
  rowTitle: { fontSize: scaleSize(15, r), fontWeight: '700', fontVariant: ['tabular-nums'], color: colors.textHeading, flexShrink: 0 },
  reason: { fontSize: scaleSize(12, r), fontWeight: '600', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  subtitle: { fontSize: scaleSize(12, r), color: colors.textMuted, flexShrink: 1 },
  metric: { fontSize: scaleSize(14, r), fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'right' },
  add: {
    minHeight: 44, minWidth: 64, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', borderColor: colors.accent, backgroundColor: colors.accent,
  },
  added: { backgroundColor: 'transparent', borderColor: colors.border },
  addText: { fontSize: scaleSize(14, r), fontWeight: '700', color: '#ffffff' },
  addedText: { color: colors.textMuted },
  addAll: {
    minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
  },
  addAllText: { fontSize: scaleSize(15, r), fontWeight: '700', color: colors.accent },
}) as const);

function toneColors(tone: SuggestionTone | undefined, c: ReturnType<typeof useUITheme>['colors']) {
  if (tone === 'positive') return { fg: c.positive, bg: c.positive + '1f' };
  if (tone === 'negative') return { fg: c.negative, bg: c.negative + '1f' };
  if (tone === 'accent') return { fg: c.accent, bg: c.accent + '1f' };
  return { fg: c.textMuted, bg: c.border + '66' };
}

const Row = memo(function Row({ item, added, first, onAdd, labels }: {
  item: Suggestion; added: boolean; first: boolean; onAdd: (i: never) => void; labels: SuggestedPicksLabels;
}) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const reason = toneColors(item.reasonTone, theme.colors);
  const metricColor = item.metricTone == null || item.metricTone === 'neutral' ? theme.colors.textHeading : toneColors(item.metricTone, theme.colors).fg;
  const press = useCallback(() => { if (!added) (onAdd as (i: Suggestion) => void)(item); }, [added, onAdd, item]);
  const a11y = (labels.addA11y ?? `${labels.add} {title}`).split('{title}').join(item.title);
  return (
    <View style={[s.row, !first && s.divider]} testID={`suggestion-${item.id}`}>
      <View style={s.main}>
        <View style={s.titleLine}>
          <Text style={s.rowTitle} numberOfLines={1}>{item.title}</Text>
          {item.subtitle != null ? <Text style={s.subtitle} numberOfLines={1}>{item.subtitle}</Text> : null}
        </View>
        <View style={s.metaLine}>
          <Text style={[s.reason, { color: reason.fg, backgroundColor: reason.bg }]} numberOfLines={1}>{item.reason}</Text>
        </View>
      </View>
      {item.metric != null ? <Text style={[s.metric, { color: metricColor }]}>{item.metric}</Text> : null}
      <TouchableOpacity
        onPress={press}
        disabled={added}
        activeOpacity={0.75}
        style={[s.add, added && s.added]}
        accessibilityRole="button"
        accessibilityLabel={added ? `${item.title}, ${labels.added}` : a11y}
        accessibilityState={{ disabled: added }}
      >
        <Text style={[s.addText, added && s.addedText]}>{added ? labels.added : labels.add}</Text>
      </TouchableOpacity>
    </View>
  );
});

/**
 * "Today's picks" for an empty list: each pick says why it was chosen and
 * adds with one tap; "add all" adds the ones not yet added.
 */
function SuggestedPicksImpl<T extends Suggestion>({ items, addedIds, onAdd, onAddAll, labels, testID }: SuggestedPicksProps<T>) {
  const s = useStyles(useUITheme());
  if (items.length === 0) return null;
  const remaining = suggestionsToAdd(items, addedIds);
  return (
    <View style={s.wrap} testID={testID}>
      <View style={s.head}>
        <Text style={s.title} accessibilityRole="header">{labels.title}</Text>
        {labels.source != null ? <Text style={s.source}>{labels.source}</Text> : null}
      </View>
      <View style={s.list}>
        {items.map((item, i) => (
          <Row key={item.id} item={item} first={i === 0} added={addedIds.has(item.id)} onAdd={onAdd} labels={labels} />
        ))}
      </View>
      {onAddAll != null && remaining.length > 1 ? (
        <TouchableOpacity onPress={() => onAddAll(remaining)} activeOpacity={0.75} style={s.addAll} accessibilityRole="button" accessibilityLabel={labels.addAll}>
          <Text style={s.addAllText}>{labels.addAll}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export const SuggestedPicks = memo(SuggestedPicksImpl) as <T extends Suggestion>(props: SuggestedPicksProps<T>) => ReactElement | null;
