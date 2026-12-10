import React, {
  createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import {
  AccessibilityInfo, Modal, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions,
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
 * - A step whose block is not on screen is skipped; if no step could be
 *   shown the run ends with 'unavailable' (not seen: try again later).
 * - One run at a time: start() while a tour is showing is ignored.
 * - The bubble always stays inside the safe area, over the block when there
 *   is no room above or below it, so Skip and Next can always be reached.
 * - GuideTarget adds one wrapper View: pass the child's layout style
 *   (flex, margins) as `style`.
 * - The highlight follows the block's rounded corners: `radius` is the
 *   block's corner radius (default the kit card radius; 0 for a square block).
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

export type GuideTourResult = 'completed' | 'skipped' | 'unavailable';

export interface GuideTourRun {
  guide: string;
  steps: readonly GuideStep[];
  labels: GuideTourLabels;
  onFinish?: (result: GuideTourResult) => void;
  onEvent?: (event: GuideEvent) => void;
}

export interface GuideInsets { top: number; bottom: number }

type Measure = (node: View) => Promise<LayoutRectangle | null>;

const measureInWindow: Measure = (node) =>
  new Promise((resolve) => {
    if (typeof node?.measureInWindow !== 'function') return resolve(null);
    node.measureInWindow((x, y, width, height) =>
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
  });

interface GuideRegistry {
  register: (id: string, node: View, radius: number) => void;
  unregister: (id: string, node: View) => void;
  start: (run: GuideTourRun) => boolean;
}

const RegistryContext = createContext<GuideRegistry | null>(null);
const ActiveContext = createContext(false);

/** Wrap a block so a tour can point at it. */
export function GuideTarget({ id, children, style, radius = CARD_RADIUS }: {
  id: string; children: ReactNode; style?: StyleProp<ViewStyle>;
  /** Corner radius of the block, so the highlight follows it. */
  radius?: number;
}) {
  const registry = useContext(RegistryContext);
  const last = useRef<View | null>(null);
  const ref = useCallback((node: View | null) => {
    if (!registry) return;
    if (node) {
      last.current = node;
      registry.register(id, node, radius);
    } else if (last.current) {
      registry.unregister(id, last.current);
      last.current = null;
    }
  }, [registry, id, radius]);
  return <View ref={ref} collapsable={false} style={style} testID={`guide-target-${id}`}>{children}</View>;
}

/** Start a tour on the current screen. Outside a provider start() returns false. */
export function useGuideTour(): { start: (run: GuideTourRun) => boolean; active: boolean } {
  const registry = useContext(RegistryContext);
  const active = useContext(ActiveContext);
  return useMemo(() => ({ start: registry?.start ?? (() => false), active }), [registry, active]);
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
  children, measure = measureInWindow, insets = { top: 48, bottom: 34 },
}: { children: ReactNode; measure?: Measure; insets?: GuideInsets }) {
  const nodes = useRef(new Map<string, { node: View; radius: number }>());
  const runRef = useRef<GuideTourRun | null>(null);
  const generation = useRef(0);
  const shownAny = useRef(false);
  const advancing = useRef(false);
  const [run, setRun] = useState<GuideTourRun | null>(null);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<(LayoutRectangle & { radius: number }) | null>(null);
  const { width: winW, height: winH } = useWindowDimensions();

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

  // Show the first step at or after `from` whose block is on screen.
  const show = useCallback(async (from: number, remeasure = false) => {
    const current = runRef.current;
    const token = generation.current;
    if (!current) return;
    for (let i = from; i < current.steps.length; i++) {
      const entry = nodes.current.get(current.steps[i].target);
      const box = entry ? await measure(entry.node) : null;
      if (token !== generation.current || runRef.current !== current) return; // skipped or replaced meanwhile
      if (box && box.y + box.height > 0 && box.y < winH) {
        shownAny.current = true;
        setIndex(i);
        setRect({ ...box, radius: entry?.radius ?? CARD_RADIUS });
        if (!remeasure) {
          current.onEvent?.({ type: 'guide_step', guide: current.guide, step: i + 1 });
          AccessibilityInfo.announceForAccessibility?.(current.steps[i].text);
        }
        return;
      }
    }
    finish(shownAny.current ? 'completed' : 'unavailable', current.steps.length - 1);
  }, [finish, measure, winH]);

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

  const register = useCallback((id: string, node: View, radius: number) => { nodes.current.set(id, { node, radius }); }, []);
  const unregister = useCallback((id: string, node: View) => {
    if (nodes.current.get(id)?.node === node) nodes.current.delete(id);
  }, []);
  const registry = useMemo(() => ({ register, unregister, start }), [register, unregister, start]);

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
            layout={tourLayout(rect, { width: winW, height: winH }, insets, rect.radius)}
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
  return (
    <Modal visible transparent animationType="none" onRequestClose={onSkip} statusBarTranslucent>
      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal testID="guide-tour">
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
    </Modal>
  );
});
