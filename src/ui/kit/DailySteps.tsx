import React, { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Text, TouchableOpacity, View, useWindowDimensions, type LayoutRectangle } from 'react-native';
import {
  dailyStepsView, type DailyStepsController, type DailyStepsView,
} from '../../mobile/guide/daily-steps';
import { Card } from './Card';
import { measureInWindow, useGuideTour, type GuideMeasure } from './GuideTour';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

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

function DailyStepsCardImpl({ steps, labels, onOpenStep, onHide, testID = 'daily-steps' }: DailyStepsCardProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const doneCount = steps.filter((st) => st.done && !st.emptyState).length;
  const completed = steps.length > 0 && doneCount === steps.length;
  const close = (
    <TouchableOpacity onPress={onHide} style={s.close} accessibilityRole="button" accessibilityLabel={labels.hide} testID={`${testID}-hide`}>
      {theme.icon({ name: 'close', size: 18, color: theme.colors.textMuted })}
    </TouchableOpacity>
  );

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
        <Text style={s.progress} testID={`${testID}-progress`}>{progressText(labels, doneCount, steps.length)}</Text>
        {close}
      </View>
      {steps.map((step, i) => {
        const empty = step.emptyState;
        const done = step.done && !empty;
        const title = empty ? empty.title : step.title;
        return (
          <TouchableOpacity
            key={step.id}
            style={s.row}
            onPress={empty ? empty.onPress : () => onOpenStep(step.id)}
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
      })}
    </Card>
  );
}

/** 「今天 3 步」 card: numbered rows that tick when read; folds to one line when all are done. */
export const DailyStepsCard = memo(DailyStepsCardImpl);

// ── Hook over the persisted controller ──────────────────────────────────────

export interface UseDailySteps {
  view: DailyStepsView;
  /** False until storage was read; the card should not render before. */
  loaded: boolean;
  markDone: (stepId: string) => void;
  hide: () => void;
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
  useEffect(() => { void controller.load(); }, [controller]);
  useEffect(() => {
    const sub = AppState.addEventListener?.('change', (st) => { if (st === 'active') controller.refresh(); });
    return () => sub?.remove();
  }, [controller]);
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
  return { view, loaded: snap.loaded, markDone, hide };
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
}

/**
 * Calls `onSeen` once a block has been on screen for a second. Never ticks
 * while the app is not active (background, app switcher) or while a guide
 * tour overlay is showing; time on screen starts over afterwards. Returns a ref
 * callback for the block's View (`GuideSection viewRef`, or any View with
 * `collapsable={false}`). Measures in window on a short interval, so it
 * works with any scroll container and no scroll events are needed.
 */
export function useSeenOnScreen({
  enabled, onSeen, minMs = 1000, pollMs = 250, insets, measure = measureInWindow, now = Date.now,
}: SeenOnScreenOptions): (node: View | null) => void {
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
