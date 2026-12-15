import React, { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { DEFAULT_CARD_FORMAT, messageText, stampMessage, type CardFormat, type CardText } from '../../mobile/i18n/card-text';
import { pickPage, pickPageCount, pickReason, type StockPick, type StockPicks } from '../../mobile/market/picks';
import { CardButton, MIN_TOUCH, QuietButton, doneColor, usePartStyles } from './card-parts';
import { mixColors, readableInk } from './contrast';
import { InfoCard } from './InfoCard';
import type { CardRank } from './info-card-style';
import { suggestionsToAdd } from './styles';
import { rowLabel } from './TapRow';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { useLargeText } from './useLargeText';

export interface PicksCardProps {
  /** `readPicks(payload)`. */
  picks: StockPicks;
  /** Symbols already in the user's list. */
  addedSymbols: ReadonlySet<string>;
  /** Add these; only ones that are not in the list yet. Also where the app shows its toast when this card goes away after adding. */
  onAdd: (symbols: string[]) => void;
  /** Take back exactly what the last tap added. Without it the card offers no undo. */
  onUndo?: (symbols: string[]) => void;
  /** Opens the stock. */
  onOpen: (symbol: string) => void;
  text: CardText;
  /** Instead of `picks.title`, where the list is not the user's first one. */
  title?: string;
  format?: CardFormat;
  rank?: CardRank;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const useStyles = createThemedStyles(({ colors, isDark, readingScale: r }) => {
  const addFill = mixColors(colors.card, colors.accent, isDark ? 0.18 : 0.12);
  const doneFill = mixColors(colors.card, doneColor(isDark), isDark ? 0.18 : 0.12);
  return {
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: MIN_TOUCH, paddingVertical: 10 },
    mainLarge: { flexDirection: 'column', alignItems: 'flex-start', gap: 2 },
    texts: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
    symbol: { fontSize: scaleSize(15, r), fontWeight: '700', color: colors.textHeading },
    change: { flexShrink: 0, fontSize: scaleSize(14, r), fontWeight: '600', fontVariant: ['tabular-nums'] },
    add: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: addFill },
    addInk: { color: readableInk(colors.accent, addFill) },
    done: { backgroundColor: doneFill },
    doneInk: { color: readableInk(doneColor(isDark), doneFill) },
    all: { marginTop: 12 },
    undo: { minHeight: 48, marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8 },
    undoText: { flexShrink: 1, fontSize: scaleSize(14, r), fontWeight: '600', color: colors.textHeading },
    advice: { textAlign: 'center', marginTop: 8 },
  } as const;
});

/**
 * Four stocks to start a watchlist with: what happened to each, in the
 * engine's numbers, rises and falls alike. 「不是買賣建議」 stays in view
 * whatever is added.
 */
export const PicksCard = memo(function PicksCard({
  picks, addedSymbols, onAdd, onUndo, onOpen, text, title, format = DEFAULT_CARD_FORMAT, rank = 3, style, testID = 'picks',
}: PicksCardProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const p = usePartStyles(theme);
  const large = useLargeText();
  const [page, setPage] = useState(0);
  const [last, setLast] = useState<string[]>([]);
  const { sessionDate } = picks;
  // Another day's list starts from its first set.
  const day = useRef(sessionDate);
  useEffect(() => { if (day.current !== sessionDate) { day.current = sessionDate; setPage(0); setLast([]); } }, [sessionDate]);

  const shown = pickPage(picks, page);
  const left = suggestionsToAdd(shown.map((x) => ({ id: x.symbol })), addedSymbols).map((x) => x.id);
  const undoable = onUndo ? last.filter((symbol) => addedSymbols.has(symbol)) : [];
  const addedText = (symbols: readonly string[]) => (symbols.length === 1
    ? text('picks.addedOne', { symbol: symbols[0] }) : text('picks.addedMany', { count: String(symbols.length) }));
  const add = (symbols: string[]) => {
    if (symbols.length === 0) return;
    setLast(symbols);
    onAdd(symbols);
    AccessibilityInfo.announceForAccessibility(addedText(symbols));
  };

  const row = (pick: StockPick, i: number) => {
    const added = addedSymbols.has(pick.symbol);
    const reason = messageText(pickReason(pick), text, format);
    const change = pick.changePct == null ? null : format.percent(pick.changePct, true);
    const ink = !pick.changePct ? theme.colors.textMuted : readableInk(pick.changePct > 0 ? theme.colors.positive : theme.colors.negative, theme.colors.card);
    return (
      <View key={pick.symbol} style={[s.row, i > 0 && s.divider]} testID={`${testID}-row-${pick.symbol}`}>
        <Pressable
          onPress={() => onOpen(pick.symbol)} accessibilityRole="button" accessibilityLabel={rowLabel([pick.symbol, change, reason])}
          style={({ pressed }) => [s.main, large && s.mainLarge, pressed && p.pressed]} testID={`${testID}-open-${pick.symbol}`}
        >
          <View style={[s.texts, large && { flexGrow: 0 }]}>
            <Text style={s.symbol}>{pick.symbol}</Text>
            <Text style={p.small}>{reason}</Text>
          </View>
          {change ? <Text style={[s.change, { color: ink }]}>{change}</Text> : null}
        </Pressable>
        <Pressable
          onPress={() => add([pick.symbol])} disabled={added} accessibilityRole="button" accessibilityState={{ disabled: added }}
          accessibilityLabel={text(added ? 'picks.added' : 'picks.add', { symbol: pick.symbol })}
          style={({ pressed }) => [s.add, added && s.done, pressed && p.pressed]} testID={`${testID}-add-${pick.symbol}`}
        >
          {theme.icon({ name: added ? 'checkmark' : 'add', size: 20, color: added ? s.doneInk.color : s.addInk.color })}
        </Pressable>
      </View>
    );
  };

  return (
    <InfoCard
      kind="myStocks" title={title ?? text('picks.title')} rank={rank} style={style} testID={testID}
      subtitle={messageText(stampMessage({ date: sessionDate, state: 'closed' }), text, format)}
    >
      {shown.map(row)}
      {undoable.length > 0 ? (
        <View style={s.undo} testID={`${testID}-undo-line`}>
          <Text style={s.undoText}>{addedText(undoable)}</Text>
          <QuietButton label={text('picks.undo')} onPress={() => { setLast([]); onUndo?.(undoable); }} testID={`${testID}-undo`} />
        </View>
      ) : null}
      {left.length > 1 ? (
        <CardButton icon="add" label={text('picks.addAll', { count: String(left.length) })} onPress={() => add(left)} style={s.all} testID={`${testID}-add-all`} />
      ) : null}
      <Text style={[p.small, s.advice]} testID={`${testID}-advice`}>{text('picks.notAdvice')}</Text>
      {pickPageCount(picks) > 1 ? <QuietButton label={text('picks.others')} onPress={() => setPage((n) => n + 1)} testID={`${testID}-others`} /> : null}
    </InfoCard>
  );
});
