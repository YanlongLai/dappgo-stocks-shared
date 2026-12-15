import React, { memo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { DEFAULT_CARD_FORMAT, joinLine, messageText, stampMessage, type CardFormat, type CardText, type DataStamp } from '../../mobile/i18n/card-text';
import type { HeadlinePart } from '../../mobile/market/headline';
import { CardHeadline, CardTag, FlipFoot, Mark, MIN_TOUCH, usePartStyles, wellColor, type MarkTone } from './card-parts';
import { mixColors, readableInk } from './contrast';
import { FlipCard, FlipHint } from './FlipCard';
import { InfoCard } from './InfoCard';
import type { CardRank } from './info-card-style';
import type { SectionHeaderIcon } from './SectionHeader';
import { RewardSheet, type RewardOfferContent } from './Sheets';
import { rowLabel } from './TapRow';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { useLargeText } from './useLargeText';
import { useRewardUnlock, type AiSummaryReveal } from './useRewardUnlock';
import { ZoneMeter } from './ZoneMeter';
import type { MeterZone } from './zone-meter';

/** The engine's `market_pulse.direction.label`. */
export type ConclusionDirection = 'up' | 'neutral' | 'down';
/** `up` / `down`: something rose or fell (price colours). `risk`, `event`, `info` never take them. */
export type ConclusionPointKind = 'up' | 'down' | 'risk' | 'event' | 'info';
export interface ConclusionPoint { kind: ConclusionPointKind; text: string }

export const MAX_CONCLUSION_POINTS = 3;

/** One place per word: a position inside the zone would read as a score. */
const DIRECTION: Record<ConclusionDirection, { zone: MeterZone; position: number }> = {
  down: { zone: 'low', position: 1 / 6 }, neutral: { zone: 'mid', position: 1 / 2 }, up: { zone: 'high', position: 5 / 6 },
};

const POINT: Record<ConclusionPointKind, { icon: string; tone: MarkTone }> = {
  up: { icon: 'arrow-up', tone: 'up' }, down: { icon: 'arrow-down', tone: 'down' },
  risk: { icon: 'alert', tone: 'warning' }, event: { icon: 'time-outline', tone: 'accent' }, info: { icon: 'information', tone: 'muted' },
};

export interface ConclusionAnalysis {
  /** 「為什麼偏多？」 */
  title: string;
  /** 「還有 3 個原因 · 1 個風險」: what is there, never the content itself. */
  subtitle?: string;
  /** Open the analysis. After an unlock it runs once the ad is over. */
  onOpen: () => void;
  /** Null or absent: opens directly (Pro, or already unlocked today). */
  lock?: {
    /** The app's rewarded-ad module, the same as for AiSummaryTile. */
    reveal: AiSummaryReveal;
    /** Identity of the analysis (date, symbol, language). */
    contentKey: string;
    offer: RewardOfferContent;
    onSubscribe?: () => void;
  } | null;
}

export const CONCLUSION_KEYS = [
  'conclusion.first', 'conclusion.direction.up', 'conclusion.direction.neutral', 'conclusion.direction.down', 'conclusion.directionA11y',
  'conclusion.watchAd', 'conclusion.linkHint',
] as const;

export type ConclusionCardProps = SectionHeaderIcon & {
  /** 「今日結論」 */
  title: string;
  stamp: DataStamp;
  /** After the date: 「看趨勢、上漲範圍、波動」, 「週末不更新」. */
  note?: string;
  /** A sentence, or `headlineParts(...)` with an emphasised and an underlined word. */
  headline: string | readonly HeadlinePart[];
  /** Opens what the underlined word names. */
  onPressLink?: () => void;
  direction?: ConclusionDirection | null;
  /** Under the headline on a stock's page: valuation, days to earnings. */
  chips?: readonly string[];
  /** The first three are shown. */
  points?: readonly ConclusionPoint[];
  analysis?: ConclusionAnalysis | null;
  /** The other side, e.g. `<KeyLevels … />`. Without it the card does not turn. */
  back?: { title: string; subtitle?: string; content: ReactNode; labels: { showBack: string; showFront: string; hint: string; hintBack: string } } | null;
  /** Default 1, with the 「先看」 tag. Only one card on a page. */
  rank?: CardRank;
  text: CardText;
  format?: CardFormat;
  /** Safe-area inset for the reward sheet. */
  bottomInset?: number;
  defaultFlipped?: boolean;
  onFlippedChange?: (flipped: boolean) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const useStyles = createThemedStyles((theme) => {
  const { colors, readingScale: r } = theme;
  const well = wellColor(theme);
  return {
    body: { gap: 14 },
    points: { gap: 10 },
    point: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    pointText: { flex: 1, minWidth: 0, fontSize: scaleSize(14, r), lineHeight: scaleSize(20, r), color: colors.textHeading },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: well },
    chipText: { fontSize: scaleSize(12, r), fontWeight: '600', color: colors.textHeading },
    teaser: { minHeight: MIN_TOUCH + 12, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: well },
    teaserLarge: { flexDirection: 'column', alignItems: 'flex-start' },
    teaserTexts: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
    teaserTitle: { fontSize: scaleSize(14, r), fontWeight: '700', color: colors.textHeading },
    teaserSub: { fontSize: scaleSize(12, r), marginTop: 2, color: readableInk(colors.textMuted, well) },
    pill: {
      flexShrink: 0, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 99, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6,
      borderColor: mixColors(colors.card, colors.accent, 0.3), backgroundColor: colors.card,
    },
    pillText: { flexShrink: 1, fontSize: scaleSize(12, r), fontWeight: '700', color: readableInk(colors.accent, colors.card) },
    pressed: { opacity: 0.6 },
  } as const;
});

function Teaser({ analysis, watchLabel, offersAd, onPress, testID }: { analysis: ConclusionAnalysis; watchLabel: string; offersAd: boolean; onPress: () => void; testID: string }) {
  const theme = useUITheme();
  const s = useStyles(theme);
  // The pill keeps its width; a long one (German) goes under the text instead of squeezing it.
  const below = useLargeText() || (offersAd && watchLabel.length > 18);
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" testID={testID}
      accessibilityLabel={rowLabel([analysis.title, analysis.subtitle, offersAd ? watchLabel : null])}
      style={({ pressed }) => [s.teaser, offersAd && below && s.teaserLarge, pressed && s.pressed]}
    >
      <View style={[s.teaserTexts, offersAd && below && { flexGrow: 0 }]}>
        <Text style={s.teaserTitle}>{analysis.title}</Text>
        {analysis.subtitle ? <Text style={s.teaserSub}>{analysis.subtitle}</Text> : null}
      </View>
      {offersAd ? (
        <View style={s.pill}>
          {theme.icon({ name: 'lock-closed-outline', size: 13, color: s.pillText.color })}
          <Text style={s.pillText}>{watchLabel}</Text>
        </View>
      ) : theme.icon({ name: 'chevron-forward', size: 16, color: s.teaserSub.color })}
    </Pressable>
  );
}

function Points({ points }: { points: readonly ConclusionPoint[] }) {
  const s = useStyles(useUITheme());
  return (
    <View style={s.points}>
      {points.slice(0, MAX_CONCLUSION_POINTS).map((point, i) => (
        <View key={i} style={s.point} accessible accessibilityLabel={point.text}>
          <Mark {...POINT[point.kind]} />
          <Text style={s.pointText}>{point.text}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * 「今日結論」: the one card to read first. A sentence, where the market leans
 * (a word, never a score), up to three points, and the way to the full
 * analysis: directly, or behind a rewarded ad that a RewardSheet explains
 * first. When no ad is ready the analysis opens, as with AiSummaryTile.
 */
export const ConclusionCard = memo(function ConclusionCard({
  title, stamp, note, headline, onPressLink, direction, chips = [], points = [], analysis, back, rank = 1, text, format = DEFAULT_CARD_FORMAT,
  bottomInset, defaultFlipped, onFlippedChange, style, testID = 'conclusion', kind, icon,
}: ConclusionCardProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const p = usePartStyles(theme);
  const lock = analysis?.lock ?? null;
  const contentKey = lock?.contentKey ?? '';
  const [openedKey, setOpenedKey] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const { unlocked, offersAd, unlock } = useRewardUnlock({ reveal: lock?.reveal ?? null, contentKey, opened: lock == null || openedKey === contentKey });
  const opened = lock == null || openedKey === contentKey || unlocked;

  const open = () => { if (lock) setOpenedKey(contentKey); analysis?.onOpen(); };
  const start = (optedIn: boolean) => unlock({
    title: text('reward.title'), message: lock ? text('reward.body', { duration: lock.offer.duration, until: lock.offer.until }) : '',
    watch: text('reward.watch'), cancel: text('reward.cancel'),
  }, open, optedIn);
  const pressTeaser = () => {
    if (opened) { analysis?.onOpen(); return; }
    if (offersAd) setAsking(true);
    else start(false);
  };

  const word = direction ? text(`conclusion.direction.${direction}`) : '';
  const first = rank === 1 ? <CardTag label={text('conclusion.first')} /> : undefined;
  const front = (
    <InfoCard {...(kind != null ? { kind } : { icon: icon ?? 'sparkles-outline' })} title={title} rank={rank} right={first}
      subtitle={joinLine([messageText(stampMessage(stamp), text, format), note])} testID={`${testID}-front-card`}
      style={back ? undefined : style}>
      <View style={[s.body, back && { flexGrow: 1 }]}>
        <CardHeadline headline={headline} onPressLink={onPressLink} linkHint={text('conclusion.linkHint')} testID={`${testID}-headline`} />
        {chips.length > 0 ? <View style={s.chips}>{chips.map((c) => <View key={c} style={s.chip}><Text style={s.chipText}>{c}</Text></View>)}</View> : null}
        {direction ? (
          <ZoneMeter
            kind="direction" {...DIRECTION[direction]} bubble={word} testID={`${testID}-direction`}
            labels={{ low: text('conclusion.direction.down'), mid: text('conclusion.direction.neutral'), high: text('conclusion.direction.up') }}
            accessibilityLabel={text('conclusion.directionA11y', { direction: word })}
          />
        ) : null}
        {points.length > 0 ? <Points points={points} /> : null}
        {analysis ? <Teaser analysis={analysis} watchLabel={text('conclusion.watchAd')} offersAd={offersAd && !opened} onPress={pressTeaser} testID={`${testID}-analysis`} /> : null}
      </View>
      {back ? <FlipFoot label={back.labels.hint} /> : null}
    </InfoCard>
  );
  return (
    <>
      {back ? (
        <FlipCard
          rank={rank} labels={back.labels} defaultFlipped={defaultFlipped} onFlippedChange={onFlippedChange} style={style} testID={testID}
          front={front}
          back={<InfoCard kind="chart" title={back.title} subtitle={back.subtitle} right={<FlipHint label={back.labels.hintBack} />}>{back.content}</InfoCard>}
        />
      ) : front}
      {lock ? (
        <RewardSheet
          visible={asking} offer={lock.offer} text={text} bottomInset={bottomInset} testID={`${testID}-reward`}
          onClose={() => setAsking(false)} onWatch={() => start(true)} onSubscribe={lock.onSubscribe}
        />
      ) : null}
    </>
  );
});
