import React, { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AppState, Text, TouchableOpacity, View, useWindowDimensions, type LayoutRectangle, type StyleProp, type ViewStyle,
} from 'react-native';
import {
  dailyStepsView, type DailyStepsController, type DailyStepsView,
} from '../../mobile/guide/daily-steps';
import { Card } from './Card';
import { GuideSection } from './GuideSection';
import { measureInWindow, useGuideTour, type GuideMeasure } from './GuideTour';
import type { SectionKind } from './section-icons';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

// ── User actions ────────────────────────────────────────────────────────────

/**
 * What the user has done on the screen that lets a step tick (0.55.2). A
 * block that is on screen at load does not count as read: a step ticks only
 * after the user tapped it in the card (`noteStepTap`, the card does this) or
 * scrolled the screen themselves (`noteUserScroll`, from the scroll view's
 * `onScrollBeginDrag`, which programmatic scrolls do not fire). Time on
 * screen counts from the first measurement after that action.
 */
export interface UserActionGate {
  /** A real user scroll: `<ScrollView onScrollBeginDrag={gate.noteUserScroll}>`. */
  noteUserScroll: () => void;
  /** The user tapped this step in the card. */
  noteStepTap: (stepId: string) => void;
  /** True once the user scrolled, or tapped `stepId`. */
  armed: (stepId?: string) => boolean;
  /** Forget every action (new market day, app sent to the background). */
  reset: () => void;
}

export function createUserActionGate(): UserActionGate {
  let scrolled = false;
  const taps = new Set<string>();
  return {
    noteUserScroll: () => { scrolled = true; },
    noteStepTap: (stepId) => { taps.add(stepId); },
    armed: (stepId) => scrolled || (stepId != null && taps.has(stepId)),
    reset: () => { scrolled = false; taps.clear(); },
  };
}

// ── Card ────────────────────────────────────────────────────────────────────

export interface DailyStepItem {
  id: string;
  /** e.g. 「看今日市場」. */
  title: string;
  done: boolean;
  /**
   * Replaces the step when it cannot be done yet, e.g. no stocks in the
   * watchlist: 「先加幾檔自選股」 opening "add popular stocks". Never shown as done.
   */
  emptyState?: { title: string; onPress: () => void };
}

export interface DailyStepsLabels {
  /** 「今天 3 步」. */
  title: string;
  /** Folded line when every step is done: 「今天看完了 ✓」. */
  completed: string;
  /** ✕ button for screen readers: 「今天先隱藏」. */
  hide: string;
  /** Spoken after a done step: 「已完成」. */
  done: string;
  /** Progress, `{done}` and `{total}` filled: default "{done}/{total}". */
  progress?: string;
}

export interface DailyStepsCardProps {
  steps: readonly DailyStepItem[];
  labels: DailyStepsLabels;
  /** A step row was tapped: scroll to its block (it ticks once seen for 1 s). */
  onOpenStep: (id: string) => void;
  /** ✕: hide for today. */
  onHide: () => void;
  /**
   * 'section' (default since 0.55.2): a section like every other one, a
   * SectionHeader (today icon, `labels.title`, n/3 and ✕ on the right) above a
   * card with the step rows. 'card': the 0.55.0 single card with the title inside.
   */
  layout?: 'section' | 'card';
  /** Header icon (default 'today'). Section layout only. */
  kind?: SectionKind;
  /** Tour target id: the section is a GuideSection target. Section layout only. */
  id?: string;
  /** Space below (default SECTION_GAP; 0 inside a SectionStack). Section layout only. */
  gapBelow?: number;
  /** Receives the framed View. Section layout only. */
  viewRef?: (node: View | null) => void;
  /** Outer style (horizontal margins). Section layout only. */
  style?: StyleProp<ViewStyle>;
  /** Reports a step tap so that step may tick (`useDailySteps().gate`). */
  gate?: Pick<UserActionGate, 'noteStepTap'>;
  testID?: string;
}

const useStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  title: { flex: 1, fontSize: scaleSize(17, r), fontWeight: '700', color: colors.textHeading },
  progress: { fontSize: scaleSize(14, r), fontWeight: '600', color: colors.textMuted, fontVariant: ['tabular-nums'] },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 10 },
  badge: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.border },
  badgeDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  badgeText: { fontSize: scaleSize(13, r), fontWeight: '700', color: colors.textMuted },
  rowText: { flex: 1, fontSize: scaleSize(15, r), color: colors.text },
  rowTextDone: { color: colors.textMuted },
  folded: { flex: 1, fontSize: scaleSize(15, r), fontWeight: '600', color: colors.textHeading },
}) as const);

function progressText(labels: DailyStepsLabels, done: number, total: number): string {
  return (labels.progress ?? '{done}/{total}').split('{done}').join(String(done)).split('{total}').join(String(total));
}

function DailyStepsCardImpl({
  steps, labels, onOpenStep, onHide, layout = 'section', kind = 'today', id, gapBelow, viewRef, style, gate, testID = 'daily-steps',
}: DailyStepsCardProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const doneCount = steps.filter((st) => st.done && !st.emptyState).length;
  const completed = steps.length > 0 && doneCount === steps.length;
  const close = (
    <TouchableOpacity onPress={onHide} style={s.close} accessibilityRole="button" accessibilityLabel={labels.hide} testID={`${testID}-hide`}>
      {theme.icon({ name: 'close', size: 18, color: theme.colors.textMuted })}
    </TouchableOpacity>
  );
  const progress = <Text style={s.progress} testID={`${testID}-progress`}>{progressText(labels, doneCount, steps.length)}</Text>;
  const rows = steps.map((step, i) => {
    const empty = step.emptyState;
    const done = step.done && !empty;
    const title = empty ? empty.title : step.title;
    const open = empty ? empty.onPress : () => { gate?.noteStepTap(step.id); onOpenStep(step.id); };
    return (
      <TouchableOpacity
        key={step.id}
        style={s.row}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${i + 1}. ${title}${done ? `, ${labels.done}` : ''}`}
        accessibilityState={{ checked: done }}
        testID={`${testID}-step-${step.id}`}
      >
        <View style={[s.badge, done && s.badgeDone]}>
          {done
            ? theme.icon({ name: 'checkmark', size: 14, color: '#ffffff' })
            : <Text style={s.badgeText}>{i + 1}</Text>}
        </View>
        <Text style={[s.rowText, done && s.rowTextDone]} numberOfLines={2}>{title}</Text>
        {theme.icon({ name: 'chevron-forward', size: 16, color: theme.colors.textMuted })}
      </TouchableOpacity>
    );
  });

  if (layout === 'section') {
    // Done: the header stays (every section keeps its icon + title) and the
    // block folds to one row, so the section keeps the same shape and rhythm.
    return (
      <GuideSection
        id={id}
        header={{ kind, title: labels.title, trailing: <>{completed ? null : progress}{close}</>, testID: `${testID}-header` }}
        gapBelow={gapBelow}
        viewRef={viewRef}
        style={style}
        testID={testID}
      >
        {completed ? (
          <Card testID={`${testID}-card`} padding="sm">
            <View style={[s.head, { paddingLeft: 4 }]}>
              <Text style={s.folded} testID={`${testID}-completed`}>{labels.completed}</Text>
            </View>
          </Card>
        ) : (
          <Card testID={`${testID}-card`}>{rows}</Card>
        )}
      </GuideSection>
    );
  }

  if (completed) {
    return (
      <Card testID={testID} padding="sm">
        <View style={[s.head, { paddingLeft: 4 }]}>
          <Text style={s.folded} accessibilityRole="header" testID={`${testID}-completed`}>{labels.completed}</Text>
          {close}
        </View>
      </Card>
    );
  }

  return (
    <Card testID={testID}>
      <View style={s.head}>
        <Text style={s.title} accessibilityRole="header">{labels.title}</Text>
        {progress}
        {close}
      </View>
      {rows}
    </Card>
  );
}

/**
 * 「今天 3 步」: a section (icon + 「今天 3 步」, n/3 and ✕ on the right) over
 * a card of numbered rows that tick when read; the card folds to one row
 * 「今天看完了 ✓」 when all are done. `layout="card"` keeps the 0.55.0 card.
 */
export const DailyStepsCard = memo(DailyStepsCardImpl);

// ── Hook over the persisted controller ──────────────────────────────────────

export interface UseDailySteps {
  view: DailyStepsView;
  /** False until storage was read; the card should not render before. */
  loaded: boolean;
  markDone: (stepId: string) => void;
  hide: () => void;
  /**
   * User actions on this screen (one per hook): pass to `DailyStepsCard gate`
   * and `useSeenOnScreen({ requireUserAction })`; reset when the app goes to
   * the background and on a new market day.
   */
  gate: UserActionGate;
  /** `gate.noteUserScroll`, for the screen's `onScrollBeginDrag`. */
  noteUserScroll: () => void;
}

/**
 * Today's steps from a `createDailySteps` controller. Sends the start event
 * once per day when the card becomes visible, rolls to a new day when the
 * app returns to the foreground and at the market's midnight while open.
 */
export function useDailySteps(controller: DailyStepsController, steps: readonly string[], enabled: boolean): UseDailySteps {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  const [gate] = useState(createUserActionGate);
  useEffect(() => { void controller.load(); }, [controller]);
  useEffect(() => {
    const sub = AppState.addEventListener?.('change', (st) => {
      if (st === 'active') controller.refresh();
      // Coming back later is a new look at the screen: scroll or tap again.
      if (st === 'background') gate.reset();
    });
    return () => sub?.remove();
  }, [controller, gate]);
  // A new market day starts without user actions (not on the first load).
  const dayRef = useRef<{ day: string; loaded: boolean } | null>(null);
  useEffect(() => {
    const prev = dayRef.current;
    if (prev && prev.loaded && prev.day !== snap.state.day) gate.reset();
    dayRef.current = { day: snap.state.day, loaded: snap.loaded };
  }, [snap.state.day, snap.loaded, gate]);
  // Midnight rollover while the app stays open (timers pause in the
  // background; the foreground listener above covers that).
  useEffect(() => {
    const ms = Math.min(controller.msUntilNextDay() + 1000, 2 ** 31 - 1);
    const timer = setTimeout(() => controller.refresh(), ms);
    return () => clearTimeout(timer);
  }, [controller, snap.state.day]);
  const view = dailyStepsView(snap.state, steps, { enabled: enabled && snap.loaded, tradingDay: snap.tradingDay });
  useEffect(() => {
    if (view.visible) void controller.shown(stepsRef.current);
  }, [view.visible, controller, snap.state.day]);
  const markDone = useCallback((id: string) => { void controller.markDone(stepsRef.current, id); }, [controller]);
  const hide = useCallback(() => { void controller.hide(stepsRef.current); }, [controller]);
  return { view, loaded: snap.loaded, markDone, hide, gate, noteUserScroll: gate.noteUserScroll };
}

// ── Seen on screen ──────────────────────────────────────────────────────────

/**
 * A block counts as on screen when at least half of it (or, for a block
 * taller than the screen, half the screen) is inside the visible area.
 */
export function isMostlyOnScreen(
  rect: LayoutRectangle, windowHeight: number, insets: { top: number; bottom: number } = { top: 0, bottom: 0 }, share = 0.5,
): boolean {
  if (!(rect.width > 0 && rect.height > 0)) return false;
  const top = insets.top;
  const bottom = windowHeight - insets.bottom;
  const overlap = Math.min(rect.y + rect.height, bottom) - Math.max(rect.y, top);
  return overlap > 0 && overlap >= share * Math.min(rect.height, bottom - top);
}

export interface SeenOnScreenOptions {
  /**
   * Watch only while true. Must include the screen's focus (`useIsFocused()`):
   * a dashboard covered by a pushed screen is still mounted and laid out.
   * E.g. `isFocused && daily.view.visible && !daily.view.done.includes(id)`.
   */
  enabled: boolean;
  /** Called once when the block stayed on screen for `minMs`. Latest callback is used. */
  onSeen: () => void;
  /** Default 1000. */
  minMs?: number;
  /** How often to measure (default 250). */
  pollMs?: number;
  /** Safe-area / header insets of the visible area. */
  insets?: { top: number; bottom: number };
  /** Injectable for tests (default measureInWindow). */
  measure?: GuideMeasure;
  /** Injectable clock (default Date.now). */
  now?: () => number;
  /**
   * Tick only after a user action (0.55.2, recommended): the step was tapped
   * in the card (`stepId`) or the user scrolled the screen. A block already
   * on screen at load does not tick until then, and its second on screen
   * starts after the action. Pass `useDailySteps().gate`.
   */
  requireUserAction?: Pick<UserActionGate, 'armed'>;
  /** The step this block belongs to, for taps in the card. */
  stepId?: string;
}

/**
 * Calls `onSeen` once a block has been on screen for a second. Never ticks
 * while the app is not active (background, app switcher) or while a guide
 * tour overlay is showing; time on screen starts over afterwards. Returns a ref
 * callback for the block's View (`GuideSection viewRef`, or any View with
 * `collapsable={false}`). Measures in window on a short interval, so it
 * works with any scroll container; the only scroll event it needs is the
 * screen's `onScrollBeginDrag` for `requireUserAction` (use it: a block on
 * screen at launch must not tick before the user does anything).
 */
export function useSeenOnScreen({
  enabled, onSeen, minMs = 1000, pollMs = 250, insets, measure = measureInWindow, now = Date.now, requireUserAction, stepId,
}: SeenOnScreenOptions): (node: View | null) => void {
  const gateRef = useRef(requireUserAction);
  gateRef.current = requireUserAction;
  const stepRef = useRef(stepId);
  stepRef.current = stepId;
  const [node, setNode] = useState<View | null>(null);
  const onSeenRef = useRef(onSeen);
  onSeenRef.current = onSeen;
  const { height: winH } = useWindowDimensions();
  const insetTop = insets?.top ?? 0;
  const insetBottom = insets?.bottom ?? 0;
  const nowRef = useRef(now);
  nowRef.current = now;
  const tourActive = useGuideTour().active;
  const watching = enabled && !tourActive;

  useEffect(() => {
    if (!watching || !node) return;
    let alive = true;
    let busy = false;
    let since: number | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    // Only 'background' / 'inactive' count as away ('unknown' at launch is the app starting in front).
    const away = (st: unknown) => st === 'background' || st === 'inactive';
    let appAway = away(AppState.currentState);
    const sub = AppState.addEventListener?.('change', (st) => {
      appAway = away(st);
      if (appAway) since = null;
    });
    const stop = () => { alive = false; if (timer) clearInterval(timer); timer = null; sub?.remove(); };
    const tick = async () => {
      if (!alive || busy) return;
      if (appAway) { since = null; return; }
      const gate = gateRef.current;
      if (gate && !gate.armed(stepRef.current)) { since = null; return; } // no user action yet
      busy = true;
      try {
        const t = nowRef.current(); // when the position was asked for
        const box = await measure(node);
        if (!alive) return;
        if (appAway) { since = null; return; } // went away while measuring
        if (box && isMostlyOnScreen(box, winH, { top: insetTop, bottom: insetBottom })) {
          if (since == null) since = t;
          if (t - since >= minMs) { stop(); onSeenRef.current(); }
        } else {
          since = null; // scrolled away: start over
        }
      } finally {
        busy = false;
      }
    };
    timer = setInterval(() => { void tick(); }, pollMs);
    void tick();
    return stop;
  }, [watching, node, measure, minMs, pollMs, winH, insetTop, insetBottom]);

  return useCallback((n: View | null) => setNode(n), []);
}
