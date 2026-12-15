import React, {
  createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import {
  AccessibilityInfo, BackHandler, Modal, Platform, StatusBar, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions,
  type LayoutRectangle, type StyleProp, type ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { GuideEvent } from '../../mobile/guide/guide-state';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { CARD_RADIUS } from './styles';

/**
 * Screen tour: highlights real blocks one at a time with one sentence each.
 *
 *   <GuideProvider insets={safeAreaInsets}>   // once, around the screen
 *     <GuideTarget id="market" style={styles.block}><MarketBlock/></GuideTarget>
 *   </GuideProvider>
 *
 *   const tour = useGuideTour();
 *   tour.start({ guide: 'dashboard', steps: [{ target: 'market', text: '…' }], labels, onFinish });
 *
 * - Before a step shows, its block is measured until it stops moving (two
 *   laid-out measurements within 1 pt, every 50 ms, up to 600 ms; a block
 *   not laid out yet keeps it waiting), so a screen still laying out is not
 *   framed at its old position. While shown, the hole follows the block:
 *   it is measured every 250 ms (the poll does the real work: a block moved
 *   by content above it gets no layout event of its own); a target's
 *   onLayout only triggers an earlier measurement.
 * - A block off screen is brought into view with the run's `scrollIntoView`
 *   when given (waited for at most 1 s, then measured after one interval so
 *   a late animated scroll is not settled at the old position); a step
 *   whose block is still not on screen is skipped; if no step could be
 *   shown the run ends with 'unavailable' (try again later).
 * - Unmounting the provider cancels a run silently (no onFinish, no scroll).
 * - Tour steps point only at a `GuideSection` or a fixed header control
 *   (`GuideTarget kind="control"`); `tourTargetProblems` checks it in tests.
 * - One run at a time: start() while a tour is showing is ignored.
 * - The bubble always stays inside the safe area, over the block when there
 *   is no room above or below it, so Skip and Next can always be reached.
 * - GuideTarget adds one wrapper View: pass the child's layout style
 *   (flex, margins) as `style`.
 * - The highlight follows the block's rounded corners: `radius` is the
 *   block's corner radius (default the kit card radius; 0 for a square block).
 * - iOS: the overlay is a plain View drawn over the provider's children, never
 *   an RN Modal. A tour starts on a timer, so a Modal would be presented while
 *   another one (a DappGo modal, an ⓘ sheet, a menu) presents or shows; UIKit
 *   presents only one view controller at a time, the other one's present fails,
 *   and its full-screen host view stays in the tree, invisible, taking every
 *   touch (2.0.8: the push pre-prompt under the dashboard tour froze the app).
 *   Any Modal now simply presents over the tour. Put the provider at the app
 *   root (around the navigator) so the overlay also covers the header and tab
 *   bar. Android keeps one Modal per run (dialogs stack there), mounted from
 *   the first step to the end and never remounted between steps.
 */

export interface GuideStep {
  target: string;
  text: string;
}

export interface GuideTourLabels {
  next: string;
  done: string;
  skip: string;
  /** Position, e.g. "{value}" -> "1 / 3". */
  step?: string;
}

/**
 * 'interrupted': the app stopped the run (e.g. the user left the screen with
 * a tab tap mid-tour). Like 'unavailable', it is not "seen": show it again
 * on a later visit.
 */
export type GuideTourResult = 'completed' | 'skipped' | 'unavailable' | 'interrupted';

export interface GuideTourRun {
  guide: string;
  steps: readonly GuideStep[];
  labels: GuideTourLabels;
  onFinish?: (result: GuideTourResult) => void;
  onEvent?: (event: GuideEvent) => void;
  /**
   * Bring a block that is off screen into view (the app scrolls its
   * ScreenScroll to it) and resolve when done. The tour measures again and
   * skips the step only if the block is still off screen.
   */
  scrollIntoView?: (target: string) => Promise<void> | void;
}

export interface GuideInsets { top: number; bottom: number }

/** Where a View is on screen; null when it is not laid out. Injectable for tests. */
export type GuideMeasure = (node: View) => Promise<LayoutRectangle | null>;
type Measure = GuideMeasure;

/** Default measure: `measureInWindow`, null for an empty box. */
export const measureInWindow: Measure = (node) =>
  new Promise((resolve) => {
    if (typeof node?.measureInWindow !== 'function') return resolve(null);
    node.measureInWindow((x, y, width, height) =>
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
  });

interface GuideRegistry {
  register: (id: string, node: View, radius: number) => void;
  unregister: (id: string, node: View) => void;
  /** A target was laid out again: the shown step may have moved. */
  layout: () => void;
  start: (run: GuideTourRun) => boolean;
  /** End the run in progress (if `guide` is given, only when it is that guide). */
  stop: (guide?: string) => void;
}

/** Measuring cadence. `intervalMs: 0` measures back to back (tests). */
export interface GuideSettle {
  /** Time between measurements while waiting for a block to stop moving (default 50). */
  intervalMs?: number;
  /** Give up waiting after this long and use the last measurement (default 600). */
  timeoutMs?: number;
  /** While a step is shown, measure it again this often and follow it if it moved (default 250; 0 = off). */
  pollMs?: number;
  /** Stop waiting for the run's `scrollIntoView` after this long and measure anyway (default 1000). */
  scrollTimeoutMs?: number;
}

/**
 * Two measurements of the same block agree within 1 pt. A missing
 * measurement never agrees: a block that is not laid out yet is not settled.
 */
export function sameRect(a: LayoutRectangle | null, b: LayoutRectangle | null, tolerance = 1): boolean {
  if (a == null || b == null) return false;
  return Math.abs(a.x - b.x) <= tolerance && Math.abs(a.y - b.y) <= tolerance
    && Math.abs(a.width - b.width) <= tolerance && Math.abs(a.height - b.height) <= tolerance;
}

const wait = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());

/** The app's scroll, but never longer than `ms`: a promise that never settles cannot hang the tour. */
async function within(ms: number, task: () => Promise<void> | void): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.resolve().then(task).catch(() => undefined), // the app could not scroll: measure as is
      new Promise<void>((r) => { timer = setTimeout(r, ms); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const RegistryContext = createContext<GuideRegistry | null>(null);
const ActiveContext = createContext(false);

/**
 * What a tour step may point at (2.0.8 rule): a whole `GuideSection` (header
 * to the bottom of its last card) or a fixed header control. Anything else
 * frames spacing or half a block.
 */
export const GUIDE_TARGET_KINDS = ['section', 'control'] as const;
export type GuideTargetKind = (typeof GUIDE_TARGET_KINDS)[number];

/** Wrap a block so a tour can point at it. Prefer `GuideSection`; use `kind="control"` on fixed header controls. */
export function GuideTarget({ id, children, style, radius = CARD_RADIUS, kind, viewRef }: {
  id: string; children: ReactNode; style?: StyleProp<ViewStyle>;
  /** Corner radius of the block, so the highlight follows it. */
  radius?: number;
  /** 'section' (set by GuideSection) or 'control' (a fixed header button). Checked by `tourTargetProblems`. */
  kind?: GuideTargetKind;
  /** Also receives the measured View, e.g. for `useSeenOnScreen`. */
  viewRef?: (node: View | null) => void;
}) {
  const registry = useContext(RegistryContext);
  const last = useRef<View | null>(null);
  const ref = useCallback((node: View | null) => {
    if (registry) {
      if (node) {
        last.current = node;
        registry.register(id, node, radius);
      } else if (last.current) {
        registry.unregister(id, last.current);
        last.current = null;
      }
    }
    viewRef?.(node);
  }, [registry, id, radius, viewRef]);
  const onLayout = registry?.layout;
  return <View ref={ref} collapsable={false} style={style} onLayout={onLayout} testID={`guide-target-${id}`}>{children}</View>;
}

/** A tour step whose target is missing or is not a section / fixed control. */
export interface TourTargetProblem { step: number; target: string; problem: 'missing' | 'unframed' }

/**
 * Guard for app tests: every step must point at a rendered GuideTarget whose
 * `kind` is 'section' or 'control'.
 *
 *   const targets = screen.UNSAFE_getAllByType(GuideTarget).map((t) => t.props);
 *   expect(tourTargetProblems(DASHBOARD_STEPS, targets)).toEqual([]);
 */
export function tourTargetProblems(
  steps: readonly Pick<GuideStep, 'target'>[],
  targets: readonly { id: string; kind?: string | null }[],
): TourTargetProblem[] {
  const kinds = new Map<string, string | null | undefined>();
  for (const t of targets) if (!kinds.has(t.id) || kinds.get(t.id) == null) kinds.set(t.id, t.kind);
  const problems: TourTargetProblem[] = [];
  steps.forEach((s, i) => {
    if (!kinds.has(s.target)) problems.push({ step: i + 1, target: s.target, problem: 'missing' });
    else if (!(GUIDE_TARGET_KINDS as readonly string[]).includes(kinds.get(s.target) ?? '')) {
      problems.push({ step: i + 1, target: s.target, problem: 'unframed' });
    }
  });
  return problems;
}

/** Start a tour on the current screen. Outside a provider start() returns false. */
export function useGuideTour(): { start: (run: GuideTourRun) => boolean; stop: (guide?: string) => void; active: boolean } {
  const registry = useContext(RegistryContext);
  const active = useContext(ActiveContext);
  return useMemo(() => ({
    start: registry?.start ?? (() => false),
    stop: registry?.stop ?? (() => {}),
    active,
  }), [registry, active]);
}

/**
 * The dimmed area: everything except a rounded rectangle (even-odd fill).
 * The outer rectangle is far larger than any screen; the Svg clips it.
 */
export function dimPath(hole: { left: number; top: number; width: number; height: number }, radius: number): string {
  const { left: x, top: y, width: w, height: h } = hole;
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const outer = 'M-10000 -10000H20000V20000H-10000Z';
  const inner = `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}`
    + `A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}`
    + `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  return `${outer} ${inner}`;
}

const useStyles = createThemedStyles(({ colors, readingScale: r, isDark }) => ({
  hole: { position: 'absolute', borderWidth: 2, borderColor: colors.accent },
  bubble: {
    position: 'absolute', left: 16, right: 16, padding: 16, borderRadius: 16,
    backgroundColor: colors.surfaceCard, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  text: { fontSize: scaleSize(16, r), lineHeight: scaleSize(23, r), color: colors.textHeading },
  row: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  count: { flex: 1, fontSize: scaleSize(13, r), color: colors.textMuted },
  skip: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  skipText: { fontSize: scaleSize(15, r), fontWeight: '600', color: colors.textMuted },
  next: { minHeight: 44, paddingHorizontal: 18, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.accent },
  nextText: { fontSize: scaleSize(15, r), fontWeight: '700', color: '#ffffff' },
}) as const);

const PAD = 6;
const GAP = 12;
/** Room the bubble needs; with less on both sides it sits over the block. */
export const BUBBLE_ROOM = 170;

/** Where the hole and the bubble go. Pure, for tests. */
export function tourLayout(rect: LayoutRectangle, win: { width: number; height: number }, insets: GuideInsets, radius = CARD_RADIUS) {
  const top = Math.max(0, rect.y - PAD);
  const left = Math.max(0, rect.x - PAD);
  const right = Math.min(win.width, rect.x + rect.width + PAD);
  const bottom = Math.min(win.height, rect.y + rect.height + PAD);
  const roomBelow = win.height - insets.bottom - bottom - GAP;
  const roomAbove = top - insets.top - GAP;
  let bubble: { top: number } | { bottom: number };
  if (roomBelow >= BUBBLE_ROOM && roomBelow >= roomAbove) bubble = { top: bottom + GAP };
  else if (roomAbove >= BUBBLE_ROOM) bubble = { bottom: win.height - top + GAP };
  else bubble = { bottom: insets.bottom + 16 }; // no room: over the block, inside the safe area
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  // Concentric with the block's corners (the hole is PAD larger on each side).
  const holeRadius = radius > 0 ? Math.min(radius + PAD, width / 2, height / 2) : 0;
  return { hole: { left, top, width, height }, radius: holeRadius, bubble };
}

export function GuideProvider({
  children, measure = measureInWindow, insets = { top: 48, bottom: 34 }, settle,
}: { children: ReactNode; measure?: Measure; insets?: GuideInsets; settle?: GuideSettle }) {
  const nodes = useRef(new Map<string, { node: View; radius: number }>());
  const runRef = useRef<GuideTourRun | null>(null);
  const generation = useRef(0);
  const shownAny = useRef(false);
  const advancing = useRef(false);
  const [run, setRun] = useState<GuideTourRun | null>(null);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<(LayoutRectangle & { radius: number }) | null>(null);
  const rectRef = useRef(rect);
  rectRef.current = rect;
  const { width: winW, height: winH } = useWindowDimensions();
  const intervalMs = settle?.intervalMs ?? 50;
  const timeoutMs = settle?.timeoutMs ?? 600;
  const pollMs = settle?.pollMs ?? 250;
  const scrollTimeoutMs = settle?.scrollTimeoutMs ?? 1000;

  // Unmount: any run in progress stops here, silently.
  useEffect(() => () => {
    generation.current += 1;
    runRef.current = null;
  }, []);

  const finish = useCallback((result: GuideTourResult, at: number) => {
    const current = runRef.current;
    if (!current) return;
    runRef.current = null;
    generation.current += 1; // any pending measure is now stale
    setRun(null);
    setRect(null);
    setIndex(0);
    if (result === 'skipped') current.onEvent?.({ type: 'guide_skipped', guide: current.guide, step: at + 1 });
    else if (result === 'completed') current.onEvent?.({ type: 'guide_completed', guide: current.guide, steps: current.steps.length });
    current.onFinish?.(result);
  }, []);

  // Measure a target until two laid-out measurements agree (the screen
  // stopped laying out) or the timeout passes; then the last laid-out one, or
  // null. undefined = the run changed meanwhile. `delayFirst` waits one
  // interval first (after a scroll that may start late).
  const settleBox = useCallback(async (target: string, token: number, delayFirst = false): Promise<LayoutRectangle | null | undefined> => {
    const tries = intervalMs > 0 ? Math.max(2, Math.ceil(timeoutMs / intervalMs) + 1) : 12;
    let prev: LayoutRectangle | null = null;
    for (let n = 0; n < tries; n++) {
      if (n > 0 || delayFirst) await wait(intervalMs);
      if (token !== generation.current) return undefined;
      const entry = nodes.current.get(target); // looked up each time: a block may mount or remount meanwhile
      const box = entry ? await measure(entry.node) : null;
      if (token !== generation.current) return undefined;
      if (sameRect(prev, box)) return box;
      prev = box;
    }
    return prev;
  }, [intervalMs, measure, timeoutMs]);

  const onScreen = useCallback((box: LayoutRectangle | null | undefined): box is LayoutRectangle =>
    box != null && box.y + box.height > 0 && box.y < winH, [winH]);
  /** Enough of the block to point at: all of it, or a third of the screen. One that only peeks in is scrolled to first. */
  const wellOnScreen = useCallback((box: LayoutRectangle | null): boolean =>
    box != null && Math.min(box.y + box.height, winH) - Math.max(box.y, 0) >= Math.min(box.height, winH / 3), [winH]);

  // Show the first step at or after `from` whose block is (or can be brought) on screen.
  const show = useCallback(async (from: number, remeasure = false) => {
    const current = runRef.current;
    const token = generation.current;
    if (!current) return;
    const live = () => token === generation.current && runRef.current === current;
    for (let i = from; i < current.steps.length; i++) {
      const target = current.steps[i].target;
      let box = await settleBox(target, token);
      if (box === undefined || !live()) return; // skipped or replaced meanwhile
      if (!wellOnScreen(box) && current.scrollIntoView) {
        const scroll = current.scrollIntoView;
        await within(scrollTimeoutMs, () => scroll(target));
        if (!live()) return;
        box = await settleBox(target, token, true);
        if (box === undefined || !live()) return;
      }
      if (onScreen(box)) {
        shownAny.current = true;
        setIndex(i);
        setRect({ ...box, radius: nodes.current.get(target)?.radius ?? CARD_RADIUS });
        if (!remeasure) {
          current.onEvent?.({ type: 'guide_step', guide: current.guide, step: i + 1 });
          AccessibilityInfo.announceForAccessibility?.(current.steps[i].text);
        }
        return;
      }
    }
    finish(shownAny.current ? 'completed' : 'unavailable', current.steps.length - 1);
  }, [finish, onScreen, wellOnScreen, scrollTimeoutMs, settleBox]);

  const start = useCallback((next: GuideTourRun) => {
    if (runRef.current || next.steps.length === 0) return false;
    runRef.current = next;
    generation.current += 1;
    shownAny.current = false;
    setIndex(0);
    setRect(null);
    setRun(next);
    next.onEvent?.({ type: 'guide_started', guide: next.guide, steps: next.steps.length });
    void show(0);
    return true;
  }, [show]);

  // Rotation or resize: measure the current step again.
  const indexRef = useRef(index);
  indexRef.current = index;
  useEffect(() => {
    if (runRef.current && shownAny.current) {
      generation.current += 1;
      void show(indexRef.current, true);
    }
  }, [winW, winH, show]);

  // The shown step's block moved (data arrived above it, a target was laid
  // out again): follow it. A pending step change (advancing) owns the hole.
  const following = useRef(false);
  const followAgain = useRef(false);
  const follow = useCallback(async (): Promise<void> => {
    const current = runRef.current;
    if (!current || !rectRef.current || advancing.current) return;
    if (following.current) { followAgain.current = true; return; } // measure once more after this one
    followAgain.current = false;
    const at = indexRef.current;
    const token = generation.current;
    const entry = nodes.current.get(current.steps[at]?.target ?? '');
    if (!entry) return;
    following.current = true;
    try {
      const box = await measure(entry.node);
      if (token !== generation.current || runRef.current !== current || indexRef.current !== at || advancing.current) return;
      const shown = rectRef.current;
      if (box && shown && !sameRect(box, shown)) setRect({ ...box, radius: entry.radius });
    } finally {
      following.current = false;
    }
    if (followAgain.current) return follow();
  }, [measure]);
  const layout = useCallback(() => { void follow(); }, [follow]);
  const showing = run != null && rect != null;
  useEffect(() => {
    if (!showing || pollMs <= 0) return;
    const timer = setInterval(() => { void follow(); }, pollMs);
    return () => clearInterval(timer);
  }, [showing, pollMs, follow]);

  const register = useCallback((id: string, node: View, radius: number) => { nodes.current.set(id, { node, radius }); }, []);
  const unregister = useCallback((id: string, node: View) => {
    if (nodes.current.get(id)?.node === node) nodes.current.delete(id);
  }, []);
  // The app ends a run, e.g. when its screen loses focus (a tab tap mid-tour:
  // the native tab bar sits above the overlay). Not seen: 'interrupted'.
  const stop = useCallback((guide?: string) => {
    const current = runRef.current;
    if (!current || (guide != null && current.guide !== guide)) return;
    finish('interrupted', indexRef.current);
  }, [finish]);
  const registry = useMemo(() => ({ register, unregister, layout, start, stop }), [register, unregister, layout, start, stop]);

  const step = run && rect ? run.steps[index] : undefined;
  return (
    <RegistryContext.Provider value={registry}>
      <ActiveContext.Provider value={run != null}>
        {children}
        {run && rect && step ? (
          <TourOverlay
            run={run}
            index={index}
            step={step}
            // The Modal (Android) starts under the status bar, but a measured position starts below it.
            layout={tourLayout({ ...rect, y: rect.y + (tourUsesModal() ? StatusBar.currentHeight ?? 0 : 0) }, { width: winW, height: winH }, insets, rect.radius)}
            onNext={() => {
              if (advancing.current) return; // a double tap advances once
              if (index >= run.steps.length - 1) return finish('completed', index);
              advancing.current = true;
              void show(index + 1).finally(() => { advancing.current = false; });
            }}
            onSkip={() => finish('skipped', index)}
          />
        ) : null}
      </ActiveContext.Provider>
    </RegistryContext.Provider>
  );
}

/**
 * How the overlay is hosted. iOS (and web): an in-tree View, never a native
 * presentation (see the header). Android: one Modal, whose back button skips.
 */
export function tourUsesModal(os: string = Platform.OS): boolean {
  return os === 'android';
}

const TourOverlay = memo(function TourOverlay({
  run, index, step, layout, onNext, onSkip,
}: {
  run: GuideTourRun; index: number; step: GuideStep; layout: ReturnType<typeof tourLayout>;
  onNext: () => void; onSkip: () => void;
}) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const last = index >= run.steps.length - 1;
  const { hole, radius } = layout;
  const dim = theme.isDark ? 'rgba(0,0,0,0.66)' : 'rgba(15,20,30,0.55)';
  const count = run.labels.step?.replace('{value}', `${index + 1} / ${run.steps.length}`) ?? `${index + 1} / ${run.steps.length}`;
  const modal = tourUsesModal();
  const { width: winW, height: winH } = useWindowDimensions();
  // In-tree overlay: hole and bubble are in window coordinates, so offset them
  // by where the provider's box starts in the window (0,0 at the app root).
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const root = useRef<View>(null);
  const place = useCallback(() => {
    if (modal) return;
    root.current?.measureInWindow?.((x, y) => {
      if (Number.isFinite(x) && Number.isFinite(y)) setOrigin((o) => (o.x === x && o.y === y ? o : { x, y }));
    });
  }, [modal]);
  // A hardware back button skips the tour (on the Modal, onRequestClose does it).
  const skipRef = useRef(onSkip);
  skipRef.current = onSkip;
  useEffect(() => {
    if (modal) return undefined;
    const sub = BackHandler.addEventListener?.('hardwareBackPress', () => { skipRef.current(); return true; });
    return () => sub?.remove();
  }, [modal]);
  const content = (
    <View
      ref={root}
      style={modal ? StyleSheet.absoluteFill : [StyleSheet.absoluteFill, styles.layer]}
      onLayout={place}
      // Touches outside the bubble stop here, as they did on the Modal.
      onStartShouldSetResponder={() => true}
      accessibilityViewIsModal
      testID="guide-tour"
    >
      <View pointerEvents="box-none" style={modal ? StyleSheet.absoluteFill : { position: 'absolute', left: -origin.x, top: -origin.y, width: winW, height: winH }} testID="guide-tour-frame">
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" testID="guide-tour-dim">
          <Path d={dimPath(hole, radius)} fill={dim} fillRule="evenodd" />
        </Svg>
        <View pointerEvents="none" style={[s.hole, hole, { borderRadius: radius }]} testID="guide-tour-hole" />
        <View style={[s.bubble, layout.bubble]} testID="guide-tour-bubble">
          <Text style={s.text}>{step.text}</Text>
          <View style={s.row}>
            <Text style={s.count}>{count}</Text>
            {!last ? (
              <TouchableOpacity style={s.skip} onPress={onSkip} accessibilityRole="button" accessibilityLabel={run.labels.skip} testID="guide-tour-skip">
                <Text style={s.skipText}>{run.labels.skip}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={s.next} onPress={onNext} accessibilityRole="button" accessibilityLabel={last ? run.labels.done : run.labels.next} testID="guide-tour-next">
              <Text style={s.nextText}>{last ? run.labels.done : run.labels.next}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );
  if (!modal) return content;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onSkip} statusBarTranslucent>
      {content}
    </Modal>
  );
});

const styles = StyleSheet.create({
  // Above every sibling drawn by the provider's children (screens, tab bar).
  layer: { zIndex: 10000, elevation: 10000 },
});
