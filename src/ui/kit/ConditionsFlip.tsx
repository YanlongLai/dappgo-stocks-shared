import React, { memo } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { DEFAULT_CARD_FORMAT, joinLine, messageText, stampMessage, type CardFormat, type CardText, type DataStamp } from '../../mobile/i18n/card-text';
import { backtestMessages, CONDITION_GROUPS, type ConditionFlipRow } from '../../mobile/signals/condition-flip';
import { Mark, MarkedLine, usePartStyles } from './card-parts';
import { FlipCard, FlipHint } from './FlipCard';
import { InfoCard } from './InfoCard';
import type { CardRank } from './info-card-style';
import { rowLabel } from './TapRow';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { useLargeText } from './useLargeText';

export interface ConditionsFlipProps {
  /** `conditionFlipRows(...)`; none renders nothing. */
  rows: readonly ConditionFlipRow[];
  stamp: DataStamp;
  /** The date of the backtest ('YYYY-MM-DD'), on the back. */
  evidenceAsOf?: string | null;
  text: CardText;
  format?: CardFormat;
  rank?: CardRank;
  defaultFlipped?: boolean;
  onFlippedChange?: (flipped: boolean) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const useStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  group: { marginTop: 14 },
  groupTitle: { fontSize: scaleSize(12, r), fontWeight: '700', color: colors.textMuted, marginBottom: 2 },
  label: { fontSize: scaleSize(14, r), lineHeight: scaleSize(20, r), fontWeight: '600', color: colors.textHeading },
  labelOff: { fontWeight: '400', color: colors.textMuted },
  value: { fontSize: scaleSize(13, r), lineHeight: scaleSize(20, r), fontWeight: '600', color: colors.textHeading, fontVariant: ['tabular-nums'] },
  valueBeside: { flexShrink: 1, maxWidth: '48%', textAlign: 'right' },
}) as const);

// The accent and a warning mark, not the rise / fall colours: a condition is not a price change.
const MARK = {
  met: { icon: 'checkmark', tone: 'accent' }, adverse: { icon: 'alert', tone: 'warning' }, notMet: { icon: 'remove', tone: 'muted' },
} as const;

/**
 * 「條件」: what holds today, grouped into trend, flows and cautions, each with
 * its number. The back says what each one means and what the backtest really
 * found, also when that is "lower returns followed". Nothing counts how many
 * hold: they are not votes.
 */
export const ConditionsFlip = memo(function ConditionsFlip({
  rows, stamp, evidenceAsOf, text, format = DEFAULT_CARD_FORMAT, rank = 4, defaultFlipped, onFlippedChange, style, testID = 'conditions',
}: ConditionsFlipProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const large = useLargeText();
  if (rows.length === 0) return null;
  const front = (
    <InfoCard
      kind="conditions" title={text('conditions.title')} right={<FlipHint label={text('conditions.hint')} />}
      subtitle={joinLine([messageText(stampMessage(stamp), text, format), text('conditions.notSignal')])}
    >
      {CONDITION_GROUPS.map((group) => {
        const own = rows.filter((r) => r.group === group);
        if (own.length === 0) return null;
        return (
          <View key={group} style={rows[0].group !== group && s.group} testID={`${testID}-group-${group}`}>
            <Text style={s.groupTitle} accessibilityRole="header">{text(`conditions.group.${group}`)}</Text>
            {own.map((row, i) => {
              const label = text(`conditions.label.${row.key}`);
              const value = row.value ? messageText(row.value, text, format) : null;
              return (
                <MarkedLine
                  key={row.key} divider={i > 0} testID={`${testID}-row-${row.key}`}
                  mark={<Mark round {...MARK[row.state]} />}
                  label={rowLabel([label, text(`conditions.state.${row.state}`), value])}
                  right={value ? <Text style={[s.value, !large && s.valueBeside]}>{value}</Text> : null}
                >
                  <Text style={[s.label, row.state === 'notMet' && s.labelOff]}>{label}</Text>
                </MarkedLine>
              );
            })}
          </View>
        );
      })}
    </InfoCard>
  );
  return (
    <FlipCard
      rank={rank} front={front} defaultFlipped={defaultFlipped} onFlippedChange={onFlippedChange} style={style} testID={testID}
      labels={{ showBack: text('conditions.showBack'), showFront: text('conditions.showFront') }}
      back={<Back {...{ rows, evidenceAsOf, text, format, testID }} />}
    />
  );
});

function Back({ rows, evidenceAsOf, text, format, testID }: Pick<ConditionsFlipProps, 'rows' | 'evidenceAsOf' | 'text'> & { format: CardFormat; testID: string }) {
  const theme = useUITheme(); // the back's own palette
  const s = useStyles(theme);
  const p = usePartStyles(theme);
  return (
    <InfoCard
      icon="book-outline" title={text('conditions.backTitle')} right={<FlipHint label={text('conditions.hintBack')} />}
      subtitle={joinLine([text('conditions.backSubtitle'), evidenceAsOf ? text('conditions.evidenceAsOf', { date: format.date(evidenceAsOf) }) : null])}
    >
      {rows.map((row, i) => {
        const label = text(`conditions.label.${row.key}`);
        const explain = text(`conditions.explain.${row.key}`);
        const found = joinLine(backtestMessages(row).map((m) => messageText(m, text, format)));
        return (
          <MarkedLine key={row.key} divider={i > 0} mark={<Mark tone="accent" text={String(i + 1)} />} label={`${label}. ${explain}. ${found}`} testID={`${testID}-why-${row.key}`}>
            <Text style={s.label}>{label}</Text>
            <Text style={p.small}>{explain}</Text>
            <Text style={[p.small, p.strong, { fontWeight: '600' }]}>{found}</Text>
          </MarkedLine>
        );
      })}
    </InfoCard>
  );
}
