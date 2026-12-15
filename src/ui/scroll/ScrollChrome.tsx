/**
 * Scroll chrome for every long screen (2.0.0).
 *
 * - `useScrollChrome()` tracks offset and direction and owns 「回到頂部」.
 * - `ScrollChromeOverlay` draws the one bottom-right floating slot (「↑」 or the
 *   screen's own CTA, never both), the 「↓ 回到剛才」 pill and, for sub-pages,
 *   the compact title bar that appears once the large title scrolls away.
 * - `ScreenScroll` is a ScrollView with all of it built in. Lists (FlatList /
 *   SmartList) use the hook + overlay directly.
 *
 * All three ways back to the top end in the same place: the 「↑」 button calls
 * `scrollToTop`; an iOS status-bar tap and a native tab re-tap scroll the page
 * themselves and are recognised from the offset; JS tabs call `scrollToTop`
 * through `useScrollToTop`. Each then offers 「回到剛才」 for 3 seconds.
 */
import React, { cloneElement, isValidElement, useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import {
  Animated, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View,
  type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps, type TextStyle,
} from 'react-native';
import {
  CHROME_ANIM_MS, INITIAL_CHROME, RETURN_PILL_MS, TOP_SLOP, isExternalReturnToTop, nextChrome, scrollToTopPlan, slotBlocked, slotRect,
  type ChromeState, type WinRect,
} from '../../mobile/scroll/scroll-chrome';
import { HEADER_ROW_HEIGHT } from '../kit/header-scroll';
import { BackButton } from '../kit/IconButton';
import { tapHaptic } from '../tiles/PressableCard';
import { FloatingSlotContext, type Measurable } from './FloatingSlotContext';
import { systemSafeAreaPlan, type SystemSafeArea } from './system-safe-area';

export { FloatingSlotContext, type FloatingSlotControl, type Measurable } from './FloatingSlotContext';
export { systemSafeAreaPlan, type SystemSafeArea, type SystemSafeAreaPlan } from './system-safe-area';

function measure(target: Measurable): Promise<WinRect> {
  return new Promise((resolve) => {
    try { target.measureInWindow((x, y, width, height) => resolve({ x, y, width, height })); }
    catch { resolve({ x: 0, y: 0, width: 0, height: 0 }); }
  });
}

/** How often, while scrolling, the slot re-checks the regions it must not cover. */
const AVOID_CHECK_MS = 80;

/** Anything with scrollTo / scrollToOffset (ScrollView, FlatList, SectionList). */
export interface Scrollable {
  scrollTo?: (o: { x?: number; y?: number; animated?: boolean }) => void;
  scrollToOffset?: (o: { offset: number; animated?: boolean }) => void;
}

function scrollTo(target: Scrollable | null | undefined, y: number, animated: boolean) {
  if (!target) return;
  if (target.scrollToOffset) target.scrollToOffset({ offset: y, animated });
  else target.scrollTo?.({ y, animated });
}

/** 「↑」 hides this long after the last scroll movement. */
export const TOP_IDLE_HIDE_MS = 2500;

export interface ScrollChrome {
  ref: React.MutableRefObject<Scrollable | null>;
  state: ChromeState;
  /** Offset to go back to after a return to the top, while the pill shows. */
  returnTo: number | null;
  viewport: number;
  keyboardOpen: boolean;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onScrollBeginDrag: () => void;
  onScrollEndDrag: () => void;
  onMomentumScrollBegin: () => void;
  onMomentumScrollEnd: () => void;
  /** iOS status-bar tap (ScrollView only). */
  onScrollToTop: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
  onContentSizeChange: (w: number, h: number) => void;
  scrollToTop: () => void;
  goBack: () => void;
  /**
   * Give it to the scroll view as `scrollToOverflowEnabled`. iOS: React Native cuts a scroll target at 0, but with a top
   * inset the resting top is below 0. Only on the way there: left on, a jump near the end would scroll past the end.
   */
  toInsetTop: boolean;
}

export interface ScrollChromeOptions {
  /**
   * Top inset iOS adds to the scroll view (contentInsetAdjustmentBehavior
   * "automatic"): the resting top is at y = -topInset, so 「回到頂部」 goes there.
   * Default 0.
   */
  topInset?: number;
}

export function useScrollChrome({ topInset = 0 }: ScrollChromeOptions = {}): ScrollChrome {
  const ref = useRef<Scrollable | null>(null);
  const [state, setState] = useState<ChromeState>(INITIAL_CHROME);
  const [viewport, setViewport] = useState(0);
  const [returnTo, setReturnTo] = useState<number | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [toInsetTop, setToInsetTop] = useState(false);
  const content = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const dragging = useRef(false);
  const momentum = useRef(false);
  /** Where the page last came to rest under the user's finger. */
  const restY = useRef(0);
  const programmatic = useRef(false);
  const lastY = useRef(0);
  const deepest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Offset where 「↑」 stepped aside on idle; it returns only after a real new scroll up. */
  const idleHiddenAt = useRef<number | null>(null);
  const lastMoveY = useRef(0);
  /** 「↑」 steps aside once scrolling has stopped, so it never sits over content while reading. */
  const scheduleIdleHide = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      if (stateRef.current.showTop) {
        idleHiddenAt.current = lastY.current;
        setState((st) => ({ ...st, showTop: false }));
      }
    }, TOP_IDLE_HIDE_MS);
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); if (timer.current) clearTimeout(timer.current); if (idleTimer.current) clearTimeout(idleTimer.current); };
  }, []);

  const offerReturn = useCallback((y: number) => {
    if (timer.current) clearTimeout(timer.current);
    setReturnTo(y);
    timer.current = setTimeout(() => setReturnTo(null), RETURN_PILL_MS);
  }, []);
  const dismissReturn = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setReturnTo(null);
  }, []);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    const y = Math.max(0, contentOffset.y);
    const v = layoutMeasurement.height || viewport;
    content.current = contentSize.height;
    // A return to the top the app did not start (status bar, native tab re-tap):
    // the page reaches the top while nobody is dragging, from a resting point
    // more than a screen down.
    if (!programmatic.current && !momentum.current && isExternalReturnToTop(restY.current, y, v, dragging.current)) {
      offerReturn(restY.current);
      restY.current = 0;
    }
    if (dragging.current && returnTo !== null && y > TOP_SLOP) dismissReturn();
    if (y > TOP_SLOP) deepest.current = y;
    lastY.current = y;
    let next = nextChrome(stateRef.current, y, v, contentSize.height, keyboardOpen);
    const cur = stateRef.current;
    if (idleHiddenAt.current !== null) {
      if (next.direction === 'down' || y < idleHiddenAt.current - 48) idleHiddenAt.current = next.direction === 'down' ? null : idleHiddenAt.current;
      if (idleHiddenAt.current !== null && y >= idleHiddenAt.current - 48) next = { ...next, showTop: false };
      else idleHiddenAt.current = null;
    }
    // Restart the idle clock only on real movement; layout and content-size
    // updates also fire onScroll and must not keep 「↑」 up forever.
    if (next.showTop && Math.abs(y - lastMoveY.current) >= 2) scheduleIdleHide();
    if (Math.abs(y - lastMoveY.current) >= 2) lastMoveY.current = y;
    if (next.showTop !== cur.showTop || next.direction !== cur.direction || Math.abs(next.y - cur.y) > 24 || (y <= TOP_SLOP) !== (cur.y <= TOP_SLOP)) setState(next);
    else stateRef.current = next;
  }, [viewport, keyboardOpen, offerReturn, dismissReturn, returnTo, scheduleIdleHide]);

  const scrollToTop = useCallback(() => {
    const from = lastY.current;
    if (from <= TOP_SLOP) return;
    programmatic.current = true;
    const { jumpTo } = scrollToTopPlan(from, viewport);
    if (jumpTo !== null) scrollTo(ref.current, jumpTo, false);
    // With an inset the scroll view has to allow the target first; the effect below then goes there.
    if (topInset > 0) setToInsetTop(true);
    else scrollTo(ref.current, 0, true);
    offerReturn(from);
    restY.current = 0;
    setState((s) => ({ ...s, showTop: false, direction: 'up' }));
    setTimeout(() => { programmatic.current = false; }, 700);
  }, [viewport, offerReturn, topInset]);

  useEffect(() => {
    if (!toInsetTop) return undefined;
    scrollTo(ref.current, -topInset, true);
    const done = setTimeout(() => setToInsetTop(false), 700);
    return () => clearTimeout(done);
  }, [toInsetTop, topInset]);

  const goBack = useCallback(() => {
    const y = returnTo;
    dismissReturn();
    if (y === null) return;
    programmatic.current = true;
    scrollTo(ref.current, y, true);
    restY.current = y;
    setTimeout(() => { programmatic.current = false; }, 700);
  }, [returnTo, dismissReturn]);

  return {
    ref,
    state,
    returnTo,
    viewport,
    keyboardOpen,
    onScroll,
    onScrollBeginDrag: () => { dragging.current = true; },
    onScrollEndDrag: () => { dragging.current = false; restY.current = lastY.current; },
    onMomentumScrollBegin: () => { momentum.current = true; },
    onMomentumScrollEnd: () => { dragging.current = false; momentum.current = false; restY.current = lastY.current; },
    onScrollToTop: () => {
      if (restY.current > TOP_SLOP) { offerReturn(restY.current); restY.current = 0; }
    },
    onLayout: (e) => setViewport(e.nativeEvent.layout.height),
    onContentSizeChange: (_w, h) => { content.current = h; },
    scrollToTop,
    goBack,
    toInsetTop,
  };
}

export interface ScrollChromeTheme {
  accent: string;
  onAccent: string;
  card: string;
  border: string;
  background: string;
  textHeading: string;
  textMuted: string;
  text: { label: TextStyle; body: TextStyle };
}

export interface ScrollChromeLabels {
  /** 「回到頂部」 / "Back to top" */
  backToTop: string;
  /** 「回到剛才」 / "Back to where you were" */
  backToWhereYouWere: string;
  /** Accessible name of the compact bar's back button. */
  back: string;
}

/** Fades a child in and out over the chrome duration (150–200 ms). */
function Fade({ visible, children, style }: { visible: boolean; children: ReactNode; style?: object }) {
  const v = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) setMounted(true);
    Animated.timing(v, { toValue: visible ? 1 : 0, duration: CHROME_ANIM_MS, useNativeDriver: true }).start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
  }, [visible, v]);
  if (!mounted) return null;
  return (
    <Animated.View pointerEvents={visible ? 'box-none' : 'none'} style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/**
 * The single bottom-right slot. Items are in priority order; the first visible
 * one is shown and the rest wait, so two floating controls never overlap.
 */
export function FloatingSlot({ items, bottom, testID = 'floating-slot' }: {
  items: readonly { key: string; visible: boolean; render: () => ReactElement }[];
  bottom: number;
  testID?: string;
}) {
  const active = items.find((i) => i.visible)?.key ?? null;
  return (
    <View pointerEvents="box-none" style={[styles.slot, { bottom }]} testID={testID}>
      {items.map((i) => (
        <Fade key={i.key} visible={i.key === active} style={styles.slotItem}>{i.render()}</Fade>
      ))}
    </View>
  );
}

export function BackToTopButton({ onPress, theme, labels }: { onPress: () => void; theme: ScrollChromeTheme; labels: ScrollChromeLabels }) {
  return (
    <Pressable
      onPress={() => { tapHaptic(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={labels.backToTop}
      hitSlop={8}
      style={({ pressed }) => [styles.top, { backgroundColor: theme.accent, opacity: pressed ? 0.85 : 1 }]}
      testID="scroll-chrome-top"
    >
      <Text style={[styles.topGlyph, { color: theme.onAccent }]} allowFontScaling={false} accessible={false}>↑</Text>
    </Pressable>
  );
}

/** Within one screen of the top: where a screen's own floating CTA may show. */
export function nearTop(y: number, viewport: number): boolean {
  return viewport <= 0 ? y < 400 : y < viewport * 0.8;
}

/** Height a page keeps free under its last row so the floating slot never covers it. */
export const FLOATING_SLOT_CLEARANCE = 44 + 16;

/** The floating CTA in the slot: a compact pill at the right, the same height as 「↑」. */
export function FloatingPill({ label, onPress, theme, accessibilityHint, testID = 'floating-pill' }: {
  label: string;
  onPress: () => void;
  theme: ScrollChromeTheme;
  accessibilityHint?: string;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={() => { tapHaptic(); onPress(); }}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [styles.pillCta, { backgroundColor: theme.card, borderColor: theme.border, opacity: pressed ? 0.85 : 1 }]}
      testID={testID}
    >
      <Text style={[theme.text.label, styles.pillCtaText, { color: theme.accent }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>{`${label} ›`}</Text>
    </Pressable>
  );
}

/**
 * Bar pinned at the top of a sub-page once its large title has scrolled away.
 * Same row height, inset and round back button as the kit's ScreenHeader, so
 * the back control does not change shape or place while the page scrolls.
 */
export function CompactTitleBar({ title, onBack, onTitlePress, top, theme, labels, testID = 'scroll-chrome-title' }: {
  title: string;
  onBack?: () => void;
  onTitlePress: () => void;
  top: number;
  theme: ScrollChromeTheme;
  labels: ScrollChromeLabels;
  testID?: string;
}) {
  return (
    <View style={[styles.bar, { paddingTop: top, backgroundColor: theme.background, borderBottomColor: theme.border }]} testID={testID}>
      {onBack ? (
        <View style={styles.barBack}>
          {/* The bar fades in: Liquid Glass does not draw in a fading layer on iOS, so use the solid circle. */}
          <BackButton glass={false} onPress={onBack} accessibilityLabel={labels.back} testID={`${testID}-back`} />
        </View>
      ) : <View style={styles.barBack} />}
      <Pressable onPress={onTitlePress} accessibilityRole="button" accessibilityHint={labels.backToTop} style={styles.barTitleWrap} testID={`${testID}-text`}>
        <Text style={[theme.text.body, styles.barTitle, { color: theme.textHeading }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>{title}</Text>
      </Pressable>
      <View style={styles.barBack} />
    </View>
  );
}

export interface CompactTitle {
  title: string;
  onBack?: () => void;
  /** Offset after which the bar appears (the large title's height). */
  after: number;
  /** Safe-area top. */
  top: number;
}

/** Everything drawn over a scrolling screen: compact title, 「回到剛才」 and the floating slot. */
export function ScrollChromeOverlay({ chrome, theme, labels, bottom, cta, compactTitle, returnTop, suppressed = false, testID = 'scroll-chrome' }: {
  chrome: ScrollChrome;
  theme: ScrollChromeTheme;
  labels: ScrollChromeLabels;
  /** Distance from the screen bottom to the slot (tab bar, ads, safe area). */
  bottom: number;
  /** The screen's own floating CTA (e.g. 「查看今日報告」), shown near the top instead of 「↑」. */
  cta?: { visible: boolean; render: () => ReactElement } | null;
  compactTitle?: CompactTitle | null;
  /** Where 「回到剛才」 sits: below the screen's header, which shows at the top. */
  returnTop?: number;
  /** Content asked the slot to step aside (e.g. a chart crosshair drag). */
  suppressed?: boolean;
  testID?: string;
}) {
  const { state, returnTo } = chrome;
  const showTitle = !!compactTitle && state.y > compactTitle.after;
  return (
    <>
      {compactTitle ? (
        <Fade visible={showTitle} style={styles.barWrap}>
          <CompactTitleBar title={compactTitle.title} onBack={compactTitle.onBack} onTitlePress={chrome.scrollToTop} top={compactTitle.top} theme={theme} labels={labels} testID={`${testID}-title`} />
        </Fade>
      ) : null}
      <Fade visible={returnTo !== null} style={[styles.pillWrap, { top: returnTop ?? (compactTitle?.top ?? 0) + 12 }]}>
        <Pressable
          onPress={() => { tapHaptic(); chrome.goBack(); }}
          accessibilityRole="button"
          accessibilityLabel={labels.backToWhereYouWere}
          style={[styles.pill, { backgroundColor: theme.card, borderColor: theme.border }]}
          testID={`${testID}-return`}
        >
          <Text style={[theme.text.label, styles.pillText, { color: theme.accent }]}>{`↓ ${labels.backToWhereYouWere}`}</Text>
        </Pressable>
      </Fade>
      <FloatingSlot
        bottom={bottom}
        testID={`${testID}-slot`}
        items={[
          { key: 'top', visible: state.showTop && !chrome.keyboardOpen && !suppressed, render: () => <BackToTopButton onPress={chrome.scrollToTop} theme={theme} labels={labels} /> },
          // The screen's CTA only near the top; further down the slot belongs to 「↑」.
          ...(cta ? [{ key: 'cta', visible: cta.visible && !state.showTop && !suppressed && nearTop(state.y, chrome.viewport), render: cta.render }] : []),
        ]}
      />
    </>
  );
}

type RefreshElement = ReactElement<{ progressViewOffset?: number }>;

/** Applies systemSafeAreaPlan to the ScrollView props (see ScreenScroll.systemSafeArea). */
function applySystemSafeArea<P extends ScrollViewProps>(safeArea: SystemSafeArea | undefined, props: P): P {
  const { contentContainerStyle, refreshControl } = props;
  const refresh = isValidElement(refreshControl) ? (refreshControl as RefreshElement) : null;
  const plan = safeArea ? systemSafeAreaPlan(Platform.OS, safeArea, contentContainerStyle, refresh?.props.progressViewOffset) : null;
  if (!plan) return props;
  return {
    ...props,
    contentInsetAdjustmentBehavior: plan.contentInsetAdjustmentBehavior,
    contentContainerStyle: plan.contentContainerStyle,
    refreshControl: refresh && plan.progressViewOffset !== undefined
      ? cloneElement(refresh, { progressViewOffset: plan.progressViewOffset })
      : refreshControl,
  };
}

/** A ScrollView with the scroll chrome built in. Only this view takes the iOS status-bar tap. */
export const ScreenScroll = React.forwardRef<ScrollView, ScrollViewProps & {
  theme: ScrollChromeTheme;
  labels: ScrollChromeLabels;
  bottom: number;
  cta?: { visible: boolean; render: () => ReactElement } | null;
  compactTitle?: CompactTitle | null;
  /** Lets the screen reach the chrome (e.g. JS tab re-tap → scrollToTop). */
  chromeRef?: React.MutableRefObject<ScrollChrome | null>;
  returnTop?: number;
  /** Top inset iOS adds (contentInsetAdjustmentBehavior "automatic"); see ScrollChromeOptions. */
  topInset?: number;
  /**
   * Full-screen pages: the safe areas the screen's padding includes. On iOS the
   * system then adds them ("automatic") and they are taken out of
   * contentContainerStyle's top/bottom padding and the RefreshControl's
   * progressViewOffset; topInset follows. Android keeps "never" and the padding.
   * Screens write their padding as if they owned the safe areas.
   */
  systemSafeArea?: SystemSafeArea;
  /** Told when 「↑」 takes the floating slot, so a screen-level CTA elsewhere can step aside. */
  onShowTopChange?: (showTop: boolean) => void;
  /** Wrap the scroll view (e.g. Animated.ScrollView for a collapsible header). */
  ScrollComponent?: React.ComponentType<ScrollViewProps & { ref?: unknown }>;
}>(function ScreenScroll({ theme, labels, bottom, cta, compactTitle, returnTop, topInset: topInsetProp, systemSafeArea, chromeRef, onShowTopChange, ScrollComponent, onScroll, onLayout, onScrollBeginDrag, onScrollEndDrag, onMomentumScrollBegin, onMomentumScrollEnd, onScrollToTop, onContentSizeChange, style, ...restProps }, forwarded) {
  const rest = applySystemSafeArea(systemSafeArea, restProps);
  const topInset = systemSafeArea ? (Platform.OS === 'ios' ? systemSafeArea.top : 0) : topInsetProp;
  const chrome = useScrollChrome({ topInset });
  if (chromeRef) chromeRef.current = chrome;
  const [suppressed, setSuppressed] = useState(false);
  // Regions (e.g. the chart card) the slot must not cover: 「↑」 hides while one is under it.
  const [blocked, setBlocked] = useState(false);
  const avoidRef = useRef(new Map<string, Measurable>());
  const containerRef = useRef<View | null>(null);
  const lastCheck = useRef(0);
  const checkAvoid = useCallback(() => {
    lastCheck.current = Date.now();
    const container = containerRef.current;
    const targets = [...avoidRef.current.values()];
    if (!container || !targets.length) { setBlocked(false); return; }
    void Promise.all([measure(container as unknown as Measurable), ...targets.map(measure)]).then(([box, ...rects]) => {
      setBlocked(box.height > 0 && slotBlocked(slotRect(box, bottom), rects));
    });
  }, [bottom]);
  const slotCtx = useMemo(() => ({
    suppress: setSuppressed,
    avoid: (key: string, target: Measurable | null) => {
      if (target) avoidRef.current.set(key, target); else avoidRef.current.delete(key);
    },
  }), []);
  const showTopRaw = chrome.state.showTop;
  // Measure when 「↑」 is about to show, so it never flashes over the chart.
  useEffect(() => { if (showTopRaw) checkAvoid(); }, [showTopRaw, checkAvoid]);
  const showTop = chrome.state.showTop && !chrome.keyboardOpen;
  useEffect(() => { onShowTopChange?.(showTop); }, [showTop, onShowTopChange]);
  const setRef = useCallback((node: ScrollView | null) => {
    chrome.ref.current = node as unknown as Scrollable;
    if (typeof forwarded === 'function') forwarded(node);
    else if (forwarded) (forwarded as React.MutableRefObject<ScrollView | null>).current = node;
  }, [chrome.ref, forwarded]);
  const Comp = (ScrollComponent ?? ScrollView) as React.ComponentType<ScrollViewProps & { ref?: unknown }>;
  const handlers = useMemo(() => ({
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      chrome.onScroll(e);
      if (avoidRef.current.size && Date.now() - lastCheck.current >= AVOID_CHECK_MS) checkAvoid();
      onScroll?.(e);
    },
    onLayout: (e: LayoutChangeEvent) => { chrome.onLayout(e); onLayout?.(e); },
    onScrollBeginDrag: (e: NativeSyntheticEvent<NativeScrollEvent>) => { chrome.onScrollBeginDrag(); onScrollBeginDrag?.(e); },
    onScrollEndDrag: (e: NativeSyntheticEvent<NativeScrollEvent>) => { chrome.onScrollEndDrag(); checkAvoid(); onScrollEndDrag?.(e); },
    onMomentumScrollBegin: (e: NativeSyntheticEvent<NativeScrollEvent>) => { chrome.onMomentumScrollBegin(); onMomentumScrollBegin?.(e); },
    onMomentumScrollEnd: (e: NativeSyntheticEvent<NativeScrollEvent>) => { chrome.onMomentumScrollEnd(); checkAvoid(); onMomentumScrollEnd?.(e); },
    onScrollToTop: (e: NativeSyntheticEvent<NativeScrollEvent>) => { chrome.onScrollToTop(); onScrollToTop?.(e); },
    onContentSizeChange: (w: number, h: number) => { chrome.onContentSizeChange(w, h); onContentSizeChange?.(w, h); },
  }), [chrome, checkAvoid, onScroll, onLayout, onScrollBeginDrag, onScrollEndDrag, onMomentumScrollBegin, onMomentumScrollEnd, onScrollToTop, onContentSizeChange]);
  return (
    <FloatingSlotContext.Provider value={slotCtx}>
    <View ref={containerRef} style={[styles.flex, style as object]}>
      <Comp ref={setRef} scrollEventThrottle={16} scrollsToTop {...rest} {...handlers} scrollToOverflowEnabled={chrome.toInsetTop} style={styles.flex}>
        {rest.children}
        {/* Room under the last row so the floating slot never covers it. */}
        <View style={{ height: FLOATING_SLOT_CLEARANCE }} testID="scroll-chrome-clearance" />
      </Comp>
      <ScrollChromeOverlay chrome={chrome} theme={theme} labels={labels} bottom={bottom} cta={cta} compactTitle={compactTitle} returnTop={returnTop} suppressed={suppressed || blocked} />
    </View>
    </FloatingSlotContext.Provider>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  slot: { position: 'absolute', right: 16, alignItems: 'flex-end' },
  slotItem: { position: 'absolute', right: 0, bottom: 0 },
  top: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6,
  },
  pillCta: {
    minHeight: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5,
  },
  pillCtaText: { fontWeight: '700' },
  topGlyph: { fontSize: 22, fontWeight: '700', lineHeight: 26 },
  pillWrap: { position: 'absolute', alignSelf: 'center', left: 0, right: 0, alignItems: 'center' },
  pill: {
    borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, minHeight: 36, justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4,
  },
  pillText: { fontWeight: '700' },
  barWrap: { position: 'absolute', top: 0, left: 0, right: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  barBack: { width: 68, height: HEADER_ROW_HEIGHT, alignItems: 'flex-start', justifyContent: 'center' },
  barTitleWrap: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  barTitle: { fontWeight: '700' },
});
