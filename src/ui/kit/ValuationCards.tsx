import React, { memo, useContext } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { DEFAULT_CARD_FORMAT, joinLine, messageText, stampMessage, type CardFormat, type CardText, type DataStamp } from '../../mobile/i18n/card-text';
import { gapMessage, noZoneKey, valuationMark, type ValuationAnchorRow, type ValuationCardState } from '../../mobile/valuation/card-state';
import type { ValuationBand } from '../../mobile/valuation/zone-palette';
import { headlineParts, type HeadlineTone } from '../../mobile/market/headline';
import { CardButton, CardHeadline, CardTag, FlipFoot, Mark, MarkedLine, QuietButton, usePartStyles } from './card-parts';
import { FlipCard, FlipHint } from './FlipCard';
import { InfoCard } from './InfoCard';
import type { CardRank } from './info-card-style';
import { SectionBodyContext } from './section-context';
import { SECTION_GAP } from './styles';
import { rowLabel } from './TapRow';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { useLargeText } from './useLargeText';
import type { MeterZone } from './zone-meter';
import { ZoneMeter, type ZoneMeterMark } from './ZoneMeter';

const ZONE: Record<ValuationBand, MeterZone> = { below: 'low', within: 'mid', above: 'high' };
const MAX_MARKS = 5;

const useStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  lock: { marginTop: 18, paddingTop: 16, gap: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  lockHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  lockTitle: { flex: 1, minWidth: 0, fontSize: scaleSize(15, r), fontWeight: '700', color: colors.textHeading },
  trial: { marginTop: 12 },
  center: { textAlign: 'center', marginTop: 6 },
  price: { fontSize: scaleSize(14, r), lineHeight: scaleSize(20, r), fontWeight: '700', color: colors.textHeading, fontVariant: ['tabular-nums'] },
  name: { fontSize: scaleSize(14, r), lineHeight: scaleSize(20, r), fontWeight: '600', color: colors.textHeading },
  gap: { marginTop: 14 },
}) as const);

const zoneLabels = (text: CardText) => ({ low: text('valuation.zone.below'), mid: text('valuation.zone.within'), high: text('valuation.zone.above') });

interface EntryBase { text: CardText; onPress: () => void; rank?: CardRank; style?: StyleProp<ViewStyle>; testID?: string }
export type ValuationEntryProps = EntryBase & (
  /** One stock, on its own page. */
  | { state: ValuationCardState; stocks?: never; title?: never; subtitle?: never }
  /** Several, on the dashboard: 「你的自選今天在哪一區」. Stocks without a zone get no mark; the first five are drawn. */
  | { stocks: readonly { symbol: string; state: ValuationCardState }[]; title: string; subtitle?: string; state?: never }
);

/** The way into the valuation page: one button with a small bar. Words only on the bar, for free and Pro users alike. */
export const ValuationEntry = memo(function ValuationEntry({ text, onPress, rank = 4, style, testID = 'valuation-entry', ...rest }: ValuationEntryProps) {
  const { colors, icon } = useUITheme();
  const inSection = useContext(SectionBodyContext);
  let title: string;
  let subtitle: string | undefined;
  let marks: ZoneMeterMark[];
  if (rest.state) {
    const { state } = rest;
    const at = valuationMark(state);
    const zone = state.kind === 'locked' || state.kind === 'full' ? text(`valuation.zone.${state.band}`) : null;
    title = zone ? text('valuation.entryTitle', { zone }) : text('valuation.title');
    subtitle = state.kind === 'full' ? messageText(gapMessage(state.gapPct), text) : zone ? undefined : text(noZoneKey(state)!);
    marks = at == null ? [] : [{ key: 'now', label: state.kind === 'full' ? text('valuation.now.short') : zone!, position: at, highlight: true }];
  } else {
    ({ title, subtitle } = rest);
    marks = rest.stocks.flatMap(({ symbol, state }) => {
      const at = valuationMark(state);
      return at == null ? [] : [{ key: symbol, label: symbol, position: at }];
    }).slice(0, MAX_MARKS);
  }
  const spokenMarks = rest.stocks?.filter((x) => marks.some((m) => m.key === x.symbol))
    .map(({ symbol, state }) => (state.kind === 'locked' || state.kind === 'full' ? `${symbol} ${text(`valuation.zone.${state.band}`)}` : symbol)) ?? [];
  return (
    <TouchableOpacity
      onPress={onPress} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={rowLabel([title, subtitle, ...spokenMarks])}
      style={[{ marginBottom: inSection ? 0 : SECTION_GAP }, style]} testID={testID}
    >
      <SectionBodyContext.Provider value>
        <InfoCard kind="valuation" title={title} subtitle={subtitle} rank={rank} rightIsIcon right={icon({ name: 'chevron-forward', size: 16, color: colors.textMuted })}>
          {marks.length > 0 ? <ZoneMeter kind="valuation" marks={marks} labels={zoneLabels(text)} testID={`${testID}-meter`} /> : null}
        </InfoCard>
      </SectionBodyContext.Provider>
    </TouchableOpacity>
  );
});

export interface ValuationConclusionProps {
  state: ValuationCardState;
  stamp: DataStamp;
  /** `valuationAnchorRows(detail.anchors)`: what this stock's range is built from. Without them the card does not turn. */
  anchors?: readonly ValuationAnchorRow[];
  /** One sentence on why, for an unlocked range (the app's rule or the engine's text). */
  reason?: string | null;
  /** Behind the lock: the trial, when it can still be started, and the plans. There is no ad unlock for valuation. */
  lock?: { onStartTrial?: () => void; onPlans?: () => void };
  text: CardText;
  format?: CardFormat;
  rank?: CardRank;
  defaultFlipped?: boolean;
  onFlippedChange?: (flipped: boolean) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * The first card of the valuation page: low / fair / high and how far from
 * the middle. Behind the lock only the word, with the mark in the middle of
 * its zone. A range that says little, or a stock it does not apply to, gets a
 * plain sentence instead of a zone.
 */
export const ValuationConclusion = memo(function ValuationConclusion({
  state, stamp, anchors = [], reason, lock, text, format = DEFAULT_CARD_FORMAT, rank = 1, defaultFlipped, onFlippedChange, style, testID = 'valuation-conclusion',
}: ValuationConclusionProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const p = usePartStyles(theme);
  const zoned = state.kind === 'locked' || state.kind === 'full' ? state : null;
  const turns = state.kind === 'full' && anchors.length > 0;
  const plainKey = noZoneKey(state);
  const word = zoned ? text(`valuation.zone.${zoned.band}`) : '';
  const tone: HeadlineTone | undefined = zoned ? ZONE[zoned.band] : undefined;
  const now = state.kind === 'full' ? text('valuation.now', { price: format.price(state.price) }) : word;

  const front = (
    <InfoCard
      kind="valuation" title={text('valuation.conclusion')} subtitle={messageText(stampMessage(stamp), text, format)} rank={rank}
      right={rank === 1 ? <CardTag label={text('conclusion.first')} /> : undefined} style={turns ? undefined : style} testID={turns ? undefined : testID}
    >
      {plainKey ? (
        <>
          <CardHeadline headline={text(plainKey)} testID={`${testID}-headline`} />
          <Text style={[p.lead, { marginTop: 8 }]}>{text(`${plainKey}.note`)}</Text>
        </>
      ) : null}
      {zoned ? (
        <>
          <CardHeadline
            testID={`${testID}-headline`}
            headline={state.kind === 'full'
              ? headlineParts(text('valuation.headline'), { zone: { text: word, tone }, gap: { text: messageText(gapMessage(state.gapPct), text, format) } })
              : [{ text: word, tone }]}
          />
          <View style={s.gap}>
            <ZoneMeter
              kind="valuation" position={valuationMark(state)!} zone={tone as MeterZone} bubble={now} labels={zoneLabels(text)} testID={`${testID}-meter`}
              accessibilityLabel={text('valuation.meterA11y', { now, zone: word })}
            />
          </View>
        </>
      ) : null}
      {state.kind === 'full' && reason ? <Text style={[p.lead, s.gap]}>{reason}</Text> : null}
      {state.kind === 'locked' && lock ? (
        <View style={s.lock} testID={`${testID}-lock`}>
          <View style={s.lockHead}>
            <Mark tone="accent" icon="lock-closed-outline" />
            <Text style={s.lockTitle}>{text('valuation.lock.title')}</Text>
          </View>
          <Text style={p.small}>{text('valuation.lock.detail')}</Text>
          {lock.onStartTrial ? (
            <>
              <CardButton label={text('valuation.lock.trial')} onPress={lock.onStartTrial} style={s.trial} testID={`${testID}-trial`} />
              <Text style={[p.small, s.center]}>{text('valuation.lock.trialNote')}</Text>
            </>
          ) : null}
          {lock.onPlans ? <QuietButton label={text('valuation.lock.plans')} onPress={lock.onPlans} testID={`${testID}-plans`} /> : null}
        </View>
      ) : null}
      {turns ? <FlipFoot label={text('valuation.hint')} /> : null}
    </InfoCard>
  );
  if (!turns) return front;
  return (
    <FlipCard
      rank={rank} front={front} defaultFlipped={defaultFlipped} onFlippedChange={onFlippedChange} style={style} testID={testID}
      labels={{ showBack: text('valuation.showBack'), showFront: text('valuation.showFront') }}
      back={<AnchorsBack {...{ anchors, text, format, testID }} />}
    />
  );
});

function AnchorsBack({ anchors, text, format, testID }: { anchors: readonly ValuationAnchorRow[]; text: CardText; format: CardFormat; testID: string }) {
  const theme = useUITheme(); // the back's own palette
  const s = useStyles(theme);
  const p = usePartStyles(theme);
  const large = useLargeText();
  return (
    <InfoCard kind="list" title={text('valuation.back.title')} subtitle={text('valuation.back.subtitle')} right={<FlipHint label={text('valuation.hintBack')} />}>
      {anchors.map((a, i) => {
        const name = text(`valuation.anchor.${a.id}`);
        const note = joinLine([text(`valuation.anchorNote.${a.id}`), text('valuation.weight', { weight: format.share ? format.share(a.weightPct) : format.percent(a.weightPct, false) })]);
        return (
          <MarkedLine
            key={a.id} divider={i > 0} testID={`${testID}-anchor-${a.id}`} mark={<Mark tone="accent" text={String(i + 1)} />}
            label={`${name}, ${format.price(a.base)}. ${note}`} right={<Text style={[s.price, !large && { textAlign: 'right' }]}>{format.price(a.base)}</Text>}
          >
            <Text style={s.name}>{name}</Text>
            <Text style={p.small}>{note}</Text>
          </MarkedLine>
        );
      })}
      <Text style={[p.lead, { marginTop: 8 }]}>{text('valuation.back.note')}</Text>
    </InfoCard>
  );
}
