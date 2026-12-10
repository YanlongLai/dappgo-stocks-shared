import React, {
  createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import {
  AccessibilityInfo, Modal, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions,
  type LayoutRectangle, type StyleProp, type ViewStyle,
} from 'react-native';
import type { GuideEvent } from '../../mobile/guide/guide-state';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

/**
 * Screen tour: highlights real blocks one at a time with one sentence each.
 *
 *   <GuideProvider>                       // once, around the screen
 *     <GuideTarget id="market"><MarketBlock/></GuideTarget>
 *     ...
 *   </GuideProvider>
 *
 *   const tour = useGuideTour();
 *   tour.start({ guide: 'dashboard', steps: [{ target: 'market', text: '…' }], labels, onFinish });
 *
 * A step whose target is not on screen is skipped, so a tour never points at
 * nothing. The tour is a modal: screen readers read the step and its buttons
 * only. Each app decides when to start it (after consent prompts) and stores
 * that it was seen (mobile/guide/guide-state).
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

export interface GuideTourRun {
  guide: string;
  steps: readonly GuideStep[];
  labels: GuideTourLabels;
  onFinish?: (result: 'completed' | 'skipped') => void;
  onEvent?: (event: GuideEvent) => void;
}

type Measure = (node: View) => Promise<LayoutRectangle | null>;

const measureInWindow: Measure = (node) =>
  new Promise((resolve) => {
    if (typeof node?.measureInWindow !== 'function') return resolve(null);
    node.measureInWindow((x, y, width, height) =>
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
  });

interface GuideContextValue {
  register: (id: string, node: View | null) => void;
  start: (run: GuideTourRun) => void;
  active: boolean;
}

const GuideContext = createContext<GuideContextValue | null>(null);

/** Wrap a block so a tour can point at it. */
export function GuideTarget({ id, children, style }: { id: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const ctx = useContext(GuideContext);
  const ref = useCallback((node: View | null) => ctx?.register(id, node), [ctx, id]);
  return <View ref={ref} collapsable={false} style={style} testID={`guide-target-${id}`}>{children}</View>;
}

/** Start a tour on the current screen. Outside a provider it does nothing. */
export function useGuideTour(): Pick<GuideContextValue, 'start' | 'active'> {
  const ctx = useContext(GuideContext);
  return useMemo(() => ctx ?? { start: () => {}, active: false }, [ctx]);
}

const useStyles = createThemedStyles(({ colors, readingScale: r, isDark }) => ({
  dim: { position: 'absolute', backgroundColor: isDark ? 'rgba(0,0,0,0.66)' : 'rgba(15,20,30,0.55)' },
  hole: { position: 'absolute', borderRadius: 14, borderWidth: 2, borderColor: colors.accent },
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

export function GuideProvider({ children, measure = measureInWindow }: { children: ReactNode; measure?: Measure }) {
  const nodes = useRef(new Map<string, View>());
  const [run, setRun] = useState<GuideTourRun | null>(null);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<LayoutRectangle | null>(null);
  const { width: winW, height: winH } = useWindowDimensions();

  const register = useCallback((id: string, node: View | null) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  }, []);

  const end = useCallback((result: 'completed' | 'skipped', at: number) => {
    setRun((current) => {
      if (current) {
        current.onEvent?.(result === 'skipped'
          ? { type: 'guide_skipped', guide: current.guide, step: at + 1 }
          : { type: 'guide_completed', guide: current.guide, steps: current.steps.length });
        current.onFinish?.(result);
      }
      return null;
    });
    setRect(null);
  }, []);

  // Find the first step at or after `from` whose target is on screen.
  const show = useCallback(async (current: GuideTourRun, from: number) => {
    for (let i = from; i < current.steps.length; i++) {
      const node = nodes.current.get(current.steps[i].target);
      const box = node ? await measure(node) : null;
      if (box && box.y + box.height > 0 && box.y < winH) {
        setIndex(i);
        setRect(box);
        current.onEvent?.({ type: 'guide_step', guide: current.guide, step: i + 1 });
        AccessibilityInfo.announceForAccessibility?.(current.steps[i].text);
        return;
      }
    }
    end('completed', current.steps.length - 1);
  }, [end, measure, winH]);

  const start = useCallback((next: GuideTourRun) => {
    if (next.steps.length === 0) return;
    setRun(next);
    next.onEvent?.({ type: 'guide_started', guide: next.guide, steps: next.steps.length });
  }, []);

  useEffect(() => {
    if (run) void show(run, 0);
    // a new run starts from its first step
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const value = useMemo(() => ({ register, start, active: run != null }), [register, start, run]);

  return (
    <GuideContext.Provider value={value}>
      {children}
      {run && rect ? (
        <TourOverlay
          run={run}
          index={index}
          rect={rect}
          win={{ width: winW, height: winH }}
          onNext={() => (index >= run.steps.length - 1 ? end('completed', index) : void show(run, index + 1))}
          onSkip={() => end('skipped', index)}
        />
      ) : null}
    </GuideContext.Provider>
  );
}

const TourOverlay = memo(function TourOverlay({
  run, index, rect, win, onNext, onSkip,
}: {
  run: GuideTourRun; index: number; rect: LayoutRectangle; win: { width: number; height: number };
  onNext: () => void; onSkip: () => void;
}) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const step = run.steps[index];
  const last = index >= run.steps.length - 1;
  const top = Math.max(0, rect.y - PAD);
  const left = Math.max(0, rect.x - PAD);
  const right = Math.min(win.width, rect.x + rect.width + PAD);
  const bottom = Math.min(win.height, rect.y + rect.height + PAD);
  const below = win.height - bottom >= top; // put the bubble where there is more room
  const count = run.labels.step?.replace('{value}', `${index + 1} / ${run.steps.length}`) ?? `${index + 1} / ${run.steps.length}`;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onSkip} statusBarTranslucent>
      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal testID="guide-tour">
        <View style={[s.dim, { left: 0, right: 0, top: 0, height: top }]} />
        <View style={[s.dim, { left: 0, right: 0, top: bottom, bottom: 0 }]} />
        <View style={[s.dim, { left: 0, width: left, top, height: bottom - top }]} />
        <View style={[s.dim, { left: right, right: 0, top, height: bottom - top }]} />
        <View pointerEvents="none" style={[s.hole, { left, top, width: right - left, height: bottom - top }]} testID="guide-tour-hole" />
        <View style={[s.bubble, below ? { top: bottom + 12 } : { bottom: win.height - top + 12 }]} testID="guide-tour-bubble">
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
