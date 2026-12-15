/**
 * 「今天 3 步」 of 2.1.0: ring, summary, and a slim bar. Next to the 2.0.8
 * `DailyStepsCard`, which is unchanged and stays the card for the switch-off
 * path: both take the same steps, controller and gate.
 */
import React, { memo, useCallback, useContext, useEffect, useSyncExternalStore } from 'react';
import { Pressable, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { joinLine, messageText, type CardText } from '../../mobile/i18n/card-text';
import { streakMessage, type DailyStreakController, type DailyStreakView } from '../../mobile/guide/daily-streak';
import { doneColor, usePartStyles, wellColor } from './card-parts';
import { mixColors, readableInk } from './contrast';
import type { DailyStepItem, UserActionGate } from './DailySteps';
import { GuideTarget } from './GuideTour';
import { IconButton } from './IconButton';
import { InfoCard } from './InfoCard';
import { INFO_CARD_RADIUS, type CardRank } from './info-card-style';
import { SectionBodyContext, SectionStackContext } from './section-context';
import { SECTION_GAP } from './styles';
import { TapRow, rowLabel } from './TapRow';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

export interface DailyProgressStep extends DailyStepItem {
  /** Why, while the step is open: 「漲跌、成交量或估值和昨天不同」. */
  detail?: string;
}

export interface DailyProgressCardProps {
  steps: readonly DailyProgressStep[];
  onOpenStep: (id: string) => void;
  /** Reports a step tap so that step may tick (`useDailySteps().gate`). */
  gate?: Pick<UserActionGate, 'noteStepTap'>;
  /** Slim bar; `useDailyStreak` keeps the user's choice. */
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  /** Leave it out to show no streak at all. */
  streak?: DailyStreakView | null;
  /** About how long the open steps take. */
  minutes?: number;
  /** Tomorrow's lesson, in the summary when all is done: 「50 日線怎麼看」. */
  nextLesson?: string | null;
  text: CardText;
  rank?: CardRank;
  /** Tour target id. */
  id?: string;
  viewRef?: (node: View | null) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const RING = 46;
const STROKE = 4.5;

const useStyles = createThemedStyles((theme) => {
  const { colors, isDark, readingScale: r } = theme;
  const well = wellColor(theme);
  const numberFill = mixColors(colors.card, colors.accent, isDark ? 0.14 : 0.08);
  return {
    summary: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
    summaryTexts: { flex: 1, minWidth: 0 },
    big: { fontSize: scaleSize(17, r), lineHeight: scaleSize(23, r), fontWeight: '700', color: colors.textHeading },
    ringText: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: scaleSize(13, r), fontWeight: '700', color: colors.textHeading, fontVariant: ['tabular-nums'] },
    badge: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: numberFill, borderWidth: 1.5, borderColor: mixColors(colors.card, colors.accent, 0.4) },
    badgeText: { fontSize: 13, fontWeight: '700', color: readableInk(colors.accent, numberFill) },
    badgeDone: { backgroundColor: doneColor(isDark), borderColor: doneColor(isDark) },
    slim: {
      minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4, paddingHorizontal: 16, paddingVertical: 10,
      borderRadius: INFO_CARD_RADIUS, borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(20,24,60,0.06)', backgroundColor: colors.card,
    },
    slimTitle: { flexShrink: 1, fontSize: scaleSize(14, r), fontWeight: '700', color: colors.textHeading },
    slimEnd: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
    slimText: { flexShrink: 1, fontSize: scaleSize(13, r), fontWeight: '600', color: colors.textMuted, fontVariant: ['tabular-nums'] },
    track: { flexGrow: 1, flexBasis: 60, height: 6, borderRadius: 3, backgroundColor: mixColors(well, colors.textMuted, 0.15), overflow: 'hidden' },
    fill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  } as const;
});

/** Grows with the text inside it; the sentence beside it says the same. */
function Ring({ done, total, label }: { done: number; total: number; label: string }) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const { fontScale } = useWindowDimensions();
  const size = Math.min(110, RING * Math.max(1, (fontScale * theme.readingScale) / 1.1));
  const radius = (size - STROKE) / 2;
  const length = 2 * Math.PI * radius;
  const share = total > 0 ? done / total : 0;
  return (
    <View style={{ width: size, height: size, justifyContent: 'center' }} testID="daily-ring">
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={mixColors(theme.colors.card, theme.colors.textMuted, 0.18)} strokeWidth={STROKE} />
        {share > 0 ? (
          <Circle
            cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={theme.colors.accent} strokeWidth={STROKE} strokeLinecap="round"
            strokeDasharray={`${length} ${length}`} strokeDashoffset={length * (1 - share)} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <Text style={s.ringText}>{label}</Text>
    </View>
  );
}

export const DailyProgressCard = memo(function DailyProgressCard({
  steps, onOpenStep, gate, collapsed, onCollapsedChange, streak, minutes, nextLesson, text, rank = 2, id, viewRef, style, testID = 'daily-steps',
}: DailyProgressCardProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const p = usePartStyles(theme);
  const inStack = useContext(SectionStackContext);
  const inSection = useContext(SectionBodyContext);
  if (steps.length === 0) return null;
  const isDone = (step: DailyProgressStep) => step.done && !step.emptyState;
  const done = steps.filter(isDone).length;
  const left = steps.length - done;
  const title = text('dailySteps.title');
  const progress = text('dailySteps.progress', { done: String(done), total: String(steps.length) });
  const streakText = streak ? (() => { const m = streakMessage(streak); return m ? messageText(m, text) : null; })() : null;
  const headline = left === 0 ? text('dailySteps.allDone') : text('dailySteps.left', { left: String(left) });
  const detail = joinLine([
    left === 0 ? (nextLesson ? text('dailySteps.tomorrow', { lesson: nextLesson }) : null) : minutes ? text('dailySteps.minutes', { minutes: String(minutes) }) : null,
    streakText,
  ]);

  const body = collapsed ? (
    <Pressable
      onPress={() => onCollapsedChange(false)} accessibilityRole="button" accessibilityState={{ expanded: false }} accessibilityHint={text('dailySteps.expand')}
      accessibilityLabel={rowLabel([title, left === 0 ? text('dailySteps.finished') : progress])} style={({ pressed }) => [s.slim, pressed && p.pressed]} testID={`${testID}-slim`}
    >
      <Text style={s.slimTitle}>{title}</Text>
      <View style={s.track}><View style={[s.fill, { width: `${(done / steps.length) * 100}%` }]} testID={`${testID}-slim-fill`} /></View>
      <View style={s.slimEnd}>
        {left === 0 ? theme.icon({ name: 'checkmark', size: 15, color: readableInk(doneColor(theme.isDark), theme.colors.card) }) : null}
        <Text style={s.slimText}>{left === 0 ? text('dailySteps.finished') : progress}</Text>
        {theme.icon({ name: 'chevron-down', size: 16, color: theme.colors.textMuted })}
      </View>
    </Pressable>
  ) : (
    <InfoCard
      kind="today" title={title} rank={rank} rightIsIcon
      right={<IconButton icon="chevron-up" iconSize={18} accessibilityLabel={text('dailySteps.collapse')} onPress={() => onCollapsedChange(true)} testID={`${testID}-collapse`} />}
    >
      <View style={s.summary} accessible accessibilityLabel={rowLabel([progress, headline, detail])} testID={`${testID}-summary`}>
        <Ring done={done} total={steps.length} label={progress} />
        <View style={s.summaryTexts}>
          <Text style={s.big}>{headline}</Text>
          {detail ? <Text style={p.small}>{detail}</Text> : null}
        </View>
      </View>
      {steps.map((step, i) => {
        const ticked = isDone(step);
        const name = step.emptyState?.title ?? step.title;
        const why = ticked ? null : step.detail;
        return (
          <TapRow
            key={step.id} divider title={name} subtitle={why} testID={`${testID}-step-${step.id}`}
            accessibilityLabel={`${i + 1}. ${rowLabel([name, ticked ? text('dailySteps.stepDone') : null, why])}`}
            onPress={step.emptyState?.onPress ?? (() => { gate?.noteStepTap(step.id); onOpenStep(step.id); })}
            leading={(
              <View style={[s.badge, ticked && s.badgeDone]}>
                {ticked ? theme.icon({ name: 'checkmark', size: 15, color: theme.isDark ? '#0b1f17' : '#ffffff' }) : <Text style={s.badgeText} allowFontScaling={false}>{i + 1}</Text>}
              </View>
            )}
          />
        );
      })}
    </InfoCard>
  );
  // The gap is outside the framed block, as in GuideSection.
  return (
    <View style={[{ marginBottom: inStack || inSection ? 0 : SECTION_GAP }, style]} testID={testID}>
      <SectionBodyContext.Provider value>
        {id != null
          ? <GuideTarget id={id} kind="section" radius={INFO_CARD_RADIUS} viewRef={viewRef}>{body}</GuideTarget>
          : <View ref={viewRef} collapsable={false}>{body}</View>}
      </SectionBodyContext.Provider>
    </View>
  );
});

/**
 * The streak and the slim-bar choice from `createDailyStreak`. Pass what
 * `useDailySteps` says: `day` = the controller's `state.day`, `completed` =
 * `view.completed` (only once `loaded`). A finished day counts once, also when
 * the user had finished today's steps before updating to 2.1.0.
 */
export function useDailyStreak(controller: DailyStreakController, { day, completed }: { day: string; completed: boolean }): {
  streak: DailyStreakView; collapsed: boolean; setCollapsed: (collapsed: boolean) => void; loaded: boolean;
} {
  const { state, loaded } = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => { void controller.load(); }, [controller]);
  useEffect(() => { if (completed) void controller.complete(day); }, [controller, completed, day]);
  const setCollapsed = useCallback((next: boolean) => { void controller.setCollapsed(next); }, [controller]);
  return { streak: controller.view(day), collapsed: state.collapsed, setCollapsed, loaded };
}
